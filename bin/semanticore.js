#!/usr/bin/env node
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, basename, extname, dirname, join } from 'node:path';
import { validate } from '../src/validate.js';
import { render } from '../src/render.js';

const USAGE = `semanticore build <job.json> [-o <page.html>]   validate a job and write its page
semanticore check <job.json>                     validate only
semanticore serve <job.json> [--port 4870] [--model sonnet] [--config-dir <dir>]
                                                 serve the page with live rebuild and chat
semanticore new <title> <role>... [-o job.json]  scaffold a job from role keys (verbs as v-<key>)`;

const [cmd, ...rest] = process.argv.slice(2);
if (rest.includes('--help') || rest.includes('-h')) { console.log(USAGE); process.exit(0); }

function flag(args, name, fallback) {
  const i = args.indexOf(name);
  if (i < 0) return fallback;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
}

function load(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    console.error(`${path}: ${e.message}`);
    process.exit(2);
  }
}

function report(path, { errors, warnings }) {
  for (const w of warnings) console.error(`${path}: warning: ${w}`);
  for (const e of errors) console.error(`${path}: ${e}`);
  return errors.length === 0;
}

switch (cmd) {
  case 'build': {
    const args = [...rest];
    const outArg = flag(args, '-o');
    const path = args[0];
    if (!path) { console.error(USAGE); process.exit(2); }
    const job = load(path);
    if (!report(path, validate(job, { base: dirname(resolve(path)) }))) process.exit(1);
    const out = outArg || join(dirname(path), basename(path, extname(path)) + '.html');
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, render(job, { base: dirname(resolve(path)) }));
    console.log(`${out}: ${job.roles.length} roles, ${(job.verbs || []).length} verbs`);
    break;
  }
  case 'check': {
    const path = rest[0];
    if (!path) { console.error(USAGE); process.exit(2); }
    const job = load(path);
    const ok = report(path, validate(job, { base: dirname(resolve(path)) }));
    if (ok) console.log(`${path}: ok`);
    process.exit(ok ? 0 : 1);
  }
  case 'serve': {
    const args = [...rest];
    const port = Number(flag(args, '--port', '4870'));
    const model = flag(args, '--model', 'sonnet');
    const configDir = flag(args, '--config-dir');
    const path = args[0];
    if (!path) { console.error(USAGE); process.exit(2); }
    const { serve } = await import('../src/serve.js');
    try {
      serve(resolve(path), { port, model, configDir });
    } catch (e) {
      if (e.code !== 'ELOCKED') throw e;
      console.error(`${path} is already being served: ${e.message}`);
      process.exit(1);
    }
    break;
  }
  case 'new': {
    const args = [...rest];
    const out = flag(args, '-o');
    const [title, ...keys] = args;
    if (!title || !keys.length) { console.error(USAGE); process.exit(2); }
    const role = (key, kind) => ({
      key, title: kind === 'noun' ? key.charAt(0).toUpperCase() + key.slice(1) : key, ...(kind === 'noun' ? { was: key } : {}), kind,
      description: '', gloss: { lead: '', items: [] },
      groups: [{ field: 'math', words: [] }],
      ...(kind === 'noun' ? {} : { signature: `${key}()` }),
    });
    const job = {
      title, name: title.replace(/\s+vocabulary$/i, ''), status: `Naming open · ${new Date().toISOString().slice(0, 10)}`, date: new Date().toISOString().slice(0, 10), lang: 'en',
      fields: [],
      roles: keys.filter((k) => !k.startsWith('v-')).map((k) => role(k, 'noun')),
      verbs: keys.filter((k) => k.startsWith('v-')).map((k) => role(k.slice(2), 'verb')),
      sets: [], defaults: {}, written: [], relations: [], algebra: [],
      prose: { why: null, recommendation: null },
    };
    const text = JSON.stringify(job, null, 2) + '\n';
    if (out) writeFileSync(out, text); else process.stdout.write(text);
    break;
  }
  default:
    console.error(USAGE);
    process.exit(cmd ? 2 : 0);
}
