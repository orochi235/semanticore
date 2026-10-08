// English morphology. Everything language-specific the page does lives behind this interface, so
// another language is another file with the same shape. The function is serialized into the
// page with toString(), so it must not reference anything outside its own body.
export function makeLang(extraIrregular) {
  // [3rd singular, past, past participle, -ing]. Anything absent conjugates by the regular rules.
  var IRREG = {
    go: ['goes', 'went', 'gone', 'going'], read: ['reads', 'read', 'read', 'reading'], take: ['takes', 'took', 'taken', 'taking'],
    get: ['gets', 'got', 'gotten', 'getting'], set: ['sets', 'set', 'set', 'setting'], cut: ['cuts', 'cut', 'cut', 'cutting'],
    run: ['runs', 'ran', 'run', 'running'], forget: ['forgets', 'forgot', 'forgotten', 'forgetting'], shed: ['sheds', 'shed', 'shed', 'shedding'],
    strike: ['strikes', 'struck', 'struck', 'striking'], withdraw: ['withdraws', 'withdrew', 'withdrawn', 'withdrawing'],
    seek: ['seeks', 'sought', 'sought', 'seeking'], wind: ['winds', 'wound', 'wound', 'winding'], sweep: ['sweeps', 'swept', 'swept', 'sweeping'],
    split: ['splits', 'split', 'split', 'splitting'], quit: ['quits', 'quit', 'quit', 'quitting'], reset: ['resets', 'reset', 'reset', 'resetting'],
    offset: ['offsets', 'offset', 'offset', 'offsetting'], beat: ['beats', 'beat', 'beaten', 'beating'], slide: ['slides', 'slid', 'slid', 'sliding'],
    rewind: ['rewinds', 'rewound', 'rewound', 'rewinding'], unbind: ['unbinds', 'unbound', 'unbound', 'unbinding'],
    cue: ['cues', 'cued', 'cued', 'cuing'], free: ['frees', 'freed', 'freed', 'freeing'],
    do: ['does', 'did', 'done', 'doing'], undo: ['undoes', 'undid', 'undone', 'undoing'], redo: ['redoes', 'redid', 'redone', 'redoing'],
    hold: ['holds', 'held', 'held', 'holding'], bind: ['binds', 'bound', 'bound', 'binding'], seize: ['seizes', 'seized', 'seized', 'seizing'],
    put: ['puts', 'put', 'put', 'putting'], send: ['sends', 'sent', 'sent', 'sending'], keep: ['keeps', 'kept', 'kept', 'keeping'],
    make: ['makes', 'made', 'made', 'making'], give: ['gives', 'gave', 'given', 'giving'], throw: ['throws', 'threw', 'thrown', 'throwing'],
    write: ['writes', 'wrote', 'written', 'writing'], choose: ['chooses', 'chose', 'chosen', 'choosing'], build: ['builds', 'built', 'built', 'building'],
    lay: ['lays', 'laid', 'laid', 'laying'], leave: ['leaves', 'left', 'left', 'leaving'], lose: ['loses', 'lost', 'lost', 'losing'],
    begin: ['begins', 'began', 'begun', 'beginning'], draw: ['draws', 'drew', 'drawn', 'drawing'], bring: ['brings', 'brought', 'brought', 'bringing'],
    find: ['finds', 'found', 'found', 'finding'], hang: ['hangs', 'hung', 'hung', 'hanging'], spin: ['spins', 'spun', 'spun', 'spinning'],
    cast: ['casts', 'cast', 'cast', 'casting'], commit: ['commits', 'committed', 'committed', 'committing'],
    blackout: ['blacks out', 'blacked out', 'blacked out', 'blacking out'], stopall: ['stops all', 'stopped all', 'stopped all', 'stopping all'],
    goto: ['goes to', 'went to', 'gone to', 'going to'], at: ['ats', 'at', 'at', 'at-ing'], out: ['outs', 'outed', 'outed', 'outing'],
    dark: ['darks', 'darked', 'darked', 'darking']
  };
  if (extraIrregular) for (var k in extraIrregular) IRREG[k] = extraIrregular[k];
  var CVC = /^[^aeiou]*[aeiou][^aeiouwxy]$/;
  function conjugate(v, form) {
    if (form === 0) return v;
    if (IRREG[v]) return IRREG[v][form - 1];
    var dbl = CVC.test(v) ? v + v.charAt(v.length - 1) : v;
    var y = /[^aeiou]y$/.test(v);
    if (form === 1) return /(s|x|z|ch|sh|o)$/.test(v) ? v + 'es' : y ? v.slice(0, -1) + 'ies' : v + 's';
    if (form === 2 || form === 3) return /e$/.test(v) ? v + 'd' : y ? v.slice(0, -1) + 'ied' : dbl + 'ed';
    return /ie$/.test(v) ? v.slice(0, -2) + 'ying' : /[^e]e$/.test(v) ? v.slice(0, -1) + 'ing' : dbl + 'ing';
  }
  // Every form of a verb, in form order. Regular past and participle coincide, so a text match on
  // that spelling reads as the participle.
  function forms(v) { return [v, conjugate(v, 1), conjugate(v, 2), conjugate(v, 3), conjugate(v, 4)]; }
  function formOf(v, spelled) {
    var f = forms(v), lower = spelled.toLowerCase();
    if (lower === f[3]) return 3;
    var i = f.indexOf(lower);
    return i;
  }

  var PLURALS = { axis: 'axes', basis: 'bases', index: 'indices', vertex: 'vertices', matrix: 'matrices', radius: 'radii', locus: 'loci', persona: 'personae', datum: 'data', criterion: 'criteria', child: 'children', person: 'people', leaf: 'leaves', life: 'lives', thesis: 'theses', hypothesis: 'hypotheses', medium: 'media', quantum: 'quanta' };
  function plural(w) {
    if (PLURALS[w]) return PLURALS[w];
    if (/[^aeiou]y$/.test(w)) return w.slice(0, -1) + 'ies';
    return /(s|x|z|ch|sh)$/.test(w) ? w + 'es' : w + 's';
  }
  // Spellings of a noun key the walker should claim, singular first.
  function nounForms(k) {
    var p = plural(k), out = [k];
    [p, k + 's', k + 'es'].forEach(function (f) { if (out.indexOf(f) < 0) out.push(f); });
    return out;
  }

  // "a" or "an" before a word follows its first sound.
  function article(word) {
    if (/^(uni|use|usu|eu|one|once|ubi|ur[ae]|uti)/i.test(word)) return 'a';
    if (/^(hour|heir|honest|honor)/i.test(word)) return 'an';
    return /^[aeiou]/i.test(word) ? 'an' : 'a';
  }
  var ARTICLE_BEFORE = /(^|\s)(a|an|A|An)(\s+)$/;

  // Whether a word reads as a past participle, and so most likely names a state: kept, chosen, settled.
  function looksAdjective(w) {
    if (w.length >= 6 && /[^e]ed$/.test(w)) return true;
    if (['frozen', 'broken', 'hidden', 'spoken', 'stolen', 'fallen', 'driven', 'eaten', 'proven', 'woven', 'shaken', 'sworn', 'torn', 'worn', 'born', 'drawn', 'grown', 'known', 'shown', 'thrown', 'risen', 'chosen', 'forsaken', 'mistaken', 'undone'].indexOf(w) >= 0) return true;
    for (var k in IRREG) if (IRREG[k][2] === w && IRREG[k][2] !== k) return true;
    return false;
  }

  function capitalize(w) { return w.charAt(0).toUpperCase() + w.slice(1); }

  var strings = {
    keep: 'keep', incumbent: 'provisional', writeIn: 'write-in', writeInPlaceholder: 'your own word', added: 'added', synonyms: 'also', was: 'was', fixed: 'fixed',
    yours: 'yours', role: 'role', terms: 'Terms', concepts: 'concepts', verbs: 'Verbs', operations: 'Operations', notes: 'Notes', yourSet: 'Your set',
    reset: 'Reset to recommended', clear: 'Clear all', undo: 'Undo', redo: 'Redo',
    snapshots: 'Snapshots', saveSnapshot: 'Save snapshot', snapshotName: 'name this set', restore: 'restore', remove: 'delete', noSnapshots: 'None saved yet.',
    settle: 'settle', settled: 'settled', informal: 'informal', important: 'important', notesLabel: 'notes', notesPlaceholder: 'notes', noun: 'noun', adjective: 'adjective', posHint: 'part of speech: click to switch', conflict: 'same word as {with}: {word}', conflictNote: 'same word as {with}', importantHint: 'one of the words the design rests on', informalHint: 'what I would call it, without a formal definition',
    addConcept: 'add concept', addPrompt: 'Describe the concept: what it is, where it shows up, what it is called today if anything.', addSubmit: 'add', cancel: 'cancel', addMessage: 'Add a new concept to the job from this description: "{description}". Choose a key (the word it is called today if it has one), a title, an incumbent, a kind (noun, or verb with a signature if it is an action), a part of speech, a description, a gloss in the house style, and exactly twenty candidates grouped by field with a math group and two to four stars. Add a row to the sets for the job\'s fields, place it where it belongs in the order, and tell me the key you chose in one sentence.', fix: 'ask the agent to fix this', fixMessage: 'This went wrong on the page: {error}\nWork out why and fix it in the job file if that is where the cause is; otherwise tell me what to do.', pageError: 'The page hit an error', unsaved: 'Not saved to the picks file ({error}). Your changes are kept in this browser and go again when the server answers.', update: 'update', updateCount: 'update · {n} crossed off', updateHint: 'have the agent read your picks, notes and crossed-off words, replace what you rejected, and suggest', learnMessage: 'Update: replace any crossed-off word still on a list, following what the rejections have in common. Then review my picks, notes, important roles, parts of speech and conflicts, and suggest what to change: words worth adding to a list (add them), picks worth reconsidering, and conflicts to resolve. Most important roles first.',
    ask: 'ask', chat: 'Ask about this job', send: 'Send', thinking: 'thinking…', offline: 'Chat needs the page served by semanticore serve.', usage: 'Chat tokens this session', usageRuns: 'runs', usageInput: 'input', usageCacheWrite: 'cache write', usageCacheRead: 'cache read', usageOutput: 'output', usageTotal: 'total', lost: 'Lost the connection to semanticore serve; if it restarted, send again.'
  };

  return { code: 'en', conjugate: conjugate, forms: forms, formOf: formOf, plural: plural, nounForms: nounForms, article: article, ARTICLE_BEFORE: ARTICLE_BEFORE, capitalize: capitalize, looksAdjective: looksAdjective, strings: strings };
}
