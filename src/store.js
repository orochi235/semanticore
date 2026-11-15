import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';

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
