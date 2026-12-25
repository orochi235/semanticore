// Follows an agent's edits to a file from the text its turn started with, so that what is on disk
// at the end can be told apart from what the agent did. `Edit` replaces the first match, or every
// one, and changes nothing when it fails.
export function followEdits(start) {
  let text = start;
  const asked = new Map();
  const apply = (from, { old_string: was, new_string: now, replace_all: all }) =>
    typeof was !== 'string' || !was ? from : from.split(was).reduce((a, b, i) => a + (all || i === 1 ? now : was) + b);

  return {
    asked: (id, input) => { asked.set(id, input); },
    // Claude Code reports the strings it matched, which can differ from the ones it was asked for in
    // their quotation marks.
    answered(id, ok, result) {
      const input = asked.get(id);
      if (!input) return;
      asked.delete(id);
      if (!ok) return;
      const matched = typeof result?.oldString === 'string' && typeof result.newString === 'string';
      text = apply(text, matched ? { ...input, old_string: result.oldString, new_string: result.newString } : input);
    },
    // Whether the file holds the agent's work and nothing else. An edit whose answer never came, as
    // when the turn was stopped, may or may not have landed.
    explains(actual) {
      if (sameJson(text, actual)) return true;
      let maybe = text;
      for (const input of asked.values()) {
        maybe = apply(maybe, input);
        if (sameJson(maybe, actual)) return true;
      }
      return false;
    },
  };
}

function sameJson(a, b) {
  if (a === b) return true;
  try { return JSON.stringify(JSON.parse(a)) === JSON.stringify(JSON.parse(b)); } catch { return false; }
}
