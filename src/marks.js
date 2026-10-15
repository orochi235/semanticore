// The inline marks prose fields carry: \word keeps an English use, word@v and word@n force a
// reading where a word could be either role.
const KEEP = /\\([A-Za-z][A-Za-z'-]*)/g;
const FORCED = /\b([A-Za-z][A-Za-z-]*)@([vn])\b/g;

export function findMarks(html) {
  const out = [];
  for (const m of html.matchAll(FORCED)) out.push({ word: m[1], sense: m[2] });
  return out;
}

// Resolve a forced mark to the role it names, or null.
export function resolveMark(word, sense, index) {
  const lower = word.toLowerCase();
  if (sense === 'v') {
    for (const v of index.verbs) {
      const form = index.lang.formOf(v.key, lower);
      if (form >= 0) return { kind: 'verb', key: v.key, form };
    }
    return null;
  }
  for (const r of index.nouns) {
    const forms = index.lang.nounForms(r.key);
    const i = forms.indexOf(lower);
    if (i >= 0) return { kind: 'noun', key: r.key, plural: i > 0 };
  }
  return null;
}

const isCap = (w) => w[0] !== w[0].toLowerCase();

export function applyMarks(html, index, tag = 'span') {
  return html
    .replace(KEEP, (_, w) => `<${tag} class="keep">${w}</${tag}>`)
    .replace(FORCED, (whole, w, sense) => {
      const hit = resolveMark(w, sense, index);
      if (!hit) return w;
      const cap = isCap(w) ? '1' : '';
      if (hit.kind === 'verb') return `<${tag} class="vb" data-v="v-${hit.key}" data-form="${hit.form}" data-cap="${cap}">${w}</${tag}>`;
      return `<${tag} class="r" data-r="${hit.key}" data-plural="${hit.plural ? '1' : ''}" data-cap="${cap}">${w}</${tag}>`;
    });
}
