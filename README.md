# semanticore

A tool for naming the parts of a system. You give it the roles a design has and it gives you
back a page where every role sits beside twenty words other fields already use for the same job,
the definitions are written in whichever words you pick, and the whole vocabulary can be read as
a set before any of it is typed into code.

**Status: unbuilt.** This file is the spec and the handoff. Nothing in this repo runs yet. The
worked example it generalizes is `reference/blits-vocabulary.html`, a frozen copy of the blits
sheet at `~/src/blits/docs/2026-09-15-vocabulary.html` at blits commit `9086e07`, a hand-built page from 2026-09-15 that does everything described under *The page*, verified in a headless browser
that day. Lift from it; do not redesign it.

**For:** whoever builds this, and whoever later runs it on a new design. **Answers:** what the
process is, what the page has to do, how the data is shaped, what was learned building the first
one by hand, and what is still open.

The name is semantic plus manticore: a chimera of words from several fields, which is what a
finished set is. Mike chose it over `red-yarn`, a corkboard-and-string reference, and `rimuru`,
the slime who names things; the repo carried `red-yarn` for about an hour.

## Why this exists

Naming by shortlist fails in a specific way: the shortlist has already made the decision, and the
reader can only rank what is in front of them. The right word is recognized rather than derived,
and recognition needs the field, wrong entries included. So the first rule is forty words, not
four, and the second is that they are not synonyms of the word you already have: they are what
DAW engineers, lighting designers, animators, physicists and mathematicians call the same thing.

Reading the words in a list is still not enough. A name is judged in a sentence, beside the other
names it has to live with. So the page rewrites its own definitions, formulas and prose in the
words you pick, and every occurrence is marked, so a bad pick shows up as a sentence that does not
read.

## The process

A naming job produces one page. Building the data for it follows these steps, in order.

### 1. Roles

One role per thing that needs a name. Each has:

- a **key**, stable, used in data and never shown as the name;
- a **gloss**, one or two sentences saying what the thing is from the reader's side;
- a **was**: the word it has today, or the type name, or `—` if it never had one;
- a **kind**: `noun`, `verb`, or `fixed`.

The blits job found its roles in two passes. The first pass named the ten obvious nouns. The
second pass read the design doc for words that carried weight and had never been named: the
owner of the frame loop, the identity value, the per-track knob, the resolved value, the result
of applying a weight. Expect the second pass; the roles that matter most are often the ones the
first draft used without noticing.

A **fixed** role has a gloss and a `was` and no candidates. Use it when the word is decided and
the reader still needs the definition and the substitution target. blits fixed `phase` this way.

A **verb** role is a method name. Verbs get the same twenty candidates, but they substitute
differently (see *Verbs*), and one-syllable words are starred where they carry the meaning, since
a verb gets said as often as typed.

An **operation** is a verb the schema performs rather than the host calls: on blits, `join`,
`scale` and `lerp` on a channel and `fold` on the mix. They get their own signature line under
the verbs and conjugate the same way. Name them; they appear in every definition.

### 2. Candidates

Exactly twenty per role, grouped by the field they come from, each group a row. Rules:

- **Not synonyms.** Not a thesaurus entry for the current word. The words other disciplines use
  for the same job: DAW, stage lighting, animation rigs, compositing, physics, mathematics,
  synthesizers, software.
- **Every role has a math group.** The mathematical word is the one that says what the thing
  *is* rather than what it resembles, and it is the register most likely to be missing from a
  first draft. Mike asked for this after the fact; make it a rule.
- **Wrong entries stay.** An obviously wrong word tells the reader where the edge of the concept
  is. `at` conjugates to "the host ats per item", and seeing that is the information.
- **Star the defensible ones.** Two to four per role. The star means "I would argue for this",
  not "this is the answer".
- **No duplicates within a role**, and a word that is itself another role's key does not appear
  as a candidate anywhere. blits had `host` under item until `host` became a role, then found
  eleven more of these once it checked. The generator enforces it.
- **The incumbent is not among the twenty.** It gets its own place (see *keep*).

### 3. Consistent sets

One column per source field, one row per role, filled where the field has a word. A column reads
as a system; a set assembled across columns reads as arbitrary unless the seam is deliberate.
The blits job ended with five columns and a deliberate seam: mathematical on the side of the
arithmetic (domain, axis, term, curve), plain DAW words on the side the host touches (track, mix,
signal, handle, engine).

### 4. Recommendation and defaults

Say which set you would take and why, in a callout. The page opens with those words picked, shown
as recommended picks, filled with no border and underlined dashed in the prose, so the reader sees
the vocabulary in use before they have done anything, and confirms or overrides it role by role.

