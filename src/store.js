import { readFileSync, writeFileSync, renameSync, existsSync, rmSync } from 'node:fs';

// Write through a unique temp file and rename, so a crash mid-write leaves the old file whole.
export function writeAtomic(path, text) {
  const tmp = `${path}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmp, text);
  renameSync(tmp, path);
}

// A file that exists but does not parse is moved aside rather than left for the next write to
// replace, since it is the only copy of what it held.
export function readJson(path) {
  if (!existsSync(path)) return null;
  const text = readFileSync(path, 'utf8');
  try { return JSON.parse(text); } catch {
    renameSync(path, `${path}.unreadable-${Date.now()}`);
    return null;
  }
}

function alive(pid) {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}

// Claims a path for this process, or throws naming the live process that holds it. A lock whose
// process is gone was left by a crash and is taken over.
export function acquireLock(path) {
  const write = (extra, flag) => writeFileSync(path, JSON.stringify({ pid: process.pid, ...extra }) + '\n', { flag });
  try { write({}, 'wx'); } catch (e) {
    if (e.code !== 'EEXIST') throw e;
    let holder = {};
    try { holder = JSON.parse(readFileSync(path, 'utf8')); } catch {}
    if (Number.isInteger(holder.pid) && alive(holder.pid)) {
      throw Object.assign(new Error(`held by process ${holder.pid}${holder.port ? ` on port ${holder.port}` : ''}; if that is not a semanticore server, delete ${path}`), { code: 'ELOCKED', holder });
    }
    rmSync(path, { force: true });
    write({}, 'wx');
  }
  let held = true;
  return {
    note: (extra) => { if (held) write(extra, 'w'); },
    release: () => { if (held) { held = false; rmSync(path, { force: true }); } },
  };
}
