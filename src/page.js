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
  function readJSON(k, fallback) {
    try { var v = localStorage.getItem(k); return v === null ? fallback : (JSON.parse(v) || fallback); } catch (e) { return fallback; }
  }
  function writeJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  (function load() {
    var stored = readJSON(KEY, null);
    if (stored) { picks = stored; chosen = readJSON(KEY + '-chosen', {}); written = readJSON(KEY + '-written', {}); }
  })();
  var served = /^https?:$/.test(location.protocol) && CFG.served;
  function state() { return { picks: picks, chosen: chosen, written: written }; }
  function save() {
    writeJSON(KEY, picks);
    writeJSON(KEY + '-chosen', chosen);
    writeJSON(KEY + '-written', written);
    if (served) {
      try { fetch('api/state', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(state()) }).catch(function () {}); } catch (e) {}
    }
  }
  function dropStale() {
    Object.keys(picks).forEach(function (term) {
      // A pick that is not the recommendation can only have come from the reader.
      if (picks[term] !== DEFAULTS[term]) chosen[term] = true;
      var sec = document.querySelector('.term[data-term="' + term + '"]');
      if (!sec) { delete picks[term]; delete chosen[term]; delete written[term]; return; }
      var onButton = [].some.call(sec.querySelectorAll('.w'), function (b) { return b.textContent.trim() === picks[term]; });
      if (!onButton && written[term] !== picks[term]) { delete picks[term]; delete chosen[term]; delete written[term]; }
    });
  }

  // Wrap every role word in the page text once, remembering its inflection, so a pick can be
  // written back in the same case and number.
  var SKIP = '.words, .now, .mine, .fixedcell, .vocab td:not(.role), code, button, .keep, .r, .vb, script, style, .sc-chat, .snaps, .hist';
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
        var inLink = !!node.parentElement.closest('a');
        var span = document.createElement(inLink ? 'span' : 'a');
        if (noun) {
          span.className = 'r';
          span.setAttribute('data-r', noun.key);
          span.setAttribute('data-plural', noun.plural ? '1' : '');
          if (!inLink) span.href = '#t-' + noun.key;
        } else {
          span.className = 'vb';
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
    if (el.getAttribute('data-plural')) word = L.plural(word);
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
      var pick = picks[term];
      var onButton = false;
      sec.querySelectorAll('.w').forEach(function (b) {
        var on = pick === b.textContent.trim();
        onButton = onButton || on;
        b.classList.toggle('picked', on);
        b.classList.toggle('default', on && !chosen[term]);
        b.classList.toggle('chosen', on && !!chosen[term]);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      var wi = sec.querySelector('.wi');
      if (wi) {
        var w = pick && !onButton ? pick : '';
        if (document.activeElement !== wi) wi.value = w;
        wi.classList.toggle('picked', !!w);
      }
    });
    document.querySelectorAll('.vocab tr[data-role]').forEach(function (tr) {
      var role = tr.getAttribute('data-role'), pick = picks[role];
      tr.querySelectorAll('td:not(.role):not(.mine)').forEach(function (td) {
        var hit = !!pick && td.textContent.trim() === pick;
        td.classList.toggle('picked', hit);
        td.classList.toggle('default', hit && !chosen[role]);
        td.classList.toggle('chosen', hit && !!chosen[role]);
      });
    });
    document.querySelectorAll('.mine').forEach(function (td) {
      td.textContent = picks[td.getAttribute('data-for')] || '';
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
    });
    document.querySelectorAll('.r').forEach(function (el) {
      var role = el.getAttribute('data-r');
      var word = picks[role];
      el.textContent = inflect(word || role, el);
      el.classList.toggle('sub', !!word);
      el.classList.toggle('default', !!word && !chosen[role]);
      el.classList.toggle('kept', word === role);
    });
    fixArticles();
    renderHistory();
  }

  // Undo and redo. Every change is one entry holding the state before it and the roles it
  // touched, so undoing can take the reader to what changed.
  var past = [], future = [];
  var typing = null;
  function copy(s) { return JSON.parse(JSON.stringify(s)); }
  function restore(s) { picks = s.picks; chosen = s.chosen; written = s.written; }
  function changedTerms(a, b) {
    var keys = {};
    [a.picks, b.picks, a.chosen, b.chosen].forEach(function (o) { Object.keys(o).forEach(function (k) { keys[k] = 1; }); });
    return Object.keys(keys).filter(function (k) { return a.picks[k] !== b.picks[k] || !!a.chosen[k] !== !!b.chosen[k]; });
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
    save();
    render();
  }
  function travel(from, to) {
    if (!from.length) return;
    var entry = from.pop();
    var now = copy(state());
    to.push({ state: now, terms: changedTerms(now, entry.state), coalesce: null });
    restore(entry.state);
    typing = null;
    save();
    render();
    reveal(to[to.length - 1].terms);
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
  function renderHistory() {
    var u = document.getElementById('undo'), r = document.getElementById('redo');
    if (u) u.disabled = !past.length;
    if (r) r.disabled = !future.length;
  }

  document.querySelectorAll('.term').forEach(function (sec) {
    var term = sec.getAttribute('data-term');
    sec.addEventListener('click', function (e) {
      if (e.target.closest('.sc-ask')) return;
      // A dashed section title is a recommendation not yet confirmed; clicking it confirms it.
      if (e.target.closest('.term-head h3')) {
        e.preventDefault();
        if (picks[term] && !chosen[term]) change(function () { chosen[term] = true; });
        return;
      }
      var b = e.target.closest('.w');
      if (!b) return;
      var word = b.textContent.trim();
      change(function () {
        if (picks[term] === word && chosen[term]) { delete picks[term]; delete chosen[term]; }
        else { picks[term] = word; chosen[term] = true; }
        delete written[term];
      });
    });
    var wi = sec.querySelector('.wi');
    if (wi) {
      wi.addEventListener('focus', function () { typing = null; });
      wi.addEventListener('input', function () {
        var v = wi.value.trim().toLowerCase();
        change(function () {
          if (v) { picks[term] = v; chosen[term] = true; written[term] = v; } else { delete picks[term]; delete chosen[term]; delete written[term]; }
        }, 'wi-' + term);
        typing = 'wi-' + term;
      });
      wi.addEventListener('blur', function () { typing = null; });
      wi.addEventListener('keydown', function (e) { if (e.key === 'Enter') wi.blur(); });
    }
  });

  function on(id, ev, fn) { var el = document.getElementById(id); if (el) el.addEventListener(ev, fn); }
  on('reset', 'click', function () { change(function () { picks = Object.assign({}, DEFAULTS); chosen = {}; written = Object.assign({}, DEFAULT_WRITTEN); }); });
  on('clear', 'click', function () { change(function () { picks = {}; chosen = {}; written = {}; }); });
  on('undo', 'click', undo);
  on('redo', 'click', redo);
  document.addEventListener('keydown', function (e) {
    if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
    if (e.target.closest && e.target.closest('input, textarea, [contenteditable]')) return;
    var k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
    else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); redo(); }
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
        change(function () { restore(copy({ picks: s.picks, chosen: s.chosen, written: s.written })); });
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
    all.unshift({ name: name, at: new Date().toISOString(), picks: copy(picks), chosen: copy(chosen), written: copy(written) });
    writeJSON(SNAP_KEY, all);
    if (input) input.value = '';
    renderSnapshots();
  });
  on('snap-name', 'keydown', function (e) { if (e.key === 'Enter') document.getElementById('snap-save').click(); });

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
  dropStale();
  save();
  render();
  renderSnapshots();

  // The nav marks the section the reader is in: the last one whose top has passed the fold line.
  var navLinks = [].slice.call(document.querySelectorAll('nav.toc a[href^="#"]'));
  var targets = navLinks.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); });
  var ticking = false;
  function markCurrent() {
    ticking = false;
    var line = 96, best = -1;
    for (var i = 0; i < targets.length; i++) {
      if (targets[i] && targets[i].getBoundingClientRect().top <= line) best = i;
    }
    navLinks.forEach(function (a, i) { a.classList.toggle('current', i === best); });
  }
  window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(markCurrent); } }, { passive: true });
  markCurrent();

  // Served by `semanticore serve`: the server holds the picks too, rebuilds on job edits, and
  // relays chat to Claude Code.
  if (!served) return;
  var SCROLL_KEY = KEY + '-scroll';
  try {
    var y = sessionStorage.getItem(SCROLL_KEY);
    if (y !== null) { sessionStorage.removeItem(SCROLL_KEY); window.scrollTo(0, parseInt(y, 10)); }
  } catch (e) {}
  fetch('api/state').then(function (r) { return r.ok ? r.json() : null; }).then(function (s) {
    if (!s || !s.picks) return;
    if (JSON.stringify(s) === JSON.stringify(state())) return;
    restore(s);
    dropStale();
    writeJSON(KEY, picks); writeJSON(KEY + '-chosen', chosen); writeJSON(KEY + '-written', written);
    render();
  }).catch(function () {});
  var es = new EventSource('api/events');
  es.addEventListener('rebuilt', function () {
    try { sessionStorage.setItem(SCROLL_KEY, String(window.scrollY)); } catch (e) {}
    location.reload();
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
  function chatNotice(text, kind) { bubble(kind || 'note', text); }
  fetch('api/chat').then(function (r) { return r.json(); }).then(function (h) {
    (h.messages || []).forEach(function (m) { bubble(m.who, m.text); });
  }).catch(function () {});
  panel.querySelector('.sc-new').addEventListener('click', function () {
    fetch('api/chat/reset', { method: 'POST' }).then(function () { log.textContent = ''; });
  });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); }
  });
  var busy = false;
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var text = input.value.trim();
    if (!text || busy) return;
    busy = true;
    panel.classList.add('busy');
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
              else if (ev.type === 'error') chatNotice(ev.text, 'error');
              log.scrollTop = log.scrollHeight;
            });
            return pump();
          });
        }
        return pump();
      })
      .catch(function (err) { chatNotice(String(err), 'error'); })
      .then(function () {
        if (!acc) out.remove();
        busy = false;
        panel.classList.remove('busy');
      });
  });
})();
