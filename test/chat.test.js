import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { chatSession } from '../src/chat.js';
import { serve } from '../src/serve.js';

const JOB = new URL('../examples/history.json', import.meta.url).pathname;
const IMAGES = new URL('../examples/img', import.meta.url).pathname;

// A `claude` on the PATH that runs `script` with these helpers and speaks stream-json.
const HELPERS = `#!/usr/bin/env node
const fs = require('node:fs');
const job = process.argv[process.argv.indexOf('--allowedTools') + 3].slice(6, -1);
const put = (ev) => console.log(JSON.stringify({ session_id: 's1', ...ev }));
const say = (text) => put({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text } } });
let n = 0;
const edit = (old_string, new_string) => {
  const id = 'e' + n++;
  put({ type: 'assistant', message: { content: [{ type: 'tool_use', id, name: 'Edit', input: { file_path: job, old_string, new_string } }] } });
  fs.writeFileSync(job, fs.readFileSync(job, 'utf8').replace(old_string, new_string));
  put({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, content: 'ok' }] } });
};
const finish = () => put({ type: 'result', usage: { output_tokens: 5 } });
`;

function setup(t, script) {
  const dir = mkdtempSync(join(tmpdir(), 'semanticore-chat-'));
  const job = join(dir, 'job.json');
  cpSync(JOB, job);
  cpSync(IMAGES, join(dir, 'img'), { recursive: true });
  const bin = mkdtempSync(join(tmpdir(), 'semanticore-bin-'));
  writeFileSync(join(bin, 'claude'), HELPERS + script);
  chmodSync(join(bin, 'claude'), 0o755);
  const path = process.env.PATH;
  process.env.PATH = bin + delimiter + path;
  t.after(() => {
    process.env.PATH = path;
    for (const d of [dir, bin]) rmSync(d, { recursive: true, force: true });
  });
  return job;
}

const RENAME = `edit('"title": "', '"title": "Renamed ');`;
const texts = (chat, who) => chat.history().messages.filter((m) => m.who === who).map((m) => m.text);

test('a turn answers, edits the job, and leaves no note', async (t) => {
  const job = setup(t, `say('done'); ${RENAME} finish();`);
  const chat = chatSession(job, { model: 'sonnet' });
  const heard = [];
  assert.equal(await chat.say('rename it', null, (ev) => heard.push(ev.type)), true);
  assert.deepEqual(texts(chat, 'agent'), ['done']);
  assert.deepEqual(texts(chat, 'note'), []);
  assert.deepEqual(heard, ['text', 'tool', 'usage']);
  assert.equal(chat.history().usage.output, 5);
  assert.equal(chat.busy, false);
  assert.match(JSON.parse(readFileSync(job, 'utf8')).title, /^Renamed /);
});

test('a job changed by someone else during the turn is noted under the answer, and kept', async (t) => {
  const job = setup(t, `say('done'); setTimeout(() => { ${RENAME} finish(); }, 300);`);
  const chat = chatSession(job, { model: 'sonnet' });
  await chat.say('rename it', null, (ev) => {
    if (ev.type === 'text') writeFileSync(job, JSON.stringify({ ...JSON.parse(readFileSync(job, 'utf8')), status: 'MINE' }, null, 2));
  });
  assert.equal(texts(chat, 'note').length, 1);
  assert.match(texts(chat, 'note')[0], /^job\.json was also changed outside this chat/);
  assert.deepEqual(chatSession(job, { model: 'sonnet' }).history().messages.at(-1).who, 'note', 'the note is in the saved transcript');
});

test('a turn past its deadline is stopped, and another can run', async (t) => {
  const job = setup(t, `say('part'); setInterval(() => {}, 1000);`);
  const chat = chatSession(job, { model: 'sonnet', limits: { ms: 1000 } });
  await chat.say('hello', null, () => {});
  assert.deepEqual(texts(chat, 'agent'), ['part']);
  assert.deepEqual(texts(chat, 'note'), ['Stopped after 1 second.']);
  assert.deepEqual(texts(chat, 'error'), []);
  await chat.say('again', null, () => {});
  assert.equal(texts(chat, 'note').length, 2);
});

test('a turn that will not stop writing is stopped, and is not asked for a fix', async (t) => {
  const job = setup(t, `edit('"title"', 'broken'); setInterval(() => say('x'.repeat(100)), 5);`);
  const chat = chatSession(job, { model: 'sonnet', limits: { characters: 2000 } });
  await chat.say('hello', null, () => {});
  assert.deepEqual(texts(chat, 'note'), ['Stopped after 2,000 characters of output.']);
  assert.equal(texts(chat, 'agent').length, 1);
});

test('a job that cannot be read ends the turn with an error rather than leaving it running', async (t) => {
  const job = setup(t, 'finish();');
  const chat = chatSession(job, { model: 'sonnet' });
  rmSync(job);
  await chat.say('hello', null, () => {});
  assert.match(texts(chat, 'error')[0], /ENOENT/);
  assert.equal(chat.busy, false);
});

test('a server stops a turn when asked, and starts a new conversation clean', async (t) => {
  const job = setup(t, `say('part'); setInterval(() => {}, 1000);`);
  const { ready, close } = serve(job, { port: 0, model: 'sonnet' });
  t.after(() => close());
  const api = `http://localhost:${await ready}/api/chat`;
  const post = (path, body = {}) => fetch(api + path, { method: 'POST', body: JSON.stringify(body) });
  const history = async () => (await fetch(api)).json();
  const first = await post('', { message: 'hello' });
  assert.equal((await post('', { message: 'too soon' })).status, 409);
  assert.equal((await post('/cancel')).status, 200);
  assert.match(await first.text(), /"type":"note","text":"Stopped\."/);
  assert.equal((await history()).busy, false);

  const second = await post('', { message: 'hello' });
  await post('/reset');
  await second.text();
  assert.deepEqual((await history()).messages, []);
});