### 5. Relations and algebra

Two restatements of the roles, both substituted:

- **Relations**: one line per role in the shape of `force = mass × acceleration`, each with a
  gloss beside it. `contribution = weight ⊙ offset`. This is where a set is read as a whole;
  the lines that carry the design get a sentence each below the block.
- **Algebra**: the same relations with sets, operations and laws made explicit, for the reader
  who wants to check that the vocabulary is consistent with the mathematics. Keep it to a product
  of sets and a fold, or whatever the design's actual structure is.

Watch for a default that makes a relation tautological. blits had `channel = axis + rule` until
`axis` became the default for channel; the right side became `values + rule`.

### 6. Verbs

Methods are roles too, and the words that get typed all day. Give them their own section with the
API line at its head, `mix.add(track) · handle.stop() · …`, where each verb substitutes. A verb's
candidates conjugate when substituted (see *Substitution*). Verbs are far more likely than nouns
to appear in the prose in their English sense, so expect to mark exclusions.

## The page

One standalone HTML file with its own `<html>` shell, no external scripts, fonts from Google
Fonts with real fallbacks, light and dark palettes as tokens on `:root` with the three-state
theme pattern (bare `:root`, `prefers-color-scheme: dark` guarded by `:root:not([data-theme="light"])`,
and `:root[data-theme="dark"]`). Works at phone width. Everything below was built and verified on
the blits sheet and is the contract.

### Layout

A sticky left nav listing every section and every role, grouped: Shape, Schema, Behavior, Terms,
Verbs, Operations, Notes, with a triangle beside the section in view, drawn inside the scrolling box. The main column runs: header with status badge; "Why *was*" (why the incumbent was
what it was); relations; algebra; consistent sets; "Your set" (the picks table); Terms; Verbs;
notes and the recommendation.

### Picking

Four words for the states a role can be in, and the page must use them and never the bare word
"default", which readers hear as the incumbent: **incumbent** is the word the role has today;
**recommended** is the word the page picks on load; **chosen** is a word the reader clicked or
wrote; **kept** is the reader choosing the incumbent.

- Every candidate is a button. Click to pick; click a word you chose to unpick it.
- A **keep** row leads each role, holding the incumbent in a dashed button. Clicking it is a
  choice like any other: the picks table shows the word under "yours", and it is boxed wherever
  it appears, in the text color rather than the accent.
- A **write-in** box ends each role. Typing sets the pick; a written word that matches a button
  lights the button instead. Enter blurs. Write-ins are remembered as write-ins (see *Persistence*).
- **Recommended** picks are on at load and render filled with no border. Clicking one makes it
  chosen. Clicking a **dashed section title** does the same for that role.
- A **chosen** word's button is filled with a white border inside its edge.
- **Reset to recommended** returns to the recommended set, none chosen. **Clear all** removes
  every pick.
- The **picks table** leads with the reader's pick, then the role's plain-English description,
  then the incumbent. Fixed roles show their word in a muted cell.

### Substitution

At load, the script walks every text node under the page, skipping the exclusions below, and
wraps each occurrence of a role word in an anchor that links to that role's block. From then on,
`render()` writes the current pick into every anchor.

- **Nouns** match the key and its plural (`s` or `es`), preserve case and number: `Offsets` at a
  sentence start becomes `Deltas`.
- **Verbs** match every form of the incumbent (base, third singular, past, past participle,
  -ing) and substitute the pick in the same form. Regular conjugation by rule: `-es` after a
  sibilant or `o`, `-ies` for consonant-`y`, doubled final consonant for a one-syllable
  consonant-vowel-consonant word, dropped `e` before `-ing`. Irregular candidates are prebaked in a
  table: go, read, take, get, set, cut, run, forget, shed, strike, withdraw, seek, wind, sweep,
  split, quit, reset, offset, beat, slide, rewind, unbind, cue, free, and the multiword jokes.
  Regular past and past participle are the same word, so a matched `-ed` is treated as participle.
- **Marking.** An unpicked role word has a dashed underline in the muted color. A recommended
  word has a dashed underline in its accent, no box, and in the sidebar the accent color alone. A
  chosen word is boxed solid in its accent; a kept word is boxed solid in the text color. Nouns are
  amber; verbs and operations are lime, in every state. Hover brightens the underline.
- **Every role word is a link** to its block. A word inside an existing link (the nav) becomes a
  span, never a nested anchor. The target block's heading underlines on arrival.
- **Exclusions**, by selector: the candidate buttons, the `was` labels, the word cells of the
  consistent-sets table (its role column does substitute), `code`, buttons, anything already
  wrapped, and anything marked as an English use.
