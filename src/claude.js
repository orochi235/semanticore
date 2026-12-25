import { spawn } from 'node:child_process';
import { basename, dirname } from 'node:path';

// How long a stopped run gets to exit before it is killed outright, and how long its last output
// is waited for once it has exited.
const EXIT_MS = 5000;
const DRAIN_MS = 1000;

// Runs one `claude -p` turn on a job. `on` hears what it does as it happens: `session` its id,
// `wrote` how many characters the model produced, `edit` and `edited` an edit asked for and its
// result, `usage` its token counts, and `show` what the reader sees. `done` resolves with the reply,
// whether the run finished or was stopped.
export function runClaude(prompt, { jobPath, model, configDir, sessionId, system, on }) {
  const args = ['-p', prompt, '--output-format', 'stream-json', '--verbose', '--include-partial-messages',
    '--model', model, '--setting-sources', 'project', '--strict-mcp-config',
    '--tools', 'Read', 'Edit', 'Grep', '--allowedTools', 'Read', 'Grep', `Edit(/${jobPath})`,
    '--append-system-prompt', system];
  if (sessionId) args.push('--resume', sessionId);
  const env = { ...process.env };
  if (configDir) env.CLAUDE_CONFIG_DIR = configDir;
  const child = spawn('claude', args, { cwd: dirname(jobPath), env, stdio: ['ignore', 'pipe', 'pipe'] });
  let stopped = false;
  let killer = null;
  let text = '';
  let stderr = '';
  const say = (t) => { text += t; on.show({ type: 'text', text: t }); };

  function streamed(event) {
    if (event?.type === 'content_block_delta') {
      const d = event.delta || {};
      on.wrote((d.text ?? d.partial_json ?? d.thinking ?? '').length);
      if (d.type === 'text_delta') say(d.text);
    } else if (event?.type === 'content_block_start' && event.content_block?.type === 'text' && text) say('\n\n');
  }

  function hear(ev) {
    if (ev.session_id) on.session(ev.session_id);
    const blocks = Array.isArray(ev.message?.content) ? ev.message.content : [];
    if (ev.type === 'stream_event') streamed(ev.event);
    else if (ev.type === 'assistant') {
      for (const block of blocks) {
        if (block.type !== 'tool_use') continue;
        if (block.name === 'Edit') on.edit(block.id, block.input || {});
        on.show({ type: 'tool', text: `${block.name} ${block.input?.file_path ? basename(block.input.file_path) : block.input?.pattern || ''}`.trim() });
      }
    } else if (ev.type === 'user') {
      for (const block of blocks) if (block.type === 'tool_result') on.edited(block.tool_use_id, !block.is_error, ev.tool_use_result);
    } else if (ev.type === 'result') {
      if (ev.is_error && !stopped) on.show({ type: 'error', text: ev.result || 'claude reported an error' });
      on.usage(ev.usage || {});
    }
  }

  let buf = '';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk) => {
    buf += chunk;
    const lines = buf.split('\n');
    buf = lines.pop();
    for (const line of lines) {
      if (!line.trim()) continue;
      let ev;
      try { ev = JSON.parse(line); } catch { continue; }
      hear(ev);
    }
  });
  child.stderr.on('data', (c) => { stderr += c; });

  const done = new Promise((resolve) => {
    child.on('error', (e) => { on.show({ type: 'error', text: `could not run claude: ${e.message}` }); resolve(text); });
    // A process claude started can hold its output open after it exits, and 'close' waits for that.
    child.on('exit', () => {
      clearTimeout(killer);
      if (stopped) setTimeout(() => { child.stdout.destroy(); resolve(text); }, DRAIN_MS);
    });
    child.on('close', (code) => {
      if (!stopped && code !== 0 && stderr.trim()) on.show({ type: 'error', text: stderr.trim().split('\n').slice(-3).join('\n') });
      resolve(text);
    });
  });

  function stop() {
    if (stopped) return;
    stopped = true;
    child.kill('SIGTERM');
    killer = setTimeout(() => child.kill('SIGKILL'), EXIT_MS);
  }
  return { done, stop };
}
