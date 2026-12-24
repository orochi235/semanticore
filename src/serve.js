import { createServer } from 'node:http';
import { readFileSync, existsSync, watch } from 'node:fs';
import { spawn } from 'node:child_process';
import { dirname, basename, extname, join, resolve } from 'node:path';
import { validate, words } from './validate.js';
import { render, CODE } from './render.js';
import { illustrationPath } from './illustrate.js';
import { acquireLock, readJson, writeAtomic } from './store.js';

const MAX_FIX_TURNS = 2;

// Serves one job's page, rebuilds it when the job file changes, keeps the reader's picks in a
// file beside the job, and relays chat to `claude -p`, which runs on whatever Claude Code login
// the server's environment has, so it spends subscription usage rather than API credit.
export function serve(jobPath, { port, model, configDir }) {
  const dir = dirname(jobPath);
  const stem = basename(jobPath, extname(jobPath));
  // The chat and picks are held in memory and written whole, so a second server on the same job
  // would replace the first one's with its own copy.
  const lock = acquireLock(join(dir, `${stem}.serve.lock`));
  process.on('exit', lock.release);
  const statePath = join(dir, `${stem}.picks.json`);
  let page = '';
  let lastErrors = [];
  const clients = new Set();
  const chatPath = join(dir, `${stem}.chat.json`);
  const emptyUsage = () => ({ runs: 0, input: 0, cacheWrite: 0, cacheRead: 0, output: 0 });
  const chat = { sessionId: null, messages: [], busy: false, usage: emptyUsage() };
  try { Object.assign(chat, readJson(chatPath), { busy: false }); } catch {}
  chat.usage = { ...emptyUsage(), ...chat.usage };
  const saveChat = () => writeAtomic(chatPath, JSON.stringify({ sessionId: chat.sessionId, messages: chat.messages, usage: chat.usage }, null, 2) + '\n');
  // A turn outlives its request, so the server must take its claude processes down with it, or an
  // orphan keeps editing the job under the next server.
  const children = new Set();
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(sig, () => {
      for (const c of children) c.kill('SIGTERM');
      process.exit(130);
    });
  }

  function roleKeys() {
    try {
      const j = JSON.parse(readFileSync(jobPath, 'utf8'));
      return [...j.roles.map((r) => r.key), ...(j.verbs || []).map((v) => `v-${v.key}`)];
    } catch { return []; }
  }
  function rebuild(focus) {
    let text, job;
    try { text = readFileSync(jobPath, 'utf8'); job = JSON.parse(text); } catch (e) { return fail([`${basename(jobPath)}: ${e.message}`]); }
    watchInputs(job);
    const { errors } = validate(job, { base: dir });
    if (errors.length) return fail(errors);
    page = render(job, { served: true, base: dir });
    built = inputs(text);
    lastErrors = [];
    broadcast('rebuilt', focus ? { focus } : {});
    console.log(`${new Date().toLocaleTimeString()} rebuilt ${basename(jobPath)}`);
    return [];
  }
  function fail(errors) {
    lastErrors = errors;
    chat.messages.push({ who: 'error', text: `The job no longer builds:\n${errors.join('\n')}` });
    saveChat();
    broadcast('invalid', { errors });
    console.error(errors.join('\n'));
    return errors;
  }
  function broadcast(event, data) {
    for (const res of clients) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  }

  // Everything the page is built from: the job's text, then each illustration file it names.
  function illustrations(job) {
    return [...(job?.roles || []), ...(job?.verbs || [])].filter((r) => r.illustration?.src).map((r) => illustrationPath(r.illustration, dir));
  }
  function inputs(text) {
    let job = null;
    try { job = JSON.parse(text); } catch {}
    return [text, ...illustrations(job).map((p) => { try { return readFileSync(p, 'utf8'); } catch { return ''; } })].join('\0');
  }

  let built = '';
  let pending = null;
  // Directories, not files: an editor that writes by atomic replace gives a file a new inode, and
  // a watch bound to the old one is dead from then on with no error to say so.
  const watchers = new Map();
  let watched = new Set([jobPath]);
  function watchInputs(job) {
    watched = new Set([jobPath, ...illustrations(job)]);
    const dirs = new Set([...watched].map((p) => dirname(p)));
    for (const [d, w] of watchers) if (!dirs.has(d)) { w.close(); watchers.delete(d); }
    for (const d of dirs) {
      if (watchers.has(d) || !existsSync(d)) continue;
      watchers.set(d, watch(d, (_event, name) => {
        if (name && !watched.has(resolve(d, name))) return;
        clearTimeout(pending);
        pending = setTimeout(() => { if (!chat.busy) sync(); }, 150);
      }));
    }
  }
  watchInputs(null);
  rebuild();
  // What the page was built from, never what happens to be on disk: an edit made while a chat
  // turn holds the watcher shut is still pending when the turn ends, whoever made it.
  function sync() {
    let text;
    try { text = readFileSync(jobPath, 'utf8'); } catch { return; }
    if (inputs(text) === built) return;
    rebuild();
  }

  function readState() {
    try { return readJson(statePath); } catch { return null; }
  }

  function systemPrompt() {
    return `You are the naming consultant inside a semanticore page. semanticore puts every role of a design beside twenty words other fields use for the same job, so the reader can recognize the right name instead of arguing for it.

The job file is ${jobPath}. Read it before answering anything about its contents. Edit it only when the reader asks for a change or when a proposal belongs on a list; the page rebuilds itself when the file changes.

How to answer "what about X?": say which role it fits (often not the one asked about), what it gets right, what it costs, then put it on that role's list, starred or not. Nothing proposed is refused. When the reader proposes a whole field, check the field for words for the other roles too.

Rules the job must keep, or the page will not build:
- Every role has a group with field "math".
- No duplicate within a role; no candidate may equal any role or verb key; candidates are lowercase single words.
- Recommended picks live in "defaults" (verbs keyed v-<key>) and must be among the role's words.
- In prose, \\word keeps an English use of a role word; word@v forces the verb reading.

The reader's current picks come with each message. "incumbent" is the word a role has today, "recommended" the page's pick on load, "chosen" a word the reader clicked, "kept" the incumbent chosen deliberately. Never say "default" bare. An "settled" pick is locked in: the reader has decided. Do not propose replacing it or edit that role's candidates unless the reader reopens it. Each noun role is a noun or an adjective (a state such as kept or chosen). Its candidates must be the same part of speech; when you touch a role, replace any candidate that is the wrong one, and say so. A conflict is two roles of one kind reading as the same word; point it out when it bears on the question. Roles marked "important" carry the design; spend your effort there first. Words the reader crossed off are rejections. On every turn, before anything else: if any crossed-off word is still listed, say in one sentence what the rejections have in common (field, register, length, connotation), then replace each still-listed one in the job with a new candidate in the same role that follows that lesson, keeping twenty. Apply the lesson to your other suggestions too. Never add a crossed-off word back, to any role. An "informal" role is one the reader would name this way without giving it a formal definition; do not push for one.

The page rebuilds and reloads by itself after your turn; never tell the reader to save or reload.

Be brief: a few sentences, US English, no headings.`;
  }

  function describeState(state, job) {
    if (!state?.picks) return 'No picks yet.';
    const lines = Object.entries(state.picks).map(([k, w]) => {
      const how = state.written?.[k] ? 'written in' : state.chosen?.[k] ? 'chosen' : 'recommended';
      return `${k}: ${w} (${how}${state.locked?.[k] ? ', settled' : ''}${state.informal?.[k] ? ', informal' : ''}${state.important?.[k] ? ', important' : ''})`;
    });
    for (const k of Object.keys(state.informal || {})) if (!state.picks[k]) lines.push(`${k}: no pick (informal)`);
    const struck = Object.entries(state.struck || {}).filter(([, ws]) => Object.keys(ws).length);
    if (struck.length) {
      lines.push('', 'Crossed off (rejected by the reader):');
      for (const [k, ws] of struck) {
        const role = job && (k.startsWith('v-') ? (job.verbs || []).find((v) => `v-${v.key}` === k) : job.roles.find((r) => r.key === k));
        const current = new Set(role ? words(role) : []);
        const still = Object.keys(ws).filter((w) => current.has(w));
        const gone = Object.keys(ws).filter((w) => !current.has(w));
        lines.push(`${k}: ${[still.length && `still listed: ${still.join(', ')}`, gone.length && `already removed: ${gone.join(', ')}`].filter(Boolean).join('; ')}`);
      }
    }
    const liked = Object.entries(state.starred || {}).filter(([, ws]) => Object.keys(ws).length);
    if (liked.length) lines.push('', 'Starred by the reader (words they like; learn from these as you learn from rejections):', ...liked.map(([k, ws]) => `${k}: ${Object.keys(ws).join(', ')}`));
    const noted = Object.entries(state.notes || {}).filter(([, t]) => t.trim());
    if (noted.length) lines.push('', "Reader's notes (take them as instructions and context for that role):", ...noted.map(([k, t]) => `${k}: ${t.trim()}`));
    if (job) {
      const adjectives = job.roles.filter((r) => (state.pos?.[r.key] || r.pos) === 'adjective').map((r) => r.key);
      if (adjectives.length) lines.push('', `Adjective roles (the rest are nouns): ${adjectives.join(', ')}`);
      const seen = new Map();
      for (const [prefix, list] of [['', job.roles], ['v-', job.verbs || []]]) {
        for (const r of list) {
          const k = prefix + r.key;
          const w = `${prefix}${(state.picks[k] || r.key).toLowerCase()}`;
          seen.set(w, [...(seen.get(w) || []), k]);
        }
      }
      const clashes = [...seen].filter(([, ks]) => ks.length > 1);
      if (clashes.length) lines.push('', 'Conflicts (two roles of one kind with the same word):', ...clashes.map(([w, ks]) => `${w.replace(/^v-/, '')}: ${ks.join(', ')}`));
    }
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
      children.add(child);
      child.on('exit', () => children.delete(child));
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
          } else if (ev.type === 'result') {
            if (ev.is_error) onEvent({ type: 'error', text: ev.result || 'claude reported an error' });
            const u = ev.usage || {};
            chat.usage.runs += 1;
            chat.usage.input += u.input_tokens || 0;
            chat.usage.cacheWrite += u.cache_creation_input_tokens || 0;
            chat.usage.cacheRead += u.cache_read_input_tokens || 0;
            chat.usage.output += u.output_tokens || 0;
            saveChat();
            onEvent({ type: 'usage', usage: chat.usage });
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
    saveChat();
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
      try { errors = validate(JSON.parse(after), { base: dir }).errors; } catch (e) { errors = [e.message]; }
      if (!errors.length) break;
      send({ type: 'tool', text: `job invalid, asking for a fix: ${errors[0]}` });
      prompt = `Your edit broke the job file. Fix these and nothing else:\n${errors.join('\n')}`;
      reply += '\n\n' + await runClaude(prompt, send);
      after = readFileSync(jobPath, 'utf8');
    }
    chat.messages.push({ who: 'agent', text: reply });
    saveChat();
    chat.busy = false;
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
      // A tab built from other code reloads: older pages send no code and obey only 'rebuilt'.
      if (url.searchParams.get('code') !== CODE) res.write('event: rebuilt\ndata: {}\n\n');
      else res.write(`event: hello\ndata: ${JSON.stringify({ code: CODE })}\n\n`);
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }
    if (url.pathname === '/api/state') {
      if (req.method === 'GET') return json(200, readState() || {});
      // A page posts only the roles one change touched, so a tab holding an old copy cannot drop
      // another tab's picks. Each role carries every field; null deletes it.
      const { patch, from, code } = await body();
      if (code !== CODE) return json(409, { error: 'this tab was built from other code; reload it', code: CODE });
      if (!patch || typeof patch !== 'object') return json(400, { error: 'expected { patch }' });
      const s = readState() || {};
      s.picks ||= {};
      for (const [term, fields] of Object.entries(patch)) {
        for (const [field, value] of Object.entries(fields || {})) {
          if (value === null) { if (s[field]) delete s[field][term]; }
          else (s[field] ||= {})[term] = value;
        }
      }
      writeAtomic(statePath, JSON.stringify(s, null, 2) + '\n');
      broadcast('state', { state: s, from });
      return json(200, { ok: true });
    }
    if (url.pathname === '/api/chat' && req.method === 'GET') return json(200, { messages: chat.messages, busy: chat.busy, usage: chat.usage });
    if (url.pathname === '/api/chat/reset' && req.method === 'POST') {
      chat.sessionId = null;
      chat.messages = [];
      chat.usage = emptyUsage();
      saveChat();
      return json(200, { ok: true });
    }
    if (url.pathname === '/api/chat' && req.method === 'POST') {
      const { message, state } = await body();
      if (!message) return json(400, { error: 'no message' });
      if (chat.busy) return json(409, { error: 'busy' });
      res.writeHead(200, { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store' });
      res.flushHeaders();
      const keysBefore = new Set(roleKeys());
      const changed = await converse(message, state, (ev) => {
        if (ev.type === 'error') { chat.messages.push({ who: 'error', text: ev.text }); saveChat(); }
        res.write(JSON.stringify(ev) + '\n');
      });
      res.end(JSON.stringify({ type: 'done' }) + '\n');
      if (changed) rebuild(roleKeys().find((k) => !keysBefore.has(k)));
      sync();
      return;
    }
    res.writeHead(404);
    res.end();
  });
  // A chat turn can run for minutes; Node's default request timeout would cut it off.
  server.requestTimeout = 0;
  server.headersTimeout = 0;
  // Resolves with the port actually bound, so a caller may pass 0 and ask afterwards.
  const ready = new Promise((ok) => {
    server.listen(port, '::', () => {
      const bound = server.address().port;
      lock.note({ port: bound });
      console.log(`semanticore: http://localhost:${bound}/  (${basename(jobPath)}, chat model ${model}${existsSync(statePath) ? `, picks from ${basename(statePath)}` : ''})`);
      ok(bound);
    });
  });

  function close() {
    clearTimeout(pending);
    for (const w of watchers.values()) w.close();
    for (const c of children) c.kill('SIGTERM');
    process.off('exit', lock.release);
    lock.release();
    server.closeAllConnections?.();
    return new Promise((ok) => server.close(ok));
  }

  return { server, ready, close };
}
