import { createServer } from 'node:http';
import { readFileSync, existsSync, watch } from 'node:fs';
import { dirname, basename, extname, join, resolve } from 'node:path';
import { validate } from './validate.js';
import { render, CODE } from './render.js';
import { illustrationPath } from './illustrate.js';
import { chatSession } from './chat.js';
import { acquireLock, readJson, writeAtomic } from './store.js';

// Serves one job's page, rebuilds it when the job file changes, keeps the reader's picks in a
// file beside the job, and relays chat to `claude -p`, which runs on whatever Claude Code login
// the server's environment has, so it spends subscription usage rather than API credit.
export function serve(jobPath, { port, model, configDir, limits }) {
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
  const chat = chatSession(jobPath, { model, configDir, limits });
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(sig, () => {
      chat.close();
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
    chat.note('error', `The job no longer builds:\n${errors.join('\n')}`);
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
    if (url.pathname === '/api/chat' && req.method === 'GET') return json(200, chat.history());
    if (url.pathname === '/api/chat/reset' && req.method === 'POST') {
      await chat.reset();
      return json(200, { ok: true });
    }
    if (url.pathname === '/api/chat/cancel' && req.method === 'POST') {
      chat.cancel();
      return json(200, { ok: true });
    }
    if (url.pathname === '/api/chat' && req.method === 'POST') {
      const { message, state } = await body();
      if (!message) return json(400, { error: 'no message' });
      if (chat.busy) return json(409, { error: 'busy' });
      res.writeHead(200, { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store' });
      res.flushHeaders();
      const keysBefore = new Set(roleKeys());
      const changed = await chat.say(message, state, (ev) => res.write(JSON.stringify(ev) + '\n'));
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

  async function close() {
    clearTimeout(pending);
    for (const w of watchers.values()) w.close();
    await chat.close();
    process.off('exit', lock.release);
    lock.release();
    server.closeAllConnections?.();
    return new Promise((ok) => server.close(ok));
  }

  return { server, ready, close };
}