- **Articles follow the word.** After every render, an `a` or `an` directly before a substituted
  word is rewritten to match its first sound, case preserved, with the usual exceptions
  (`a unit`, `an hour`).

### Persistence

Three keys in `localStorage`, per browser: the picks, which of them the reader chose (as opposed
to defaults), and which came from write-ins. On load, a stored pick that is neither a current
button nor a recorded write-in is a button that has since been removed, and is dropped. A stored pick that is not the recommended word counts as chosen, since only the reader could have made it. Every
read and write is in try/catch, and the page renders correctly with storage unavailable.

### Accents

Two accent tokens with ink and pick-ink variants each: amber for nouns, lime for verbs. Ground,
ink, muted, rule and code colors are warm neutrals biased toward the amber. Type: a grotesque for
headings, labels and nav; a serif for body; a mono for code. The blits sheet uses Instrument Sans,
Literata and JetBrains Mono.

## Data

The page is generated from one data file. The shape below is what `reference/blits-vocabulary.json`
actually holds, extracted from the reference page; a generator that loads it unchanged is the
target. TypeScript for clarity, JSON on disk.

```ts
interface Job {
  title: string;                    // "blits vocabulary"
  subject: string;                  // one line for the header
  status: string;                   // "Naming open · nothing built · 2026-09-15"
  date: string;                     // ISO date
  fields: string[];                 // column order of the consistent-sets table
  roles: Role[];                    // nouns and fixed roles, display order
  verbs: Role[];                    // host verbs then operations, display order; each has `signature`
  sets: { role: string; words: Record<string, string | null> }[];   // per role, field -> word
  defaults: Record<string, string>; // role key -> word picked on load
  relations: { formula: string; gloss: string }[];
  algebra: { key: string; body: string }[];          // body is HTML
  prose: Record<string, { title: string; body: string } | null>;   // why, relations, algebraIntro, sets, domain, recommendation
}
interface Role {
  key: string;                      // "offset"; verbs share the namespace, so a noun and a verb never share a key
  title: string;                    // "Offset"
  was: string;                      // the incumbent: a word, a type name, or for a verb its signature
  kind: 'noun' | 'fixed' | 'verb' | 'operation';
  description: string;              // plain-English row label: "emitted value"
  gloss: { lead: string; items: string[] };   // one lead line, then bullets; HTML allowed
  groups?: { field: string; words: { word: string; star: boolean }[] }[];   // absent on fixed; 20 words total
  signature?: string;               // verbs and operations: "mix.add(track)", "join(a, b)"
}
```

Prose fields are HTML with three inline marks the generator understands, and the export already
uses them:

- `\word` keeps a word as English: `slam fills position and \scale`.
- `word@v` forces the verb reading where a word is both a noun and a verb role: `samples@v to rest`.
  The conjugated form is what appears; the generator detects the form from the spelling.
- `word@n` forces the noun reading. Unused so far.

Everything else is wrapped automatically by the same walker the page runs. Generating the page
and running the walker share one word list, so the two cannot disagree.

Two things the export does not carry, by design. The reader's picks live in the browser, not in
the job. And the word `sample` is both a noun key and a verb key; the page keeps them apart by
walking only the noun and marking every verb use by hand, which is what `@v` is for.

## Shape of the tool

Zero-dependency Node, ESM. One command, one syllable:

```
semanticore build <job.json> [-o <page.html>]
```

`build` validates the job (twenty words per pickable role, no duplicates, no candidate equal to
another key, every default present among its role's words or flagged as a write-in, every set
entry naming a real role, every `@v` naming a verb) and emits one self-contained HTML file. The
template is the blits sheet with its content removed; CSS and script ship inside the output so
the page can be committed into the consuming repo's docs and opened from disk.

A `new` command that scaffolds a job file from a list of role keys is worth having and not
required.

Later, if wanted: a `sets` report that prints the consistent-sets table to the terminal, and a
`read` that prints the relations in the words a saved picks file names. Neither is v1.

## What to lift from the blits sheet, and what to change

Lift verbatim: the CSS token blocks and every component style; the script's walker, `render`,
`conjugate`, the irregular table, the stale-pick drop, the span-to-anchor pass, the keep and
write-in handlers, and the default/chosen/written state model.

Parametrize: every role section, the nav, the picks table, the consistent-sets table, the
relations and algebra blocks, the API line, the header, the notes. All of it is a template over
`Job`.

Change: the blits sheet hand-marks English uses and verb senses with `class="keep"` and
`class="vb" data-form`. The generator emits those from the `\word` and `word@v` marks instead.

## Pitfalls, each hit once

