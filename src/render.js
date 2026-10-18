import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { makeLang } from './lang/en.js';
import { indexJob } from './validate.js';
import { RELATIONS, ORDER } from './relations.js';
import { applyMarks } from './marks.js';
import { renderIllustration } from './illustrate.js';
import { mapDiagram, roleDiagram, DEFS } from './diagram.js';

const here = new URL('.', import.meta.url);
const CSS = readFileSync(new URL('tokens.css', here), 'utf8') + readFileSync(new URL('page.css', here), 'utf8') + readFileSync(new URL('diagram.css', here), 'utf8');
const JS = readFileSync(new URL('page.js', here), 'utf8');
// What a tab and the server must agree on to talk: a tab built from other code reloads.
export const CODE = createHash('sha256').update(CSS).update(JS).update(readFileSync(new URL('lang/en.js', here), 'utf8')).digest('hex').slice(0, 10);
const FONTS = 'https://fonts.googleapis.com/css2?family=Instrument+Sans:ital,wght@0,400;0,500;0,600;1,400&family=Literata:ital,opsz,wght@0,7..72,400;0,7..72,500;0,7..72,600;1,7..72,400;1,7..72,500;1,7..72,600&family=JetBrains+Mono:wght@400;500&display=swap';
const STANDARD_PROSE = ['why', 'relations', 'map', 'algebraIntro', 'sets', 'terms', 'verbs', 'operations', 'recommendation'];
const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const text = (html) => html.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim();
const count = (n) => (n < NUMBERS.length ? NUMBERS[n] : String(n));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const plural = (n, one, many) => `${count(n)} ${n === 1 ? one : many}`;

