import { readFileSync } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';
import { validate } from './validate.js';
import { runClaude } from './claude.js';
import { followEdits } from './edits.js';
import { describeRole, describeState, systemPrompt } from './prompt.js';
import { readJson, writeAtomic } from './store.js';

const MAX_FIX_TURNS = 2;
// One message's turn, its fixes included. An answer is a few sentences and a role's worth of edits, which
// takes a minute or two and a few thousand characters.
const LIMITS = { ms: 10 * 60_000, characters: 200_000 };

const emptyUsage = () => ({ runs: 0, input: 0, cacheWrite: 0, cacheRead: 0, output: 0 });

// The conversation about one job: its transcript, kept in a file beside the job, and the one turn
// that may be running. Each turn runs `claude -p` on the job, which it may edit.
export function chatSession(jobPath, { model, configDir, limits = {} }) {
  const { ms, characters } = { ...LIMITS, ...limits };
  const path = join(dirname(jobPath), `${basename(jobPath, extname(jobPath))}.chat.json`);
  let { sessionId = null, messages = [], usage = {} } = readJson(path) || {};
  usage = { ...emptyUsage(), ...usage };
  const save = () => writeAtomic(path, JSON.stringify({ sessionId, messages, usage }, null, 2) + '\n');
  let turn = null;

  function note(who, text) {
    messages.push({ who, text });
    save();
  }

  // Ends the running turn. What it already changed in the job stays.
  function stop(why) {
    if (!turn || turn.stopped) return;
    turn.stopped = why;
    turn.run?.stop();
  }

  async function run(prompt, edits, show) {
    turn.run = runClaude(prompt, {
      jobPath, model, configDir, sessionId, system: systemPrompt(jobPath),
      on: {
        show,
        session: (id) => { sessionId = id; },
        wrote: (n) => { turn.wrote += n; if (turn.wrote > characters) stop(`Stopped after ${characters.toLocaleString('en-US')} characters of output.`); },
        edit: edits.asked,
        edited: edits.answered,
        usage: (u) => {
          usage.runs += 1;
          usage.input += u.input_tokens || 0;
          usage.cacheWrite += u.cache_creation_input_tokens || 0;
          usage.cacheRead += u.cache_read_input_tokens || 0;
          usage.output += u.output_tokens || 0;
          save();
          show({ type: 'usage', usage });
        },
      },
    });
    return turn.run.done;
  }

  function problems(text) {
    try { return validate(JSON.parse(text), { base: dirname(jobPath) }).errors; } catch (e) { return [e.message]; }
  }

  async function converse(message, state, show) {
    const before = readFileSync(jobPath, 'utf8');
    const edits = followEdits(before);
    let job = null;
    try { job = JSON.parse(before); } catch {}
    const tagged = message.match(/^@([\w-]+)\s/);
    const focus = tagged && job ? describeRole(job, tagged[1]) : '';
    let reply = await run(`${focus}Current picks:\n${describeState(state, job)}\n\n${message}`, edits, show);
    let after = readFileSync(jobPath, 'utf8');
    for (let fix = 0; after !== before && fix < MAX_FIX_TURNS && !turn.stopped; fix++) {
      const errors = problems(after);
      if (!errors.length) break;
      show({ type: 'tool', text: `job invalid, asking for a fix: ${errors[0]}` });
      reply += '\n\n' + await run(`Your edit broke the job file. Fix these and nothing else:\n${errors.join('\n')}`, edits, show);
      after = readFileSync(jobPath, 'utf8');
    }
    if (reply.trim()) note('agent', reply);
    if (turn.stopped) show({ type: 'note', text: turn.stopped });
    if (!edits.explains(after)) show({ type: 'note', text: `${basename(jobPath)} was also changed outside this chat during this turn, so the answer above may not fit the job as it is now.` });
    return after !== before;
  }

  // Runs one message's turn, telling `send` what happens, and resolves with whether the job changed.
  async function say(message, state, send) {
    if (turn) throw new Error('a turn is already running');
    note('you', message);
    const show = (ev) => {
      if (ev.type === 'error' || ev.type === 'note') note(ev.type, ev.text);
      send(ev);
    };
    let ended;
    turn = { run: null, stopped: null, wrote: 0, ended: new Promise((ok) => { ended = ok; }) };
    const deadline = setTimeout(() => stop(`Stopped after ${duration(ms)}.`), ms);
    try {
      return await converse(message, state, show);
    } catch (e) {
      show({ type: 'error', text: e.message });
      return true;
    } finally {
      clearTimeout(deadline);
      turn = null;
      ended();
    }
  }

  return {
    get busy() { return !!turn; },
    history: () => ({ messages, busy: !!turn, usage }),
    note,
    say,
    cancel: () => stop('Stopped.'),
    // A turn still running would write its answer into the new conversation.
    async reset() {
      const ending = turn?.ended;
      stop('Stopped.');
      await ending;
      sessionId = null;
      messages = [];
      usage = emptyUsage();
      save();
    },
    // A turn outlives its request, so the server takes its claude process down with it, or an orphan
    // keeps editing the job under the next server.
    async close() {
      const ending = turn?.ended;
      stop('Stopped.');
      await ending;
    },
  };
}

function duration(ms) {
  const [n, unit] = ms < 60_000 ? [Math.round(ms / 1000), 'second'] : [Math.round(ms / 60_000), 'minute'];
  return `${n} ${unit}${n === 1 ? '' : 's'}`;
}