- **A word that is both a noun role and a verb role.** `sample` was both. The noun walker claimed
  the verb's nav entry and picks-table row and wrote the noun pick there, which read as a stale
  pick and cost two wrong fixes before the right one. Verb-sense spots need explicit marking, and
  the walker must not wrap a verb whose base is also a noun key.
- **English uses of role words.** `forces add`, `a step function`, `absolute stops`, `every
  blend`, `the rest absent`, `Color replaces rather than offsets`, `tracks weight them`. Grep
  every form of every role word before wrapping and mark the English ones. Expect five to ten.
- **Class collisions.** The verb span class `v` matched the algebra block's value column and threw
  in `render`, which killed every later substitution silently. Use distinctive class names.
- **Nested anchors.** Wrapping a word inside a nav link made `<a>` inside `<a>`. Inside a link,
  emit a span.
- **Tautological defaults.** `axis = axis + rule`. Read the relations with the defaults applied.
- **Duplicates from swaps.** Replacing a weak word with a starred one that already sat in another
  group of the same role doubled it. Count and de-duplicate per role after every edit.
- **Cached loads.** A screenshot after an edit showed the old page. Bust the cache with a query
  string when checking, and tell the reader to reload after a fix.
- **Hand-written substitution points drift.** Everything that substitutes should be produced by
  the same walker from the same word list.

## Decided

- Exactly twenty alternatives per role, plus the incumbent in its own row. The rule of forty was
  halved for the sheet because roles multiply; twenty per role across twenty-six roles is already
  five hundred words.
- Verbs substitute page-wide with conjugation, at the cost of the irregular table. Mike chose this
  over API-line-only substitution once he saw the line alone.
- A border marks a chosen word: recommended picks are filled plain, chosen picks carry a white
  inner border, and the prose mirrors that as a dashed underline versus a solid box. The
  distinction is between "the page suggested this" and "I decided this". A kept incumbent is
  boxed in the text color.
- Two accents, nouns amber and verbs lime.
- One HTML file per naming job, committed into the consuming repo, rather than a hosted app.

## Decided against

- **A skill.** The first ask. A skill can hold the rules but not the page, and the page is most
  of the value. Superseded by this repo the same evening.
- **A hosted artifact.** Mike wants these local and in the repo they describe.
- **Substituting verbs only in the API line.** Built first, replaced the same night.
- **Registering write-ins as buttons.** A written word stays a write-in so the stale-pick rule can
  tell it apart from a removed button.

## Open

- **Job file format.** JSON is proposed; a `.md` with front matter would make the prose fields
  pleasant to write and the structured fields awkward. Decide on first use.
- **How much prose the generator owns.** The blits sheet's "Why offset", its notes and its
  recommendation are essays. Whether `Job` carries them as markdown or the generator leaves a
  slot and the author writes HTML is open.
- **Whether picks ever leave the browser.** A "copy set" button that emits `key: word` lines would
  let a reader hand their set back. Cheap, not yet asked for.
- **Where semanticore's own vocabulary gets named.** Role, candidate, keep, default, chosen,
  write-in, job, build. It should eat its own cooking once it runs.

## Tests

- Validation: a role with nineteen or twenty-one words fails; a duplicate within a role fails; a
  candidate equal to another role's key fails; a default absent from its role's words fails
  unless flagged; a `@v` mark on a non-verb fails.
- Generation: the output is a single file with no external `<script src>`, opens from `file://`,
  and contains one anchor per role word occurrence outside the exclusions.
- In a headless browser, against the generated page: picking substitutes the heading, gloss,
  relations, algebra label and picks-table row; a plural and a capitalized occurrence inflect;
  each conjugation form substitutes correctly for a regular and an irregular candidate; `a` before a
  vowel-initial pick becomes `an`; a `\word` mark is untouched; a recommended pick has no border until clicked and a white inner border after; a kept incumbent boxes in the text color; reset and clear behave;
  a seeded stale pick is dropped on load and a seeded write-in survives; no nested anchors; no
  console errors.

## Where things are

- This repo: `~/src/semanticore`, `main`, private remote `git@github.com:orochi235/semanticore.git`,
  personal identity. Add it to `~/src/PROJECTS.md` when it has code.
- The worked example: `reference/blits-vocabulary.html` here, and its export
  `reference/blits-vocabulary.json`, copied from
  `~/src/blits/docs/2026-09-15-vocabulary.html`. blits is the live copy and may move on; this one
  is frozen as the reference the spec describes. The schema draft it reads with stays in blits.
- The decisions above that are in no file were made in conversation on 2026-09-15 and are
  recorded here so they have a home.