export function slug(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export function render(job, { served = false, base } = {}) {
  const ix = indexJob(job);
  if (!base && [...ix.roles, ...ix.verbs].some((r) => r.illustration)) throw new Error('render: the job has illustrations, so it needs the base directory they are relative to');
  const S = ix.lang.strings;
  const m = (html) => applyMarks(html || '', ix);
  const prose = job.prose || {};
  const notes = Object.entries(prose).filter(([k, v]) => v && !STANDARD_PROSE.includes(k));
  const pickKey = (r) => (r.kind === 'verb' || r.kind === 'operation' ? `v-${r.key}` : r.key);
  const vbSpan = (v) => `<span class="vb" data-v="v-${v.key}">${esc(v.key)}</span>`;
  // A role's own name, live: the page shows its current pick and marks whether it is settled.
  const diagrams = new Set(job.diagrams || ['map', 'roles']);
  const relName = (rel) => S.relations?.[rel] || rel;
  const map = diagrams.has('map') ? mapDiagram(ix, relName) : null;
  const rSpan = (r) => (r.kind === 'fixed' ? esc(r.title.toLowerCase()) : `<span class="r" data-r="${r.key}" data-plural="" data-cap="" data-title="${esc(r.title.toLowerCase())}">${esc(r.title.toLowerCase())}</span>`);

  const nav = [];
  const navItem = (href, label) => nav.push(`    <li><a href="#${href}">${label}</a></li>`);
  if (prose.why) navItem('why', esc(text(prose.why.title)));
  if (job.relations?.length) navItem('relations', esc(text(prose.relations?.title || 'The roles, as relations')));
  if (map) navItem('map', esc(text(prose.map?.title || 'The roles, as a map')));
  if (job.algebra?.length) navItem('algebra', esc(text(prose.algebraIntro?.title || 'The roles, as algebra')));
  if (job.sets?.length) navItem('sets', esc(text(prose.sets?.title || 'Consistent sets')));
  navItem('pick', S.yourSet);
  nav.push(`    <li class="grp"><span data-ui="roles">${S.roles}</span></li>`);
  for (const r of ix.roles) navItem(`t-${r.key}`, rSpan(r));
  if (ix.host.length) {
    nav.push(`    <li class="grp">${S.verbs}</li>`);
    for (const v of ix.host) navItem(`t-v-${v.key}`, vbSpan(v));
  }
  if (ix.ops.length) {
    nav.push(`    <li class="grp">${S.operations}</li>`);
    for (const v of ix.ops) navItem(`t-v-${v.key}`, vbSpan(v));
  }
  nav.push(`    <li class="grp sc-informal-grp" hidden><span data-ui="informal">${S.informal}</span></li>`);
  if (notes.length || prose.recommendation) {
    nav.push(`    <li class="grp grp-notes">${S.notes}</li>`);
    for (const [k, v] of notes) navItem(slug(k), esc(text(v.title)));
    if (prose.recommendation) navItem('take', esc(text(prose.recommendation.title)));
  }

  const h = job.header || {};
  const name = job.name || job.title.replace(/\s+vocabulary$/i, '');
  const out = [];
  const push = (s) => out.push(s);

  push(`<header>
  <h1>${esc(name)}</h1>
  ${h.heading ? `<p class="sub">${m(h.heading)}</p>` : ''}
  <span class="status">${esc(job.status)}</span>
</header>`);

  if (prose.why) push(`\n<h2 id="why">${m(prose.why.title)}</h2>\n${m(prose.why.body)}`);

  if (job.relations?.length) {
    const block = `<div class="rel">\n${job.relations.map((r) => `  <div class="f">${m(r.formula)}</div><div class="g">${m(r.gloss)}</div>`).join('\n')}\n</div>`;
    push(`\n<h2 id="relations">${m(prose.relations?.title || 'The roles, as relations')}</h2>\n${place(m(prose.relations?.body), '<?relations?>', block)}`);
  }
  if (map) push(`\n<h2 id="map">${m(prose.map?.title || 'The roles, as a map')}</h2>\n${place(m(prose.map?.body), '<?map?>', `<div class="sc-map">${map}</div>`)}`);
  if (job.algebra?.length) {
    const block = `<div class="alg">\n${job.algebra.map((a) => `  <div class="k">${esc(a.key)}</div>\n  <div class="v">${m(a.body)}</div>`).join('\n')}\n</div>`;
    push(`\n<h2 id="algebra">${m(prose.algebraIntro?.title || 'The roles, as algebra')}</h2>\n${place(m(prose.algebraIntro?.body), '<?algebra?>', block)}`);
  }

  if (job.sets?.length) {
    const byKey = new Map(ix.roles.map((r) => [r.key, r]));
    const rows = job.sets.map((s) => `  <tr data-role="${s.role}"><td class="mine" data-for="${s.role}"></td><td class="role">${esc(byKey.get(s.role)?.description || s.role)}</td>${job.fields.map((f) => `<td>${s.words[f] == null ? '—' : esc(s.words[f])}</td>`).join('')}</tr>`);
    push(`\n<h2 id="sets">${m(prose.sets?.title || 'Consistent sets')}</h2>\n${m(prose.sets?.body)}
<div class="tbl"><table class="vocab">
  <tr><th>${S.yours}</th><th>${S.role}</th>${job.fields.map((f) => `<th>${esc(f)}</th>`).join('')}</tr>
${rows.join('\n')}
</table></div>`);
  }

  const mineRows = [
    ...ix.roles.map((r) => r.kind === 'fixed'
      ? `  <tr><td class="fixedcell">${esc(r.key)}</td><td class="role">${esc(r.description)}</td><td class="now">${esc(r.was)}</td></tr>`
      : `  <tr><td class="mine" data-for="${r.key}"></td><td class="role">${esc(r.description)}</td><td class="now">${esc(r.was)}</td></tr>`),
    ...ix.verbs.map((v) => `  <tr><td class="mine" data-for="v-${v.key}"></td><td class="role">${vbSpan(v)}</td><td class="now">${esc(v.key)}</td></tr>`),
  ];
  push(`\n<h2 id="pick">${S.yourSet}</h2>
<p class="legend">Click a word to pick it, write one in, or click the dashed incumbent to keep it. A word you chose, the incumbent included, has a white border inside its edge and is boxed wherever it appears. A word the page recommended has neither: it carries a dashed underline until you click it. <span class="star">☆</span> marks the words the job suggests defending; point at a word and press f to give it your own <span class="star">★</span>. <b>Settle</b> a role to lock its pick in: its words stop responding, and reset and clear leave it alone. Tick <i>important</i> for a role the design rests on; the page suggests the ones its prose mentions most. Tick <i>informal</i> for a word you would use without a formal definition; it shows in italic with a dashed underline. Point at a word and press x to cross it off; press x again to restore it. The page opens on the recommended set and remembers your picks in this browser. <button class="clear" id="reset" type="button">${S.reset}</button> <button class="clear" id="clear" type="button">${S.clear}</button></p>
<div class="tbl"><table id="mine">
  <tr><th>${S.yours}</th><th>${S.role}</th><th>${S.was}</th></tr>
${mineRows.join('\n')}
</table></div>
<div class="snaps">
  <h3>${S.snapshots}</h3>
  <div class="snap-new"><input class="wi" type="text" id="snap-name" placeholder="${S.snapshotName}" autocomplete="off" spellcheck="false"><button class="clear" id="snap-save" type="button">${S.saveSnapshot}</button></div>
  <ol id="snap-list"></ol>
</div>`);

  // Every link shows on both roles: as declared on one, as its inverse on the other.
  const links = new Map();
  const addLink = (from, rel, to) => {
    const byRel = links.get(from) || new Map();
    const tos = byRel.get(rel) || [];
    if (!tos.includes(to)) tos.push(to);
    byRel.set(rel, tos);
    links.set(from, byRel);
  };
  for (const r of [...ix.roles, ...ix.verbs]) {
    for (const l of r.links || []) {
      addLink(pickKey(r), l.rel, l.to);
      addLink(l.to, RELATIONS[l.rel], pickKey(r));
    }
  }
  const linkTarget = (key) => {
    const t = ix.byPickKey.get(key);
    if (t.kind === 'verb' || t.kind === 'operation') return `<span class="vb" data-v="${key}" data-form="0" data-cap="">${esc(t.key)}</span>`;
    if (t.kind === 'fixed') return `<a href="#t-${key}">${esc(t.key)}</a>`;
    return `<span class="r" data-r="${key}" data-plural="" data-cap="">${esc(t.key)}</span>`;
  };
  const linkLine = (r) => {
    const byRel = links.get(pickKey(r));
    if (!byRel) return '';
    return `<p class="links">${[...byRel].sort(([a], [b]) => ORDER.get(a) - ORDER.get(b)).map(([rel, tos]) => `<span class="rel-name">${esc(S.relations?.[rel] || rel)}</span> ${tos.map(linkTarget).join(', ')}`).join(' · ')}</p>`;
  };

  const term = (r) => {
    const verb = r.kind === 'verb' || r.kind === 'operation';
    const key = pickKey(r);
    const cls = ['term', r.kind === 'fixed' && 'fixed', verb && 'verb', r.kind === 'operation' && 'op'].filter(Boolean).join(' ');
    const title = verb ? vbSpan(r) : rSpan(r);
    const was = verb ? r.signature : r.was;
    const gloss = `<div class="gloss"><p>${m(r.gloss.lead)}</p>${r.illustration ? renderIllustration(r.illustration, key, base, ix, m) : ''}${linkLine(r)}${(diagrams.has('roles') && roleDiagram(ix, key, relName)) || ''}${r.gloss.items?.length ? `<ul>${r.gloss.items.map((i) => `<li>${m(i)}</li>`).join('')}</ul>` : ''}</div>`;
    const ask = `<button class="sc-ask" type="button" data-for="${key}">${S.ask}</button>`;
    const posToggle = verb ? '' : `<button class="sc-pos" type="button" title="${S.posHint}">${S.noun}</button>`;
    const informal = `<label class="sc-flag sc-informal" title="${S.informalHint}"><input type="checkbox"><span data-ui="informal">${S.informal}</span></label><label class="sc-flag sc-important" title="${S.importantHint}"><input type="checkbox"><span data-ui="important">${S.important}</span></label>`;
    if (r.kind === 'fixed') {
      return `<section class="${cls}" id="t-${key}" data-term="${key}">
  <div class="term-head"><h3>${title}</h3><span class="now" data-was="${esc((verb ? r.key : r.was).toLowerCase())}">${S.was} <code>${esc(was)}</code></span><span class="status">${S.fixed}</span>${posToggle}${informal}${ask}<span class="sc-conflict" hidden></span></div>
  ${gloss}
</section>`;
    }
    const rows = r.groups.map((g) => `    <div class="field">${esc(g.field)}</div><div class="words">${g.words.map((w) => `<button class="w${w.star ? ' star' : ''}">${esc(w.word)}</button>`).join('')}</div>`);
    return `<section class="${cls}" id="t-${key}" data-term="${key}">
  <div class="term-head"><h3>${title}</h3><span class="now" data-was="${esc((verb ? r.key : r.was).toLowerCase())}">${S.was} <code>${esc(was)}</code></span>${posToggle}<button class="sc-lock" type="button" aria-pressed="false">${S.settle}</button>${informal}${ask}<span class="sc-conflict" hidden></span></div>
  ${gloss}
  <div class="bank">
  <div class="rows">
    <div class="field"><span data-ui="incumbent">${S.incumbent}</span></div><div class="words"><button class="w keep">${esc(r.key)}</button></div>
${rows.join('\n')}
    <div class="field">${S.writeIn}</div><div class="words"><input class="wi" type="text" id="write-${key}" data-term="${key}" placeholder="${S.writeInPlaceholder}" autocomplete="off" spellcheck="false"></div>
  </div>
  <textarea class="sc-notes" data-term="${key}" aria-label="${S.notesLabel}: ${esc(r.key)}" placeholder="${S.notesPlaceholder}"></textarea>
  </div>
</section>`;
  };

  push(`\n<h2 id="roles"><span data-ui="roles">${cap(S.roles)}</span></h2>\n${prose.terms ? m(prose.terms.body) : '<p>Each role, what it is, and twenty words for it from the fields that already have one.</p>'}`);
  for (const r of ix.roles) push('\n' + term(r));

  const api = (vs) => `<p class="api">${vs.map((v) => `<code>${signature(v)}</code>`).join(' · ')}</p>`;
  if (ix.host.length) {
    push(`\n<h2 id="verbs">${S.verbs}</h2>\n${prose.verbs ? m(prose.verbs.body) : `<p>The methods a host calls. A pick substitutes wherever the page uses the verb in its API sense, conjugated to match.</p>`}\n${api(ix.host)}`);
    for (const v of ix.host) push('\n' + term(v));
  }
  if (ix.ops.length) {
    push(`\n<h3 id="ops">${S.operations}</h3>\n${prose.operations ? m(prose.operations.body) : '<p>The operations the design performs itself. A host never calls them, but every definition names them.</p>'}\n${api(ix.ops)}`);
    for (const v of ix.ops) push('\n' + term(v));
  }

  push(`\n<h2 id="informal" class="sc-informal-h" hidden><span data-ui="informal">${cap(S.informal)}</span></h2>`);
  for (const [k, v] of notes) push(`\n<h2 id="${slug(k)}">${m(v.title)}</h2>\n${m(v.body)}`);
  if (prose.recommendation) push(`\n<h2 id="take">${m(prose.recommendation.title)}</h2>\n${m(prose.recommendation.body)}`);

  const build = createHash('sha256').update(JSON.stringify(job)).update(CSS).update(JS).digest('hex').slice(0, 10);
  push(`\n<p class="stamp">semanticore build ${build}</p>`);

  const config = {
    storageKey: `semanticore:${slug(job.title)}`,
    served,
    code: CODE,
    irregular: job.irregular || null,
    nouns: ix.nouns.map((r) => r.key),
    verbs: Object.fromEntries(ix.verbs.map((v) => [`v-${v.key}`, v.key])),
    defaults: job.defaults || {},
    important: job.important || suggestImportant(job, ix),
    // Controls named after one of the job's own roles show that role's current word.
    ui: Object.fromEntries([['settle', 'v-settle'], ['settled', 'settled'], ['informal', 'informal'], ['important', 'important'], ['roles', 'role'], ['incumbent', 'incumbent']].filter(([, k]) => ix.byPickKey.has(k) && ix.byPickKey.get(k).kind !== 'fixed')),
    pos: Object.fromEntries(ix.roles.map((r) => [r.key, r.pos || (ix.lang.looksAdjective(r.key) ? 'adjective' : 'noun')])),
    written: job.written || [],
  };

  const chat = `<div class="sc-dock"><button class="sc-learn" type="button" title="${S.updateHint}">${S.update}</button><button id="sc-chat-toggle" type="button" aria-expanded="false">${S.ask}</button></div>
<dialog class="sc-add" aria-label="${S.addRole}">
  <form><label>${S.addPrompt}<textarea rows="5"></textarea></label>
  <div class="sc-add-actions"><button class="clear sc-add-cancel" type="button">${S.cancel}</button><button class="clear sc-add-submit" type="submit">${S.addSubmit}</button></div></form>
</dialog>
<div class="sc-chat" role="dialog" aria-label="${S.chat}">
  <header><b>${S.chat}</b><button class="clear sc-new" type="button">new</button><button class="clear sc-close" type="button" aria-label="close">×</button></header>
  <div class="sc-log" aria-live="polite"></div>
  <form><textarea placeholder="what about…?" aria-label="message"></textarea><button class="clear" type="submit">${S.send}</button></form>
</div>`;

  return `<!doctype html>
<html lang="${ix.lang.code}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="light dark">
<meta name="generator" content="semanticore ${build}">
<title>${esc(job.title)}</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22%3E%3Ctext y=%22.9em%22 font-size=%2290%22%3E🦁%3C/text%3E%3C/svg%3E">
<link rel="stylesheet" href="${FONTS}">
<style>
${CSS}</style>
</head>
<body>

<div class="page">
<nav class="toc" aria-label="Sections">
  <div class="hist"><button class="clear" id="undo" type="button" title="⌘Z" disabled>${S.undo}</button><button class="clear" id="redo" type="button" title="⇧⌘Z" disabled>${S.redo}</button></div>
  <ol>
${nav.join('\n')}
  </ol>
  <button class="clear sc-add-open" type="button">${S.addRole}</button>
  <div class="sc-usage" hidden>
    <div class="sc-usage-head">${S.usage}</div>
    <table>
${[['runs', S.usageRuns], ['input', S.usageInput], ['cacheWrite', S.usageCacheWrite], ['cacheRead', S.usageCacheRead], ['output', S.usageOutput], ['total', S.usageTotal]].map(([k, l]) => `      <tr${k === 'total' ? ' class="sc-usage-total"' : ''}><th>${l}</th><td data-u="${k}">0</td></tr>`).join('\n')}
    </table>
  </div>
</nav>

<main>
${DEFS}
${out.join('\n')}
</main>
</div>
${chat}

<script type="application/json" id="sc-config">${JSON.stringify(config).replace(/</g, '\\u003c')}</script>
<script>
${makeLang.toString()}
${JS}</script>
</body>
</html>
`;

  function signature(v) {
    const sig = esc(v.signature);
    const i = sig.indexOf(v.key + '(');
    const at = i >= 0 && (i === 0 || /[.\s]/.test(sig[i - 1])) ? i : sig.lastIndexOf(v.key);
    if (at < 0) return sig;
    return sig.slice(0, at) + vbSpan(v) + sig.slice(at + v.key.length);
  }
}

// Without a list in the job, the roles its own prose mentions most: the top quarter by count.
export function suggestImportant(job, ix) {
  const prose = [
    ...(job.relations || []).map((r) => `${r.formula} ${r.gloss}`),
    ...(job.algebra || []).map((a) => a.body),
    ...Object.values(job.prose || {}).filter(Boolean).map((p) => p.body),
    ...[...job.roles, ...(job.verbs || [])].flatMap((r) => [r.gloss?.lead || '', ...(r.gloss?.items || [])]),
  ].join(' ').replace(/<[^>]+>/g, ' ').replace(/\\[A-Za-z'-]+/g, ' ').toLowerCase();
  const tokens = prose.match(/[a-z][a-z-]*/g) || [];
  const tally = new Map();
  for (const t of tokens) tally.set(t, (tally.get(t) || 0) + 1);
  const nounKeys = new Set(ix.nouns.map((r) => r.key));
  const counts = [
    ...ix.nouns.map((r) => [r.key, ix.lang.nounForms(r.key).reduce((n, f) => n + (tally.get(f) || 0), 0)]),
    ...ix.verbs.filter((v) => !nounKeys.has(v.key)).map((v) => [`v-${v.key}`, [...new Set(ix.lang.forms(v.key))].reduce((n, f) => n + (tally.get(f) || 0), 0)]),
  ].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  return counts.slice(0, Math.max(1, Math.round(counts.length / 4))).map(([k]) => k);
}

function place(body, token, block) {
  if (!body) return block;
  return body.includes(token) ? body.replace(token, block) : `${body}\n${block}`;
}
