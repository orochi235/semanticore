// The page runtime. Lifted from the blits sheet; the job-specific tables come from the JSON block
// the generator embeds, and English lives in LANG (see lang/en.js), which is inlined before this.
(function () {
  var CFG = JSON.parse(document.getElementById('sc-config').textContent);
  var L = makeLang(CFG.irregular);
  var S = L.strings;
  var KEY = CFG.storageKey;
  var VERBS = CFG.verbs;
  var NOUNS = CFG.nouns;
  var WALK_VERBS = Object.keys(VERBS).filter(function (k) { return NOUNS.indexOf(VERBS[k]) < 0; });
  var VERB_FORMS = {};
  WALK_VERBS.forEach(function (key) { VERB_FORMS[key] = L.forms(VERBS[key]); });
  var DEFAULTS = CFG.defaults;
  var DEFAULT_WRITTEN = {};
  CFG.written.forEach(function (k) { DEFAULT_WRITTEN[k] = DEFAULTS[k]; });

  var picks = Object.assign({}, DEFAULTS);
  // Which picks the reader made, as opposed to the page's recommendation.
  var chosen = {};
  // Words that came from a write-in box. A stored pick that is neither a button nor one of these
  // is a button that has since been removed from the list, and is dropped on load.
  var written = Object.assign({}, DEFAULT_WRITTEN);
  // Roles the reader has settled: the pick is locked in until released.
  var locked = {};
  // Roles the reader names without wanting a formal definition: shown italic, never boxed.
  var informal = {};
  // Candidates the reader crossed off, per role. Kept after the word leaves the list, so chat can
  // learn from every rejection and never suggest one again.
  var struck = {};
  // Candidates the reader starred, per role. The job's own stars are drawn hollow; these are filled.
  var starred = {};
  // Words the reader added to a role's bank by pressing Enter in its write-in, per role, in order.
  var added = {};
  // Roles filed under the sidebar's informal section at the last update. Ticking informal alone
  // does not move a role; update does.
  var filed = readJSON(KEY + '-filed', []);
  // Roles that carry the design. The job (or the generator's count of mentions) suggests them; the
  // reader's ticks replace the suggestion once stored.
  var important = {};
  CFG.important.forEach(function (k) { important[k] = true; });
  // Part of speech per noun role: 'noun' or 'adjective'. An adjective never takes a plural.
  var pos = Object.assign({}, CFG.pos);
  // The reader's notes on a role, beside its word bank.
  var notes = {};
  function readJSON(k, fallback) {
    try { var v = localStorage.getItem(k); return v === null ? fallback : (JSON.parse(v) || fallback); } catch (e) { return fallback; }
  }
  function writeJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function readLocal() {
    var stored = readJSON(KEY, null);
    if (stored) { picks = stored; chosen = readJSON(KEY + '-chosen', {}); written = readJSON(KEY + '-written', {}); locked = readJSON(KEY + '-locked', {}); }
    informal = readJSON(KEY + '-informal', {});
    struck = readJSON(KEY + '-struck', {});
    starred = readJSON(KEY + '-starred', {});
    added = readJSON(KEY + '-added', {});
    important = readJSON(KEY + '-important', important);
    pos = Object.assign({}, CFG.pos, readJSON(KEY + '-pos', {}));
    notes = readJSON(KEY + '-notes', {});
  }
  readLocal();
  var served = /^https?:$/.test(location.protocol) && CFG.served;
  var synced = false;
  function state() { return { picks: picks, chosen: chosen, written: written, locked: locked, informal: informal, struck: struck, important: important, pos: pos, notes: notes, starred: starred, added: added }; }
  var FIELDS = Object.keys(state());
  var TAB = Math.random().toString(36).slice(2);
  // Every field of each term, null where it has none: what the server and undo apply.
  function slices(s, terms) {
    var out = {};
    terms.forEach(function (t) {
      out[t] = {};
      FIELDS.forEach(function (f) { var v = (s[f] || {})[t]; out[t][f] = v === undefined ? null : JSON.parse(JSON.stringify(v)); });
    });
    return out;
  }
  function applySlices(sl) {
    var s = state();
    Object.keys(sl).forEach(function (t) {
      FIELDS.forEach(function (f) { if (sl[t][f] === null) delete s[f][t]; else s[f][t] = sl[t][f]; });
    });
  }
  function writeLocal() {
    writeJSON(KEY, picks);
    writeJSON(KEY + '-chosen', chosen);
    writeJSON(KEY + '-written', written);
    writeJSON(KEY + '-locked', locked);
    writeJSON(KEY + '-informal', informal);
    writeJSON(KEY + '-struck', struck);
    writeJSON(KEY + '-important', important);
    writeJSON(KEY + '-pos', pos);
    writeJSON(KEY + '-notes', notes);
    writeJSON(KEY + '-starred', starred);
    writeJSON(KEY + '-added', added);
  }
  // Until the page has read what the server holds, posting would overwrite the reader's saved
  // picks with this browser's recommended set: the file is the only copy a new browser has.
  function save(terms) {
    writeLocal();
    if (!served || !terms || !terms.length) return;
    Object.assign(pending, slices(state(), terms));
    writeJSON(PENDING_KEY, pending);
    if (synced) flush();
  }
  // Changes the server has not confirmed. They outlive a reload, which adopts the file, and go
  // again until a save lands: a rejected one is never just dropped.
  var PENDING_KEY = KEY + '-pending';
  var pending = readJSON(PENDING_KEY, {});
  var unsaved = null;
  function flush() {
    var batch = JSON.parse(JSON.stringify(pending));
    var terms = Object.keys(batch);
    if (!terms.length) return;
    function failed(why) {
      if (unsaved) return;
      unsaved = chatNotice(S.unsaved.replace('{error}', why), 'error');
    }
    try {
      fetch('api/state', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ patch: batch, from: TAB, code: CFG.code }) }).then(function (r) {
        if (r.status === 409) return stale();
        if (!r.ok) return r.text().then(function (t) { failed(r.status + ' ' + t); });
        terms.forEach(function (t) { if (JSON.stringify(pending[t]) === JSON.stringify(batch[t])) delete pending[t]; });
        writeJSON(PENDING_KEY, pending);
        if (unsaved) { unsaved.remove(); unsaved = null; }
      }, function (e) { failed(String(e && e.message || e)); });
    } catch (e) { failed(String(e && e.message || e)); }
  }
  // A tab built from other code than the server's reloads; what it had not saved goes with it.
  function stale() { location.reload(); }
  function dropStale() {
    Object.keys(picks).forEach(function (term) {
      // A pick that is not the recommendation can only have come from the reader.
      if (picks[term] !== DEFAULTS[term]) chosen[term] = true;
      var sec = document.querySelector('.term[data-term="' + term + '"]');
      if (!sec) { delete picks[term]; delete chosen[term]; delete written[term]; delete locked[term]; return; }
      var onButton = [].some.call(sec.querySelectorAll('.w'), function (b) { return b.textContent.trim() === picks[term]; }) || (added[term] || []).indexOf(picks[term]) >= 0;
      if (!onButton && written[term] !== picks[term]) { delete picks[term]; delete chosen[term]; delete written[term]; }
    });
    Object.keys(locked).forEach(function (term) { if (!picks[term]) delete locked[term]; });
    Object.keys(informal).forEach(function (term) { if (!document.querySelector('.term[data-term="' + term + '"]')) delete informal[term]; });
  }

  // Wrap every role word in the page text once, remembering its inflection, so a pick can be
  // written back in the same case and number.
  var SKIP = '[data-ui], svg title, svg desc, .words, .field, .legend button, .sc-pos, .sc-flag, .sc-lock, .sc-usage, .sc-dock, .now, .mine, .fixedcell, .vocab td:not(.role), code, button, .keep, .r, .vb, script, style, .sc-chat, .snaps, .hist, .sc-diagram';
  var NOUN_FORMS = {};
  var alts = [];
  NOUNS.forEach(function (r) { NOUN_FORMS[r] = L.nounForms(r); alts = alts.concat(NOUN_FORMS[r]); });
  WALK_VERBS.forEach(function (key) { alts = alts.concat(VERB_FORMS[key]); });
  alts.sort(function (a, b) { return b.length - a.length; });
  var WORD = alts.length ? new RegExp('\\b(' + alts.map(function (a) { return a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|') + ')\\b', 'gi') : null;
  function nounOf(lower) {
    for (var i = 0; i < NOUNS.length; i++) {
      var idx = NOUN_FORMS[NOUNS[i]].indexOf(lower);
      if (idx >= 0) return { key: NOUNS[i], plural: idx > 0 };
    }
    return null;
  }
  function verbOf(lower) {
    for (var i = 0; i < WALK_VERBS.length; i++) {
      var f = L.formOf(VERBS[WALK_VERBS[i]], lower);
      if (f >= 0) return { key: WALK_VERBS[i], form: f };
    }
    return null;
  }
  function wrapText(root) {
    if (!WORD) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        if (!n.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        return n.parentElement && n.parentElement.closest(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
      }
    });
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(function (node) {
      var text = node.nodeValue;
      WORD.lastIndex = 0;
      if (!WORD.test(text)) { WORD.lastIndex = 0; return; }
      WORD.lastIndex = 0;
      var frag = document.createDocumentFragment();
      var last = 0, m;
      while ((m = WORD.exec(text))) {
        var found = m[0], lower = found.toLowerCase();
        var noun = nounOf(lower);
        var verb = noun ? null : verbOf(lower);
        if (!noun && !verb) continue;
        frag.appendChild(document.createTextNode(text.slice(last, m.index)));
        // Inside an SVG only SVG elements render, so a label gets a tspan and no link.
        var inSvg = !!node.parentElement.closest('svg');
        var inLink = inSvg || !!node.parentElement.closest('a');
        var span = inSvg ? document.createElementNS('http://www.w3.org/2000/svg', 'tspan') : document.createElement(inLink ? 'span' : 'a');
        if (noun) {
          span.setAttribute('class', 'r');
          span.setAttribute('data-r', noun.key);
          span.setAttribute('data-plural', noun.plural ? '1' : '');
          if (!inLink) span.href = '#t-' + noun.key;
        } else {
          span.setAttribute('class', 'vb');
          span.setAttribute('data-v', verb.key);
          span.setAttribute('data-form', String(verb.form));
          if (!inLink) span.href = '#t-' + verb.key;
        }
        span.setAttribute('data-cap', found[0] !== found[0].toLowerCase() ? '1' : '');
        span.textContent = found;
        frag.appendChild(span);
        last = m.index + found.length;
      }
      frag.appendChild(document.createTextNode(text.slice(last)));
      node.parentNode.replaceChild(frag, node);
    });
  }

  function inflect(word, el) {
    if (el.getAttribute('data-plural') && pos[el.getAttribute('data-r')] !== 'adjective') word = L.plural(word);
    if (el.getAttribute('data-cap')) word = L.capitalize(word);
    return word;
  }

  function fixArticles() {
    document.querySelectorAll('.r, .vb').forEach(function (el) {
      var prev = el.previousSibling;
      if (!prev || prev.nodeType !== 3) return;
      var m = L.ARTICLE_BEFORE.exec(prev.nodeValue);
      if (!m) return;
      var want = L.article(el.textContent);
      if (m[2][0] === 'A') want = L.capitalize(want);
      if (m[2] === want) return;
      prev.nodeValue = prev.nodeValue.slice(0, m.index + m[1].length) + want + m[3];
    });
  }

  function render() {
    document.querySelectorAll('.term').forEach(function (sec) {
      var term = sec.getAttribute('data-term');
      renderAdded(sec, term);
      renderSynonyms(sec, term);
      var pick = picks[term];
      var onButton = false;
      sec.querySelectorAll('.w').forEach(function (b) {
        b.classList.toggle('struck', isStruck(term, b.textContent.trim()));
        b.classList.toggle('mystar', !!(starred[term] && starred[term][b.textContent.trim()]));
        var on = pick === b.textContent.trim();
        onButton = onButton || on;
        b.classList.toggle('picked', on);
        b.classList.toggle('default', on && !chosen[term]);
        b.classList.toggle('chosen', on && !!chosen[term]);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      var was = sec.querySelector('.term-head .now');
      if (was) was.hidden = currentWord(term) === was.getAttribute('data-was');
      sec.classList.toggle('locked', !!locked[term]);
      sec.classList.toggle('informal', !!informal[term]);
      var box = sec.querySelector('.sc-informal input');
      if (box) box.checked = !!informal[term];
      sec.classList.toggle('important', !!important[term]);
      var imp = sec.querySelector('.sc-important input');
      if (imp) imp.checked = !!important[term];
      var posButton = sec.querySelector('.sc-pos');
      if (posButton) {
        var adj = pos[term] === 'adjective';
        posButton.textContent = adj ? S.adjective : S.noun;
        posButton.setAttribute('aria-pressed', adj ? 'true' : 'false');
      }
      var lock = sec.querySelector('.sc-lock');
      if (lock) {
        lock.textContent = locked[term] ? uiWord('settled') : uiWord('settle');
        lock.setAttribute('aria-pressed', locked[term] ? 'true' : 'false');
        lock.disabled = !pick;
      }
      var noteBox = sec.querySelector('.sc-notes');
      if (noteBox && document.activeElement !== noteBox) noteBox.value = notes[term] || '';
      var wi = sec.querySelector('.wi');
      if (wi) {
        wi.disabled = !!locked[term];
        var w = pick && !onButton ? pick : '';
        if (document.activeElement !== wi) wi.value = w;
        wi.classList.toggle('picked', !!w);
      }
    });
    document.querySelectorAll('.vocab tr[data-role]').forEach(function (tr) {
      var role = tr.getAttribute('data-role'), pick = picks[role];
      tr.querySelectorAll('td:not(.role):not(.mine)').forEach(function (td) {
        td.classList.toggle('struck', isStruck(role, td.textContent.trim()));
        var hit = !!pick && td.textContent.trim() === pick;
        td.classList.toggle('picked', hit);
        td.classList.toggle('default', hit && !chosen[role]);
        td.classList.toggle('chosen', hit && !!chosen[role]);
        td.classList.toggle('locked', hit && !!locked[role]);
      });
    });
    document.querySelectorAll('.mine').forEach(function (td) {
      var syn = synonymsOf(td.getAttribute('data-for'));
      td.textContent = (picks[td.getAttribute('data-for')] || '') + (syn.length ? ' (' + syn.join(', ') + ')' : '');
      td.classList.toggle('locked', !!locked[td.getAttribute('data-for')]);
      td.classList.toggle('informal', !!informal[td.getAttribute('data-for')]);
      td.parentElement.classList.toggle('important', !!important[td.getAttribute('data-for')]);
    });
    document.querySelectorAll('.vb').forEach(function (el) {
      var key = el.getAttribute('data-v');
      var base = VERBS[key];
      if (!base) return;
      var word = picks[key] || base;
      var out = L.conjugate(word, parseInt(el.getAttribute('data-form') || '0', 10));
      if (el.getAttribute('data-cap')) out = L.capitalize(out);
      el.textContent = out;
      el.classList.toggle('sub', !!picks[key]);
      el.classList.toggle('default', !!picks[key] && !chosen[key]);
      el.classList.toggle('kept', picks[key] === base);
      el.classList.toggle('locked', !!locked[key]);
      el.classList.toggle('informal', !!informal[key]);
      el.classList.toggle('important', !!important[key]);
    });
    document.querySelectorAll('.r').forEach(function (el) {
      var role = el.getAttribute('data-r');
      var word = picks[role];
      el.textContent = inflect(word || el.getAttribute('data-title') || role, el);
      el.classList.toggle('sub', !!word);
      el.classList.toggle('default', !!word && !chosen[role]);
      el.classList.toggle('kept', word === role);
      el.classList.toggle('locked', !!locked[role]);
      el.classList.toggle('informal', !!informal[role]);
      el.classList.toggle('important', !!important[role]);
    });
    fitWriteIns();
    fitDiagrams();
    document.querySelectorAll('[data-ui]').forEach(function (el) {
      var w = uiWord(el.getAttribute('data-ui'));
      el.textContent = el.closest('h2') ? L.capitalize(w) : w;
    });
    fixArticles();
    renderHistory();
    renderLearn();
    renderConflicts();
    renderNav();
  }

  // Undo and redo. Every change is one entry holding the state before it and the roles it
  // touched, so undoing can take the reader to what changed.
  var past = [], future = [];
  var typing = null;
  function copy(s) { return JSON.parse(JSON.stringify(s)); }
  // Roles of the same kind that currently read as the same word. Nouns and verbs may share one.
  function conflicts() {
    var byWord = {}, out = {};
    document.querySelectorAll('.term').forEach(function (sec) {
      var term = sec.getAttribute('data-term');
      var verb = term.indexOf('v-') === 0;
      var word = (picks[term] || (verb ? VERBS[term] : term)).toLowerCase();
      var slot = (verb ? 'v:' : 'n:') + word;
      (byWord[slot] = byWord[slot] || []).push(term);
    });
    Object.keys(byWord).forEach(function (slot) {
      var terms = byWord[slot];
      if (terms.length < 2) return;
      terms.forEach(function (t) { out[t] = { word: slot.slice(2), with: terms.filter(function (o) { return o !== t; }) }; });
    });
    return out;
  }
  function label(term) { return term.indexOf('v-') === 0 ? term.slice(2) : term; }
  function renderConflicts() {
    var c = conflicts();
    document.querySelectorAll('nav.toc a[href^="#t-"]').forEach(function (a) {
      var term = a.getAttribute('href').slice(3);
      var hit = c[term];
      a.parentElement.classList.toggle('conflict', !!hit);
      if (hit) a.title = S.conflict.replace('{word}', hit.word).replace('{with}', hit.with.map(label).join(', '));
      else a.removeAttribute('title');
    });
    document.querySelectorAll('.term').forEach(function (sec) {
      var note = sec.querySelector('.sc-conflict');
      if (!note) return;
      var hit = c[sec.getAttribute('data-term')];
      note.hidden = !hit;
      note.textContent = hit ? S.conflictNote.replace('{with}', hit.with.map(label).join(', ')) : '';
    });
    return c;
  }
  function uiWord(name) {
    var key = CFG.ui[name];
    if (!key && name === 'settled' && CFG.ui.settle) return L.conjugate(uiWord('settle'), 3);
    if (!key) return S[name];
    var word = picks[key] || (key.indexOf('v-') === 0 ? VERBS[key] : key);
    return name === 'roles' ? L.plural(word) : word;
  }
  // Toggle a word in one of the per-role word sets (struck, starred). Crossing off the current pick unpicks it.
  function toggleIn(which, term, word) {
    var set = which === 'struck' ? struck : starred;
    if (set[term] && set[term][word]) {
      delete set[term][word];
      if (!Object.keys(set[term]).length) delete set[term];
      return;
    }
    (set[term] = set[term] || {})[word] = true;
    if (which === 'struck' && picks[term] === word) { delete picks[term]; delete chosen[term]; delete written[term]; }
  }
  var navOrder = null, homes = null;
  // Filed roles move, in the page and in the sidebar alike, under the informal heading above the
  // notes, sorted by their current word. Everything else sits where the generator put it.
  function renderNav() {
    var ol = document.querySelector('nav.toc ol');
    var head = ol && ol.querySelector('.sc-informal-grp');
    var h2 = document.querySelector('h2.sc-informal-h');
    if (!head || !h2) return;
    if (!navOrder) {
      navOrder = [].slice.call(ol.children).filter(function (li) { return li !== head; });
      homes = {};
      document.querySelectorAll('.term').forEach(function (sec) {
        var mark = document.createComment(sec.id);
        sec.parentNode.insertBefore(mark, sec);
        homes[sec.getAttribute('data-term')] = mark;
      });
    }
    var terms = filed.filter(function (t) { return homes[t]; });
    terms.sort(function (a, b) { var wa = currentWord(a), wb = currentWord(b); return wa < wb ? -1 : wa > wb ? 1 : 0; });
    Object.keys(homes).forEach(function (t) {
      if (terms.indexOf(t) >= 0) return;
      var sec = document.getElementById('t-' + t), mark = homes[t];
      if (mark.nextSibling !== sec) mark.parentNode.insertBefore(sec, mark.nextSibling);
    });
    var after = h2;
    terms.forEach(function (t) {
      var sec = document.getElementById('t-' + t);
      after.parentNode.insertBefore(sec, after.nextSibling);
      after = sec;
    });
    h2.hidden = head.hidden = !terms.length;
    var itemFor = function (t) { var a = ol.querySelector('a[href="#t-' + t + '"]'); return a && a.parentElement; };
    var moved = terms.map(itemFor).filter(Boolean);
    var rest = navOrder.filter(function (li) { return moved.indexOf(li) < 0; });
    var notesAt = rest.indexOf(ol.querySelector('.grp-notes'));
    if (notesAt < 0) notesAt = rest.length;
    rest.slice(0, notesAt).concat([head], moved, rest.slice(notesAt)).forEach(function (li) { ol.appendChild(li); });
  }
  function fileInformal() {
    filed = Object.keys(informal).filter(function (t) { return document.querySelector('.term[data-term="' + t + '"]'); });
    writeJSON(KEY + '-filed', filed);
    renderNav();
  }
  // Width of a word set in an input's own font, plus the button's padding and border.
  var measure = document.createElement('canvas').getContext('2d');
  // A diagram box is sized for the role's longest candidate; a longer write-in squeezes to fit it.
  function fitDiagrams() {
    document.querySelectorAll('.sc-diagram text[data-fit]').forEach(function (t) {
      t.removeAttribute('textLength');
      t.removeAttribute('lengthAdjust');
      var room = +t.getAttribute('data-fit');
      if (t.getComputedTextLength() > room) { t.setAttribute('textLength', room); t.setAttribute('lengthAdjust', 'spacingAndGlyphs'); }
    });
  }
  function fitWriteIns() {
    document.querySelectorAll('.term .wi').forEach(function (wi) {
      var compact = !!wi.value && document.activeElement !== wi;
      if (compact) {
        var cs = getComputedStyle(wi);
        measure.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
        wi.style.setProperty('--wi-fit', Math.ceil(measure.measureText(wi.value).width + 20) + 'px');
      }
      wi.classList.toggle('compact', compact);
    });
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { fitWriteIns(); fitDiagrams(); });
  function isStruck(term, word) { return !!(struck[term] && struck[term][word]); }
  function renderLearn() {
    var b = document.querySelector('.sc-learn');
    if (!b) return;
    var n = document.querySelectorAll('.term .w.struck').length;
    b.textContent = n ? S.updateCount.replace('{n}', n) : S.update;
  }
  function restore(s) { picks = s.picks || {}; chosen = s.chosen || {}; written = s.written || {}; locked = s.locked || {}; informal = s.informal || {}; struck = s.struck || {}; important = s.important || important; pos = s.pos || pos; notes = s.notes || {}; starred = s.starred || {}; added = s.added || {}; }
  function changedTerms(a, b) {
    var keys = {};
    [a.picks, b.picks, a.chosen, b.chosen, a.locked || {}, b.locked || {}, a.informal || {}, b.informal || {}, a.struck || {}, b.struck || {}, a.important || {}, b.important || {}, a.pos || {}, b.pos || {}, a.notes || {}, b.notes || {}, a.written || {}, b.written || {}, a.starred || {}, b.starred || {}, a.added || {}, b.added || {}].forEach(function (o) { Object.keys(o).forEach(function (k) { keys[k] = 1; }); });
    return Object.keys(keys).filter(function (k)  { return a.picks[k] !== b.picks[k] || JSON.stringify((a.starred || {})[k] || {}) !== JSON.stringify((b.starred || {})[k] || {}) || JSON.stringify((a.added || {})[k] || []) !== JSON.stringify((b.added || {})[k] || []) || (a.written || {})[k] !== (b.written || {})[k] || JSON.stringify((a.struck || {})[k] || {}) !== JSON.stringify((b.struck || {})[k] || {}) || !!a.chosen[k] !== !!b.chosen[k] || !!(a.locked || {})[k] !== !!(b.locked || {})[k] || !!(a.informal || {})[k] !== !!(b.informal || {})[k] || !!(a.important || {})[k] !== !!(b.important || {})[k] || (a.pos || {})[k] !== (b.pos || {})[k] || ((a.notes || {})[k] || '') !== ((b.notes || {})[k] || ''); });
  }
  function change(mutate, coalesceKey) {
    var before = copy(state());
    mutate();
    var terms = changedTerms(before, state());
    if (!terms.length) return;
    if (!(coalesceKey && typing === coalesceKey && past.length && past[past.length - 1].coalesce === coalesceKey)) {
      past.push({ state: before, terms: terms, coalesce: coalesceKey || null });
    }
    future = [];
    save(terms);
    render();
  }
  function travel(from, to) {
    if (!from.length) return;
    var entry = from.pop();
    // Only the entry's own terms: anything else differing came from another tab since.
    to.push({ state: copy(state()), terms: entry.terms, coalesce: null });
    applySlices(slices(entry.state, entry.terms));
    typing = null;
    save(entry.terms);
    render();
    reveal(entry.terms);
  }
  function undo() { travel(past, future); }
  function redo() { travel(future, past); }
  function flash(el) {
    if (!el) return;
    el.classList.remove('sc-flash');
    void el.offsetWidth;
    el.classList.add('sc-flash');
  }
  function reveal(terms) {
    var target = terms.length === 1 ? document.getElementById('t-' + terms[0]) : document.getElementById('pick');
    if (target) target.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: terms.length === 1 ? 'center' : 'start' });
    terms.forEach(function (t) {
      var sec = document.getElementById('t-' + t);
      if (terms.length === 1) flash(sec);
      document.querySelectorAll('#mine td.mine[data-for="' + t + '"]').forEach(function (td) { flash(td.parentElement); });
    });
  }
  // The reader's own words sit in a row of their own above the write-in, as buttons like the rest.
  function renderAdded(sec, term) {
    var wi = sec.querySelector('.wi');
    if (!wi) return;
    var words = added[term] || [];
    var row = sec.querySelector('.words.sc-added');
    if (!words.length) {
      if (row) { row.previousElementSibling.remove(); row.remove(); }
      return;
    }
    if (!row) {
      var field = document.createElement('div');
      field.className = 'field';
      field.textContent = S.added;
      row = document.createElement('div');
      row.className = 'words sc-added';
      var at = wi.closest('.words').previousElementSibling;
      at.parentNode.insertBefore(field, at);
      at.parentNode.insertBefore(row, at);
    }
    if (row.getAttribute('data-words') === words.join('\n')) return;
    row.setAttribute('data-words', words.join('\n'));
    row.textContent = '';
    words.forEach(function (w) {
      var b = document.createElement('button');
      b.className = 'w';
      b.textContent = w;
      row.appendChild(b);
    });
  }

  // An informal role that is settled has its word; the others the reader starred read
  // as its synonyms, under the heading and in the reader's set.
  function synonymsOf(term) {
    if (!informal[term] || !locked[term]) return [];
    return Object.keys(starred[term] || {}).filter(function (w) { return starred[term][w] && w !== picks[term]; });
  }
  function renderSynonyms(sec, term) {
    var list = synonymsOf(term);
    var line = sec.querySelector('.sc-synonyms');
    if (!list.length) { if (line) line.remove(); return; }
    if (!line) {
      line = document.createElement('p');
      line.className = 'sc-synonyms';
      sec.querySelector('.term-head').insertAdjacentElement('afterend', line);
    }
    line.textContent = S.synonyms + ' ' + list.join(', ');
  }

  function renderHistory() {
    var u = document.getElementById('undo'), r = document.getElementById('redo');
    if (u) u.disabled = !past.length;
    if (r) r.disabled = !future.length;
  }

  document.querySelectorAll('.term').forEach(function (sec) {
    var term = sec.getAttribute('data-term');
    sec.addEventListener('click', function (e) {
      if (e.target.closest('.sc-ask')) return;
      if (e.target.closest('.sc-informal')) {
        if (e.target.matches('input')) change(function () {
          if (e.target.checked) { informal[term] = true; important = Object.assign({}, important); delete important[term]; }
          else delete informal[term];
        });
        return;
      }
      if (e.target.closest('.sc-pos')) {
        change(function () { pos = Object.assign({}, pos); pos[term] = pos[term] === 'adjective' ? 'noun' : 'adjective'; });
        return;
      }
      if (e.target.closest('.sc-important')) {
        if (e.target.matches('input')) change(function () {
          important = Object.assign({}, important);
          if (e.target.checked) { important[term] = true; delete informal[term]; }
          else delete important[term];
        });
        return;
      }
      if (e.target.closest('.sc-lock')) {
        change(function () {
          if (locked[term]) { delete locked[term]; }
          else if (picks[term]) { locked[term] = true; chosen[term] = true; }
        });
        return;
      }
      if (locked[term]) return;
      // A dashed section title is a recommendation not yet confirmed; clicking it confirms it.
      if (e.target.closest('.term-head h3')) {
        e.preventDefault();
        if (picks[term] && !chosen[term]) change(function () { chosen[term] = true; });
        return;
      }
      var b = e.target.closest('.w');
      if (!b) return;
      var word = b.textContent.trim();
      if (isStruck(term, word)) return;
      change(function () {
        if (picks[term] === word && chosen[term]) { delete picks[term]; delete chosen[term]; }
        else { picks[term] = word; chosen[term] = true; }
        delete written[term];
      });
    });
    var noteBox = sec.querySelector('.sc-notes');
    if (noteBox) {
      noteBox.addEventListener('focus', function () { typing = null; });
      noteBox.addEventListener('input', function () {
        var v = noteBox.value;
        change(function () { notes = Object.assign({}, notes); if (v.trim()) notes[term] = v; else delete notes[term]; }, 'note-' + term);
        typing = 'note-' + term;
      });
      noteBox.addEventListener('blur', function () { typing = null; });
    }
    var wi = sec.querySelector('.wi');
    if (wi) {
      wi.addEventListener('focus', function () { typing = null; hovered = null; fitWriteIns(); });
      wi.addEventListener('input', function () {
        var v = wi.value.trim().toLowerCase();
        hovered = null;
        change(function () {
          if (v) { picks[term] = v; chosen[term] = true; written[term] = v; } else { delete picks[term]; delete chosen[term]; delete written[term]; }
        }, 'wi-' + term);
        typing = 'wi-' + term;
      });
      // A written word that turns out to be on the list becomes that button's pick when the box is left.
      wi.addEventListener('blur', function () {
        var v = wi.value.trim().toLowerCase();
        var match = v && [].filter.call(sec.querySelectorAll('.w'), function (b) { return b.textContent.trim() === v && !b.classList.contains('struck'); })[0];
        if (match) {
          change(function () { picks[term] = v; chosen[term] = true; delete written[term]; }, 'wi-' + term);
          wi.value = '';
          render();
          flash(match);
        }
        typing = null;
        fitWriteIns();
      });
      wi.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' || locked[term]) return;
        var v = wi.value.trim().toLowerCase();
        var there = v && [].some.call(sec.querySelectorAll('.w'), function (b) { return b.textContent.trim() === v; });
        if (v && !there) {
          change(function () {
            added = Object.assign({}, added);
            added[term] = (added[term] || []).concat(v);
            picks[term] = v; chosen[term] = true; delete written[term];
          }, 'wi-' + term);
          wi.value = '';
        }
        wi.blur();
      });
    }
  });

  function on(id, ev, fn) { var el = document.getElementById(id); if (el) el.addEventListener(ev, fn); }
  // Reset and clear leave settled roles as they are.
  function keepLocked(next) {
    Object.keys(locked).forEach(function (t) {
      next.picks[t] = picks[t]; next.chosen[t] = true;
      if (written[t]) next.written[t] = written[t]; else delete next.written[t];
    });
    picks = next.picks; chosen = next.chosen; written = next.written;
  }
  on('reset', 'click', function () { change(function () { keepLocked({ picks: Object.assign({}, DEFAULTS), chosen: {}, written: Object.assign({}, DEFAULT_WRITTEN) }); }); });
  on('clear', 'click', function () { change(function () { keepLocked({ picks: {}, chosen: {}, written: {} }); }); });
  on('undo', 'click', undo);
  on('redo', 'click', redo);
  document.addEventListener('keydown', function (e) {
    if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
    if (e.target.closest && e.target.closest('input, textarea, [contenteditable]')) return;
    var k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
    else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); redo(); }
  });

  // x crosses off the word under the pointer; f stars it. In a write-in box they do only once the
  // pointer has entered a word since the box was focused or typed in.
  var hovered = null;
  document.addEventListener('mouseover', function (e) { hovered = e.target.closest ? e.target.closest('.term .rows .w') : null; });
  document.addEventListener('keydown', function (e) {
    if ((e.key !== 'x' && e.key !== 'f') || e.metaKey || e.ctrlKey || e.altKey || search !== null || !hovered) return;
    if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]') && !e.target.matches('.wi')) return;
    var term = hovered.closest('.term').getAttribute('data-term');
    if (locked[term]) return;
    e.preventDefault();
    var word = hovered.textContent.trim();
    var which = e.key === 'x' ? 'struck' : 'starred';
    change(function () { toggleIn(which, term, word); });
  });

  // Type-to-find: "/" outside a text field, then the start of a role's current word (its pick, or
  // its incumbent), scrolls to that role. Escape, Enter or a two-second pause ends it.
  var search = null, searchTimer = null;
  function currentWord(term) {
    return (picks[term] || (term.indexOf('v-') === 0 ? VERBS[term] : term)).toLowerCase();
  }
  function findTerm(q) {
    var terms = [].map.call(document.querySelectorAll('.term'), function (sec) { return sec.getAttribute('data-term'); });
    var tests = [
      function (t) { return currentWord(t) === q; },
      function (t) { return currentWord(t).indexOf(q) === 0; },
      function (t) { return label(t).indexOf(q) === 0; },
      function (t) { return currentWord(t).indexOf(q) >= 0 || label(t).indexOf(q) >= 0; }
    ];
    for (var i = 0; i < tests.length; i++) {
      var hit = terms.filter(tests[i])[0];
      if (hit) return hit;
    }
    return null;
  }
  function endSearch() { search = null; clearTimeout(searchTimer); }
  document.addEventListener('keydown', function (e) {
    var inField = e.target.closest && e.target.closest('input, textarea, select, [contenteditable]');
    if (search === null) {
      if (e.key === '/' && !inField && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); search = ''; searchTimer = setTimeout(endSearch, 2000); }
      return;
    }
    if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); endSearch(); return; }
    if (e.key === 'Backspace') search = search.slice(0, -1);
    else if (e.key.length === 1 && /[\w -]/.test(e.key) && !e.metaKey && !e.ctrlKey) search += e.key.toLowerCase();
    else { endSearch(); return; }
    e.preventDefault();
    clearTimeout(searchTimer);
    searchTimer = setTimeout(endSearch, 2000);
    var hit = search && findTerm(search);
    if (hit) reveal([hit]);
  });

  // Snapshots: named copies of the whole set, kept in this browser.
  var SNAP_KEY = KEY + '-snapshots';
  function snapshots() { return readJSON(SNAP_KEY, []); }
  function fmtTime(iso) {
    var d = new Date(iso);
    return isNaN(d) ? '' : d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  }
  function renderSnapshots() {
    var list = document.getElementById('snap-list');
    if (!list) return;
    list.textContent = '';
    var snaps = snapshots();
    if (!snaps.length) {
      var li = document.createElement('li');
      li.className = 'snap-empty';
      li.textContent = S.noSnapshots;
      list.appendChild(li);
      return;
    }
    snaps.forEach(function (s, i) {
      var li = document.createElement('li');
      var name = document.createElement('span');
      name.className = 'snap-name';
      name.textContent = s.name;
      var meta = document.createElement('span');
      meta.className = 'snap-meta';
      meta.textContent = Object.keys(s.picks).length + ' · ' + fmtTime(s.at);
      var r = document.createElement('button');
      r.className = 'clear'; r.type = 'button'; r.textContent = S.restore;
      r.addEventListener('click', function () {
        var terms;
        var before = copy(state());
        change(function () { restore(copy({ picks: s.picks, chosen: s.chosen, written: s.written, locked: s.locked || {}, informal: s.informal || {}, struck: s.struck || {}, important: s.important, pos: s.pos, notes: s.notes || {}, starred: s.starred || {}, added: s.added || {} })); });
        terms = changedTerms(before, state());
        if (terms.length) reveal(terms);
      });
      var d = document.createElement('button');
      d.className = 'clear'; d.type = 'button'; d.textContent = S.remove;
      d.addEventListener('click', function () {
        var all = snapshots();
        all.splice(i, 1);
        writeJSON(SNAP_KEY, all);
        renderSnapshots();
      });
      li.appendChild(name); li.appendChild(meta); li.appendChild(r); li.appendChild(d);
      list.appendChild(li);
    });
  }
  on('snap-save', 'click', function () {
    var input = document.getElementById('snap-name');
    var name = (input && input.value.trim()) || fmtTime(new Date().toISOString());
    var all = snapshots();
    all.unshift({ name: name, at: new Date().toISOString(), picks: copy(picks), chosen: copy(chosen), written: copy(written), locked: copy(locked), informal: copy(informal), struck: copy(struck), important: copy(important), pos: copy(pos), notes: copy(notes), starred: copy(starred), added: copy(added) });
    writeJSON(SNAP_KEY, all);
    if (input) input.value = '';
    renderSnapshots();
  });
  on('snap-name', 'keydown', function (e) { if (e.key === 'Enter') document.getElementById('snap-save').click(); });

  // Pointing at or focusing a link to a term shows its current word and the first paragraph of its
  // definition. The paragraph is cloned on each show, so it already reads in the current picks.
  function initTips() {
    if (!window.matchMedia('(hover: hover)').matches) return;
    var tip = document.createElement('div');
    tip.className = 'sc-tip';
    tip.setAttribute('role', 'tooltip');
    tip.id = 'sc-tip';
    tip.hidden = true;
    document.body.appendChild(tip);
    var timer = null, current = null;
    var linkOf = function (t) {
      var a = t && t.closest && t.closest('a[href^="#t-"]');
      if (!a || a.closest('nav.toc') || a.closest('.sc-tip')) return null;
      var term = document.getElementById(a.getAttribute('href').slice(1));
      return term && !a.closest('#' + term.id) && term.querySelector('.gloss p') ? a : null;
    };
    function show(a) {
      var term = document.getElementById(a.getAttribute('href').slice(1));
      var b = document.createElement('b');
      b.textContent = term.querySelector('h3').textContent;
      var p = term.querySelector('.gloss p').cloneNode(true);
      p.querySelectorAll('a').forEach(function (l) { var s = document.createElement('span'); s.className = l.className; while (l.firstChild) s.appendChild(l.firstChild); l.replaceWith(s); });
      tip.replaceChildren(b, p);
      tip.hidden = false;
      a.setAttribute('aria-describedby', tip.id);
      place(a);
    }
    function place(a) {
      var r = a.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, gap = 6;
      var top = r.bottom + gap + h > window.innerHeight ? r.top - gap - h : r.bottom + gap;
      var left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8));
      tip.style.setProperty('--tip-top', Math.max(8, top) + 'px');
      tip.style.setProperty('--tip-left', left + 'px');
    }
    function hide() {
      clearTimeout(timer);
      if (current) current.removeAttribute('aria-describedby');
      current = null;
      tip.hidden = true;
    }
    function enter(e) {
      var a = linkOf(e.target);
      if (!a || a === current) return;
      hide();
      current = a;
      timer = setTimeout(function () { show(a); }, e.type === 'focusin' ? 0 : 300);
    }
    function leave(e) {
      if (current && !current.contains(e.relatedTarget)) hide();
    }
    document.addEventListener('mouseover', enter);
    document.addEventListener('mouseout', leave);
    document.addEventListener('focusin', enter);
    document.addEventListener('focusout', leave);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') hide(); });
    window.addEventListener('scroll', function () { if (!tip.hidden && current) place(current); }, { passive: true });
  }

  // Hand-marked role and verb spans become links to their definition block, like the walker's.
  document.querySelectorAll('span.r[data-r], span.vb[data-v]').forEach(function (el) {
    if (el.closest('.term-head') || el.closest('a')) return;
    var a = document.createElement('a');
    a.className = el.className;
    ['data-r', 'data-v', 'data-form', 'data-plural', 'data-cap'].forEach(function (n) { if (el.hasAttribute(n)) a.setAttribute(n, el.getAttribute(n)); });
    a.href = '#t-' + (el.getAttribute('data-r') || el.getAttribute('data-v'));
    while (el.firstChild) a.appendChild(el.firstChild);
    el.parentNode.replaceChild(a, el);
  });
  wrapText(document.querySelector('.page'));
  initTips();
  dropStale();
  // Informal and important exclude each other; a stored informal outranks a suggested important.
  Object.keys(informal).forEach(function (t) { delete important[t]; });
  save();
  render();
  renderSnapshots();

  // The nav marks the section the reader is in: the last one whose top has passed the fold line.
  var navLinks = [].slice.call(document.querySelectorAll('nav.toc a[href^="#"]'));
  var targets = navLinks.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); });
  var ticking = false;
  function markCurrent() {
    ticking = false;
    var line = 96, best = -1, bestTop = -Infinity;
    for (var i = 0; i < targets.length; i++) {
      var top = targets[i] ? targets[i].getBoundingClientRect().top : Infinity;
      if (top <= line && top > bestTop) { best = i; bestTop = top; }
    }
    navLinks.forEach(function (a, i) { a.classList.toggle('current', i === best); });
  }
  window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(markCurrent); } }, { passive: true });
  markCurrent();

  var updateButton = document.querySelector('.sc-learn');
  if (updateButton) updateButton.addEventListener('click', fileInformal);

  // Without a server, localStorage is the truth, and another tab on this page writes it too.
  var rereading = false;
  if (!served) window.addEventListener('storage', function (e) {
    if (rereading || !e.key || e.key.indexOf(KEY) !== 0) return;
    rereading = true;
    setTimeout(function () { rereading = false; readLocal(); dropStale(); render(); }, 0);
  });

  // Served by `semanticore serve`: the server holds the picks too, rebuilds on job edits, and
  // relays chat to Claude Code.
  if (!served) return;
  var SCROLL_KEY = KEY + '-scroll';
  try {
    var y = sessionStorage.getItem(SCROLL_KEY);
    if (y !== null) { sessionStorage.removeItem(SCROLL_KEY); window.scrollTo(0, parseInt(y, 10)); }
  } catch (e) {}
  // The picks file is the truth; this browser's copy may be older than it. With no file yet,
  // this browser's picks seed it.
  function adopt(s) {
    restore(s);
    if (Object.keys(pending).length) applySlices(pending);
    pos = Object.assign({}, CFG.pos, pos);
    dropStale();
    writeLocal();
    render();
  }
  var seed = false;
  fetch('api/state').then(function (r) { return r.ok ? r.json() : null; }).then(function (s) {
    if (s && s.picks) adopt(s); else seed = true;
  }).catch(function () {}).then(function () {
    synced = true;
    if (seed) save(changedTerms({ picks: {}, chosen: {} }, state()));
    else flush();
  });
  var es = new EventSource('api/events?code=' + encodeURIComponent(CFG.code));
  es.addEventListener('hello', function () { if (synced) flush(); });
  var FOCUS_KEY = KEY + '-focus';
  try {
    var focusTerm = sessionStorage.getItem(FOCUS_KEY);
    if (focusTerm) { sessionStorage.removeItem(FOCUS_KEY); setTimeout(function () { reveal([focusTerm]); }, 50); }
  } catch (e) {}
  es.addEventListener('rebuilt', function (e) {
    var data = {};
    try { data = JSON.parse(e.data || '{}'); } catch (err) {}
    try {
      sessionStorage.setItem(SCROLL_KEY, String(window.scrollY));
      if (data.focus) sessionStorage.setItem(FOCUS_KEY, data.focus);
    } catch (err) {}
    location.reload();
  });
  es.addEventListener('state', function (e) {
    var data = JSON.parse(e.data || '{}');
    if (data.from !== TAB && data.state) adopt(data.state);
  });
  es.addEventListener('invalid', function (e) { chatNotice(JSON.parse(e.data).errors.join('\n'), 'error'); });

  var panel = document.querySelector('.sc-chat');
  if (!panel) return;
  document.documentElement.classList.add('sc-served');
  var log = panel.querySelector('.sc-log');
  var form = panel.querySelector('form');
  var input = panel.querySelector('textarea');
  var toggle = document.getElementById('sc-chat-toggle');
  var OPEN_KEY = KEY + '-chat-open';
  function setOpen(open) {
    panel.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    try { sessionStorage.setItem(OPEN_KEY, open ? '1' : ''); } catch (e) {}
    if (open) input.focus();
  }
  toggle.addEventListener('click', function () { setOpen(!panel.classList.contains('open')); });
  panel.querySelector('.sc-close').addEventListener('click', function () { setOpen(false); });
  try { if (sessionStorage.getItem(OPEN_KEY)) setOpen(true); } catch (e) {}
  document.querySelectorAll('.sc-ask').forEach(function (b) {
    b.addEventListener('click', function (e) {
      e.preventDefault();
      setOpen(true);
      var tag = '@' + b.getAttribute('data-for') + ' ';
      if (input.value.indexOf(tag) !== 0) input.value = tag + input.value;
      input.focus();
    });
  });

  function inline(text) {
    var esc = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return esc.replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  }
  function bubble(who, text) {
    var div = document.createElement('div');
    div.className = 'sc-msg sc-' + who;
    div.innerHTML = inline(text || '');
    log.appendChild(div);
    log.scrollTop = log.scrollHeight;
    return div;
  }
  // Anything that goes wrong lands in the chat, opened, with a button that hands it to the agent.
  function chatNotice(text, kind) {
    var div = bubble(kind || 'note', text);
    if ((kind || 'note') === 'error') errorActions(div, text);
    return div;
  }
  function errorActions(div, text) {
    var fix = document.createElement('button');
    fix.type = 'button';
    fix.className = 'clear sc-fix';
    fix.textContent = S.fix;
    fix.addEventListener('click', function () {
      if (busy) return;
      input.value = S.fixMessage.replace('{error}', text);
      form.requestSubmit();
    });
    div.appendChild(document.createElement('br'));
    div.appendChild(fix);
    setOpen(true);
  }
  window.addEventListener('error', function (e) { chatNotice(S.pageError + ': ' + (e.message || e.type), 'error'); });
  window.addEventListener('unhandledrejection', function (e) { chatNotice(S.pageError + ': ' + ((e.reason && e.reason.message) || e.reason), 'error'); });
  var usageBox = document.querySelector('.sc-usage');
  function renderUsage(u) {
    if (!usageBox || !u) return;
    usageBox.hidden = false;
    ['runs', 'input', 'cacheWrite', 'cacheRead', 'output'].forEach(function (k) {
      var cell = usageBox.querySelector('[data-u="' + k + '"]');
      if (cell) cell.textContent = (u[k] || 0).toLocaleString('en-US');
    });
    var total = usageBox.querySelector('[data-u="total"]');
    if (total) total.textContent = ((u.input || 0) + (u.cacheWrite || 0) + (u.cacheRead || 0) + (u.output || 0)).toLocaleString('en-US');
  }
  fetch('api/chat').then(function (r) { return r.json(); }).then(function (h) {
    renderUsage(h.usage);
    (h.messages || []).forEach(function (m) { var div = bubble(m.who, m.text); if (m.who === 'error' && !m.handled) errorActions(div, m.text); });
  }).catch(function () {});
  panel.querySelector('.sc-new').addEventListener('click', function () {
    fetch('api/chat/reset', { method: 'POST' }).then(function () { log.textContent = ''; renderUsage({}); });
  });
  var addDialog = document.querySelector('.sc-add');
  var addButton = document.querySelector('.sc-add-open');
  if (addDialog && addButton) {
    addButton.addEventListener('click', function () { addDialog.showModal(); addDialog.querySelector('textarea').focus(); });
    addDialog.querySelector('.sc-add-cancel').addEventListener('click', function () { addDialog.close(); });
    addDialog.querySelector('textarea').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); addDialog.querySelector('form').requestSubmit(); }
    });
    addDialog.querySelector('form').addEventListener('submit', function (e) {
      e.preventDefault();
      var text = addDialog.querySelector('textarea').value.trim();
      if (!text || busy) return;
      addDialog.close();
      addDialog.querySelector('textarea').value = '';
      setOpen(true);
      input.value = S.addMessage.replace('{description}', text);
      form.requestSubmit();
    });
  }
  var learn = document.querySelector('.sc-learn');
  if (learn) learn.addEventListener('click', function () {
    if (busy) return;
    setOpen(true);
    input.value = S.learnMessage;
    form.requestSubmit();
  });
  renderLearn();
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); }
  });
  // The send button stops the turn it started.
  var busy = false;
  var send = form.querySelector('button');
  function setBusy(on) {
    busy = on;
    send.textContent = on ? S.stop : S.send;
  }
  send.addEventListener('click', function (e) {
    // The second click of a double click lands after the first has started the turn.
    if (!busy || e.detail > 1) return;
    e.preventDefault();
    fetch('api/chat/cancel', { method: 'POST' }).catch(function () {});
  });
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var text = input.value.trim();
    if (!text || busy) return;
    setBusy(true);
    input.value = '';
    bubble('you', text);
    var out = bubble('agent', S.thinking);
    var acc = '';
    fetch('api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: text, state: state() }) })
      .then(function (res) {
        var reader = res.body.getReader();
        var dec = new TextDecoder();
        var buf = '';
        function pump() {
          return reader.read().then(function (r) {
            if (r.done) return;
            buf += dec.decode(r.value, { stream: true });
            var lines = buf.split('\n');
            buf = lines.pop();
            lines.forEach(function (line) {
              if (!line.trim()) return;
              var ev = JSON.parse(line);
              if (ev.type === 'text') { acc += ev.text; out.innerHTML = inline(acc); }
              else if (ev.type === 'tool') chatNotice(ev.text, 'tool');
              else if (ev.type === 'usage') renderUsage(ev.usage);
              else if (ev.type === 'error' || ev.type === 'note') chatNotice(ev.text, ev.type);
              log.scrollTop = log.scrollHeight;
            });
            return pump();
          });
        }
        return pump();
      })
      .catch(function (err) { chatNotice(S.lost + ' (' + err.message + ')', 'error'); })
      .then(function () {
        if (!acc) out.remove();
        setBusy(false);
      });
  });
})();
