import { createServer } from 'node:http';
import { readFileSync, writeFileSync, existsSync, watch } from 'node:fs';
import { spawn } from 'node:child_process';
import { dirname, basename, extname, join } from 'node:path';
import { validate, words } from './validate.js';
import { render } from './render.js';

const MAX_FIX_TURNS = 2;

// Serves one job's page, rebuilds it when the job file changes, keeps the reader's picks in a
// file beside the job, and relays chat to `claude -p`, which runs on whatever Claude Code login
// the server's environment has, so it spends subscription usage rather than API credit.
export function serve(jobPath, { port, model, configDir }) {
  const dir = dirname(jobPath);
  const stem = basename(jobPath, extname(jobPath));
  const statePath = join(dir, `${stem}.picks.json`);
  let page = '';
  let lastErrors = [];
  const clients = new Set();
  const chat = { sessionId: null, messages: [], busy: false };

  function rebuild() {
    let job;
    try { job = JSON.parse(readFileSync(jobPath, 'utf8')); } catch (e) { return fail([`${basename(jobPath)}: ${e.message}`]); }
    const { errors } = validate(job);
    if (errors.length) return fail(errors);
    page = render(job, { served: true });
    lastErrors = [];
    broadcast('rebuilt', {});
    console.log(`${new Date().toLocaleTimeString()} rebuilt ${basename(jobPath)}`);
    return [];
  }
  function fail(errors) {
    lastErrors = errors;
    broadcast('invalid', { errors });
    console.error(errors.join('\n'));
    return errors;
  }
  function broadcast(event, data) {
    for (const res of clients) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  }

  rebuild();
  let pending = null;
  let lastText = readFileSync(jobPath, 'utf8');
  watch(jobPath, () => {
    clearTimeout(pending);
    pending = setTimeout(() => {
      if (chat.busy) return;
      let text;
      try { text = readFileSync(jobPath, 'utf8'); } catch { return; }
      if (text === lastText) return;
      lastText = text;
      rebuild();
    }, 150);
  });

  function readState() {
    try { return JSON.parse(readFileSync(statePath, 'utf8')); } catch { return null; }
  }

  function systemPrompt() {
    return `You are the naming consultant inside a semanticore page. semanticore puts every role of a design beside twenty words other fields use for the same job, so the reader can recognize the right name instead of arguing for it.

The job file is ${jobPath}. Read it before answering anything about its contents. Edit it only when the reader asks for a change or when a proposal belongs on a list; the page rebuilds itself when the file changes.

How to answer "what about X?": say which role it fits (often not the one asked about), what it gets right, what it costs, then put it on that role's list, starred or not. Nothing proposed is refused. When the reader proposes a whole field, check the field for words for the other roles too.

Rules the job must keep, or the page will not build:
- Every non-fixed role and verb has exactly 20 candidate words across its groups. To add one, remove the weakest unstarred word in the same role.
- Every role has a group with field "math".
- No duplicate within a role; no candidate may equal any role or verb key; candidates are lowercase single words.
- Recommended picks live in "defaults" (verbs keyed v-<key>) and must be among the role's words.
- In prose, \\word keeps an English use of a role word; word@v forces the verb reading.

The reader's current picks come with each message. "incumbent" is the word a role has today, "recommended" the page's pick on load, "chosen" a word the reader clicked, "kept" the incumbent chosen deliberately. Never say "default" bare.

Be brief: a few sentences, US English, no headings.`;
  }

  function describeState(state, job) {
    if (!state?.picks) return 'No picks yet.';
    const lines = Object.entries(state.picks).map(([k, w]) => {
      const how = state.written?.[k] ? 'written in' : state.chosen?.[k] ? 'chosen' : 'recommended';
      return `${k}: ${w} (${how})`;
    });
    return lines.length ? lines.join('\n') : 'No picks.';
  }

  function runClaude(prompt, onEvent) {
    return new Promise((resolve) => {
      const args = ['-p', prompt, '--output-format', 'stream-json', '--verbose', '--include-partial-messages',
        '--model', model, '--setting-sources', 'project', '--strict-mcp-config',
        '--tools', 'Read', 'Edit', 'Grep', '--allowedTools', 'Read', 'Grep', `Edit(/${jobPath})`,
        '--append-system-prompt', systemPrompt()];
      if (chat.sessionId) args.push('--resume', chat.sessionId);
      const env = { ...process.env };
      if (configDir) env.CLAUDE_CONFIG_DIR = configDir;
      const child = spawn('claude', args, { cwd: dir, env, stdio: ['ignore', 'pipe', 'pipe'] });
      let buf = '';
      let text = '';
      let stderr = '';
      child.stdout.on('data', (chunk) => {
        buf += chunk;
        const lines = buf.split('\n');
        buf = lines.pop();
        for (const line of lines) {
          if (!line.trim()) continue;
          let ev;
          try { ev = JSON.parse(line); } catch { continue; }
          if (ev.session_id) chat.sessionId = ev.session_id;
          if (ev.type === 'stream_event' && ev.event?.type === 'content_block_delta' && ev.event.delta?.type === 'text_delta') {
            text += ev.event.delta.text;
            onEvent({ type: 'text', text: ev.event.delta.text });
          } else if (ev.type === 'stream_event' && ev.event?.type === 'content_block_start' && ev.event.content_block?.type === 'text' && text) {
            text += '\n\n';
            onEvent({ type: 'text', text: '\n\n' });
          } else if (ev.type === 'assistant') {
            for (const block of ev.message?.content || []) {
              if (block.type === 'tool_use') onEvent({ type: 'tool', text: `${block.name} ${block.input?.file_path ? basename(block.input.file_path) : block.input?.pattern || ''}`.trim() });
            }
          } else if (ev.type === 'result' && ev.is_error) {
            onEvent({ type: 'error', text: ev.result || 'claude reported an error' });
          }
        }
      });
      child.stderr.on('data', (c) => { stderr += c; });
      child.on('error', (e) => { onEvent({ type: 'error', text: `could not run claude: ${e.message}` }); resolve(text); });
      child.on('close', (code) => {
        if (code !== 0 && stderr.trim()) onEvent({ type: 'error', text: stderr.trim().split('\n').slice(-3).join('\n') });
        resolve(text);
      });
    });
  }

  async function converse(message, state, send) {
    chat.busy = true;
    chat.messages.push({ who: 'you', text: message });
    const before = readFileSync(jobPath, 'utf8');
    let job = null;
    try { job = JSON.parse(before); } catch {}
    const tagged = message.match(/^@([\w-]+)\s/);
    const focus = tagged && job ? describeRole(job, tagged[1]) : '';
    let prompt = `${focus}Current picks:\n${describeState(state, job)}\n\n${message}`;
    let reply = await runClaude(prompt, send);
    let after = readFileSync(jobPath, 'utf8');
    for (let turn = 0; after !== before && turn < MAX_FIX_TURNS; turn++) {
      let errors;
      try { errors = validate(JSON.parse(after)).errors; } catch (e) { errors = [e.message]; }
      if (!errors.length) break;
      send({ type: 'tool', text: `job invalid, asking for a fix: ${errors[0]}` });
      prompt = `Your edit broke the job file. Fix these and nothing else:\n${errors.join('\n')}`;
      reply += '\n\n' + await runClaude(prompt, send);
      after = readFileSync(jobPath, 'utf8');
    }
    chat.messages.push({ who: 'agent', text: reply });
    chat.busy = false;
    lastText = after;
    return after !== before;
  }

  function describeRole(job, key) {
    const verbKey = key.startsWith('v-') ? key.slice(2) : null;
    const role = verbKey ? (job.verbs || []).find((v) => v.key === verbKey) : job.roles.find((r) => r.key === key);
    if (!role) return '';
    return `The reader is asking about the ${role.kind} "${role.key}" (${role.description}); its candidates are: ${words(role).join(', ')}.\n\n`;
  }

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const body = () => new Promise((ok) => { let b = ''; req.on('data', (c) => { b += c; }); req.on('end', () => { try { ok(JSON.parse(b || '{}')); } catch { ok({}); } }); });
    const json = (code, data) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(data)); };

    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      if (!page) { res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' }); return res.end(lastErrors.join('\n')); }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      return res.end(page);
    }
    if (url.pathname === '/api/events') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
      res.write(': connected\n\n');
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }
    if (url.pathname === '/api/state') {
      if (req.method === 'GET') return json(200, readState() || {});
      const s = await body();
      if (s && s.picks) writeFileSync(statePath, JSON.stringify(s, null, 2) + '\n');
      return json(200, { ok: true });
    }
    if (url.pathname === '/api/chat' && req.method === 'GET') return json(200, { messages: chat.messages, busy: chat.busy });
    if (url.pathname === '/api/chat/reset' && req.method === 'POST') {
      chat.sessionId = null;
      chat.messages = [];
      return json(200, { ok: true });
    }
    if (url.pathname === '/api/chat' && req.method === 'POST') {
      const { message, state } = await body();
      if (!message) return json(400, { error: 'no message' });
      if (chat.busy) return json(409, { error: 'busy' });
      res.writeHead(200, { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store' });
      const changed = await converse(message, state, (ev) => res.write(JSON.stringify(ev) + '\n'));
      res.end(JSON.stringify({ type: 'done' }) + '\n');
      if (changed) rebuild();
      return;
    }
    res.writeHead(404);
    res.end();
  });
  server.listen(port, '::', () => {
    console.log(`semanticore: http://localhost:${port}/  (${basename(jobPath)}, chat model ${model}${existsSync(statePath) ? `, picks from ${basename(statePath)}` : ''})`);
  });
}
