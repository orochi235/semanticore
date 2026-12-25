import { words } from './validate.js';

// What the chat agent is told: the standing rules, the reader's picks, and the role a message is about.
export function systemPrompt(jobPath) {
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

export function describeState(state, job) {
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

export function describeRole(job, key) {
  const verbKey = key.startsWith('v-') ? key.slice(2) : null;
  const role = verbKey ? (job.verbs || []).find((v) => v.key === verbKey) : job.roles.find((r) => r.key === key);
  if (!role) return '';
  return `The reader is asking about the ${role.kind} "${role.key}" (${role.description}); its candidates are: ${words(role).join(', ')}.\n\n`;
}
