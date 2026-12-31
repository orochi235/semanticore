# semanticore

A tool for naming the parts of a system. You give it the roles a design has and it gives you
back a page where every role sits beside twenty words other fields already use for the same job,
the definitions are written in whichever words you pick, and the whole vocabulary can be read as
a set before any of it is typed into code.

**Status: v1 built 2026-09-16.** `semanticore build`, `check`, `serve` and `new` run; the page
adds undo/redo, snapshots and, when served, chat backed by Claude Code. Quick start:

```
npm install                                   # dev only: playwright-core for the page tests
node bin/semanticore.js build examples/history.json -o out/history.html
node bin/semanticore.js serve examples/queue.json   # http://localhost:4870, with chat
npm test
npm run site -- --serve                       # the project site, http://localhost:4871
```

The worked example it generalizes is `reference/2026-09-15-vocabulary.html`, a frozen copy of the blits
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
  as a candidate anywhere unless you mean it: picking it reads as that role. blits had `host`
  under item until `host` became a role, then found eleven more of these once it checked. The
  generator warns on one, and on a candidate that repeats its own role's incumbent.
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
Verbs, Operations, Notes, with a triangle beside the section in view, drawn inside the scrolling box. The main column runs: the name in large type, the job in a line under it, and the status badge; "Why *was*" (why the incumbent was
what it was); relations; the map; algebra; consistent sets; "Your set" (the picks table); Terms; Verbs;
notes and the recommendation.

### Diagrams

The page draws the roles' `links` as boxes and arrows, in two places: the map, every role and
verb with a link in one diagram after the relations; and under each role's link line, that role
with everything it links to in either direction. The job's `diagrams` field lists which of the
two to draw, and both are drawn when it is absent.

The layout is computed at build time (`src/layout.js`). A relation that makes one role a piece
or kind of another (part of, member of, attribute of, kind of, instance of, state of) puts the
whole a row above; any other role sits a row below the role it links to most, or lower when that
row is already too wide to stagger into the column. A row wider than the column staggers, every
other box half a row lower. A link that skips rows bends through the rows between, through a gap in
each tier of a staggered row. Three or more links into one role by the same relation from the same
side join into one trunk with one label, and the arrows meeting a side of a box spread along it.
Each box is as wide as the role's longest candidate, so a pick never moves anything; a
longer write-in squeezes to fit. Labels are live like every other role word, the box takes the
word's state, and a box links to its role.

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
read and write is in try/catch, and the page renders correctly with storage unavailable. Tabs on
the same page re-read storage when another one writes it, so a tab left open does not write an old
set back.

### Accents

Two accent tokens with ink and pick-ink variants each: amber for nouns, lime for verbs. Ground,
ink, muted, rule and code colors are warm neutrals biased toward the amber. Type: a grotesque for
labels, buttons and small caps; a serif for body, headings and the nav; a mono for code. The blits sheet uses Instrument Sans,
Literata and JetBrains Mono.

## Data

The page is generated from one data file. The shape below is what `reference/2026-09-15-vocabulary.json`
holds, extracted from the reference page by `reference/export-vocabulary.py`; `build` loads it
unchanged, and the four jobs in `examples/` are written to the same shape. TypeScript for clarity, JSON on disk.

```ts
interface Job {
  title: string;                    // "blits vocabulary"
  name: string;                     // what is being named: "blits"; the page's headline
  status: string;                   // "Naming open · nothing built · 2026-09-15"
  date: string;                     // ISO date
  fields: string[];                 // column order of the consistent-sets table
  roles: Role[];                    // nouns and fixed roles, display order
  verbs: Role[];                    // host verbs then operations, display order; each has `signature`
  sets: { role: string; words: Record<string, string | null> }[];   // per role, field -> word
  defaults: Record<string, string>; // role key -> word picked on load
  relations: { formula: string; gloss: string }[];
  algebra: { key: string; body: string }[];          // body is HTML
  prose: Record<string, { title: string; body: string } | null>;
  // why, relations, map, algebraIntro, sets, terms, verbs, operations, recommendation; any other key is a note
  header?: { heading?: string };    // the line under the name: "naming the undo history"; HTML
  written?: string[];               // default keys whose word is a write-in rather than a button
  diagrams?: ('map' | 'roles')[];   // which link diagrams to draw; both when absent
  important?: string[];             // pick keys the page ticks as important on load; inferred when absent
  irregular?: Record<string, [string, string, string, string]>;   // job-specific verb forms: 3sg, past, participle, -ing
  lang?: 'en';                      // morphology and UI strings; see Language
}
interface Role {
  key: string;                      // "offset"; verbs share the namespace, so a noun and a verb never share a key
  title: string;                    // "Offset"
  was?: string;                     // the incumbent, a word or a type name; verbs leave it out
  kind: 'noun' | 'fixed' | 'verb' | 'operation';
  pos?: 'noun' | 'adjective';        // noun roles only; guessed from the key when absent
  description: string;              // plain-English row label: "emitted value"
  gloss: { lead: string; items: string[] };   // one lead line, then bullets; HTML allowed
  links?: { rel: string; to: string }[];       // relations to other roles, shown under the lead; see relations.md
  illustration?: { src: string; alt: string; caption?: string };   // a picture under the lead; see Illustrations
  groups?: { field: string; words: { word: string; star: boolean }[] }[];   // absent on fixed
  signature?: string;               // verbs and operations: "mix.add(track)", "join(a, b)"
}
```

Prose fields are HTML with three inline marks the generator understands, and the export already
uses them:

- `\word` keeps a word as English: `slam fills position and \scale`.
- `word@v` forces the verb reading where a word is both a noun and a verb role: `samples@v to rest`.
  The conjugated form is what appears; the generator detects the form from the spelling.
- `word@n` forces the noun reading. Unused so far.

The `relations`, `map` and `algebraIntro` prose bodies place their blocks with the literal tokens
`<?relations?>`, `<?map?>` and `<?algebra?>`; without one the block follows the body.

Everything else is wrapped automatically by the same walker the page runs. Generating the page
and running the walker share one word list, so the two cannot disagree.

### Illustrations

A role or verb can carry a picture, shown under its gloss lead. `src` is a path relative to the job
file: svg, png, jpg, jpeg, webp or gif. `alt` is required, and `caption` is HTML with the same marks
as prose. The build embeds the file, so the page stays one file.

An SVG goes in as markup, and the walker reads its `<text>` the way it reads prose: a label spelled
as a role's incumbent rewrites itself with the pick, and `\word` and `word@v` work inside it. A
label doesn't resize the shape around it, so anchor labels with `text-anchor="middle"` and leave
room for a longer word. Give the SVG a `viewBox` so it scales to the column; draw with
`currentColor` so it follows the theme. Its ids are prefixed with the role key, so two
illustrations can't collide. `examples/img/history.svg` is one.

Two things the export does not carry, by design. The reader's picks live in the browser (and in
`<job>.picks.json` beside the job when served), not in the job. And the word `sample` is both a noun key and a verb key; the page keeps them apart by
walking only the noun and marking every verb use by hand, which is what `@v` is for.

## Shape of the tool

Zero-dependency Node, ESM; `playwright-core` is a dev dependency for the page tests only.

```
semanticore build <job.json> [-o <page.html>]     validate, then write one self-contained page
semanticore check <job.json>                      validate only
semanticore serve <job.json> [--port 4870] [--model sonnet] [--config-dir <dir>]
semanticore new <title> <key>... [-o job.json]    scaffold; verbs as v-<key>
```

`build` validates the job (a math group, no duplicates, every default among its role's words or
listed in `written`, every set entry naming a real role, every `@v`/`@n` naming a real form; a
candidate equal to a key only warns) and emits one HTML file with its
CSS and script inside, so it can be committed into the consuming repo and opened from disk.

- `src/validate.js` — the rules above. `src/marks.js` — the inline marks.
- `src/render.js` — Job to HTML. `src/page.css`, `src/page.js` — lifted from the blits sheet;
  `src/tokens.css` — the color tokens, shared with the project site.
- `src/layout.js` — the diagram layout: ranks, rows and boxes; `src/route.js` — its arrows and labels; `src/curves.js` — the path math. `src/diagram.js`, `src/diagram.css` — the link diagrams (see *Diagrams*).
  `scripts/diagram-shots.mjs` screenshots each example's diagrams into `out/shots/`, replacing the last set.
- `src/lang/en.js` — English morphology and UI strings (see *Language*).
- `src/serve.js` — the local server.
- `src/chat.js` — the chat about one job: its transcript, and the one turn that may be running.
- `src/claude.js` — one `claude -p` run and its events.
- `src/edits.js` — tells the agent's edits to the job from anyone else's.
- `src/prompt.js` — what the agent is told.
- `skills/semanticore-scan/` — the Claude Code skill that starts a job from a codebase: it scans,
  proposes roles in two passes, takes "what about X?" until the list is right, then writes a job
  that passes `check`. Link the directory into a harness's `skills/` to use it.
  `words.mjs` beside it counts the types a codebase declares and the words it leans on, in code and prose.

### Page additions beyond the blits sheet

- **Undo and redo.** Buttons at the top of the nav, and ⌘Z / ⇧⌘Z (Ctrl on other systems) outside
  text fields. Every pick, keep, write-in (coalesced per focus), reset, clear and snapshot restore
  is one step. Undoing scrolls to what changed and flashes it: the role's block when one role
  changed, the picks table with each changed row flashed when several did.
- **Settled.** A fifth state after chosen, kept and written in: the **settle** button beside a
  role's heading locks its pick in. The role's other words dim and ignore clicks, its write-in is
  disabled, and reset and clear leave it alone. Pressing
  the button again releases it. Settling a recommended word makes it chosen. Locking is an undo
  step and is saved in snapshots; the chat agent sees settled picks and is told not to reopen
  them. "Settle" is the incumbent; `examples/semanticore.json` has it up for naming.
- **Informal.** A checkbox beside each role's heading: "this is what I would call it, but it does not
  need a formal definition". The word shows in italic with a dashed underline and no box, in every
  state. Independent of the pick; reset and clear leave it alone.
- **Important.** A checkbox beside informal for the roles the design rests on: bold in the nav, the
  heading, the picks table and the prose. The job can list them (`important: string[]`, pick keys);
  otherwise the generator suggests the top quarter of roles by how often the job's own prose
  mentions them. The reader's ticks replace the suggestion once stored.
- **Stars.** The job's stars are hollow (☆). Point at a word and press f to give it the reader's own
  filled star (★), f again to remove it. Reader stars are undoable, in snapshots, and sent to the chat agent
  as words the reader likes.
- **Crossed off.** Point at a candidate and press x (dimmed, struck through, ignores plain
  clicks; crossing off the current pick unpicks it); x again restores it. Rejections are
  kept after the word leaves the list. When served, every chat turn carries them: the agent names
  what they have in common, replaces the ones still listed with candidates that follow the
  lesson, and never adds a rejected word back. An **update** button beside **ask** sends one message that replaces every crossed-off word, then reviews the picks, notes, important roles, parts of speech and conflicts and suggests changes, adding words to lists where they belong.
- **Conflicts.** Two roles of one kind (noun and noun, verb and verb) reading as the same word, by
  pick or incumbent, get a ⚠ in the sidebar with a tooltip naming the other role, and a "same word
  as …" note in the heading row. A noun and a verb may share a word. The chat agent sees them.
- **Noun or adjective.** A toggle in each noun role's heading row. An adjective role (a state such
  as kept or chosen) is never pluralized. A role starts as an adjective when its key reads as a
  past participle, unless the job sets `pos`. The chat agent keeps candidates to the role's part of
  speech.
- **Notes.** A text box to the right of each word bank, saved like picks, one undo step per visit.
  The chat agent reads them as instructions for that role.
- **Definitions on hover.** Pointing at or focusing a link to a role, verb or fixed term shows its
  current word and the first paragraph of its definition, in the current picks. Not shown inside the
  term's own block, in the sidebar, or on a device without hover.
- **Find.** `/` outside a text field, then the start of a role's current word, scrolls to that role
  and flashes it. Escape, Enter or a two-second pause ends it.
- **Settled roles lose their border** everywhere but keep their color.
- **Snapshots.** Under *Your set*: name the current set and save it; restore is itself undoable.
  Kept in `localStorage` beside the picks.
- **Build stamp.** The page ends with `semanticore build <hash>`, a hash of the job and the page
  code, so the tester and the reader can tell whether they are looking at the same page.

### Serve and chat

`serve` renders the page in memory, rebuilds when the job file changes and reloads open pages over
server-sent events (scroll position kept), and saves the picks to `<job>.picks.json` beside the job
so they leave the browser and the agent can see them. The file is the truth: a page loads its picks
from it, posts only the roles a change touched, and takes every other tab's changes as they land.
Undo reverts only the roles of its own step. A page finding no file seeds it with its own picks. A change the server has not
confirmed stays in the browser, says so in the chat panel, and goes again when the server answers,
across a reload too. A tab built from other code than the server's reloads itself.

One server owns a job. `serve` holds `<job>.serve.lock` beside it while it runs, and a second `serve` on
the same job exits naming the first one's process and port. A lock left by a crash is taken over.

When served, an **ask** button opens a chat panel, and each role heading gets an **ask** link that
prefixes the message with `@<role>`, which adds that role's candidates to the prompt. Each message
runs `claude -p` in the job's directory:

- It uses the Claude Code login of the server's environment, so it spends subscription usage and
  not API credit. `--config-dir` sets `CLAUDE_CONFIG_DIR` to pick the account.
- It stays cheap: `--setting-sources project` skips user hooks and plugins, `--strict-mcp-config`
  loads no MCP servers, the tools are Read, Grep and Edit, and Edit is allowed only on the job
  file. The first call costs about 15k tokens of context, cached after. `--model` picks the model
  (`sonnet` by default; `haiku` is enough for "what about X?").
- The session resumes across messages until **new** is pressed.
- The transcript, session id and token counts persist in `<job>.chat.json` beside the job; **new**
  clears all three. Token counts (runs, fresh input, cache write, cache read, output) come from
  each run's result event and show under the sidebar while served.
- **add role**, at the foot of the sidebar, opens a dialog for a description; the agent adds a
  complete role (key, gloss, part of speech, twenty candidates, a sets row) and the page scrolls to
  it after the rebuild.
- Anything that goes wrong (the job failing to build, a chat run erroring, a script error on the
  page) lands in the chat as an error, which opens the panel, with a button that hands the error to
  the agent. Build and run errors persist with the transcript.
- If the agent's edit leaves the job invalid, the server sends it the errors and asks for a fix, up
  to twice, and rebuilds once the turn ends.
- A message's turn stops after 10 minutes or 200,000 characters of output, its fixes included, or when
  you press **Stop**. What it already changed in the job stays.
- If the job file was changed by anything else during a turn, a note under the answer says so.

The system prompt carries the "what about X?" answer shape and the job rules from this file.

### Language

Everything English lives in `src/lang/en.js` behind one interface: `conjugate`, `forms`,
`formOf`, `plural`, `nounForms`, `article`, the article regex, and the UI strings. The function is
serialized into the page, so it must be self-contained. A job names its module with `lang`. No
other language is planned; the seam exists so that one would be a new file and a registry entry
in `src/validate.js`, not a rewrite. What would not carry over as is: the walker's `\b` word
boundaries and lowercase matching (wrong for scripts without case or spaces), noun inflection
beyond one plural (languages with case or gender), and article agreement that looks at the
following word only.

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

## What the first run taught

From the blits job (2026-09-15 to 19); the patterns recur.

- **Expect a pass for each kind of role.** Roles were found in the ten obvious nouns; then eight unnamed
  ones read out of the design doc (host, rest, weight, sample, contribution, context, period,
  group); then the verbs; then the operations the channels declare (join, scale, lerp, fold), which
  had been written in the algebra all along without a list.
- **A gloss that had to be read cold was fixed the same way every time**: a lead sentence a person
  could say aloud, then a short list, with an example that names real pieces. A single paragraph
  carrying four ideas was the failure every time.
- **The value set of a role depends on which function you are holding.** Facing the curves the
  table is their range; facing the channel operations it is their domain. The maintainer flipped between the
  two readings twice and both were right. `space` takes no side.
- **A channel is one name and one rule, not one axis.** Position is a triple under one rule.
  `factor` (of a product) is exact where `axis` and `dimension` are exact only for scalars.
- **Only one of the four operations is an operation.** join is binary on the set; scale is an
  action of [0,1] on it; lerp is a family indexed by u, and derivable from the other two wherever
  the channel adds; fold is join iterated. The everyday word covers all four and the strict
  account lives in the algebra section, which is the right split.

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
- The thing being named is a **role**: one concept in the design that needs a name, verbs included.
  "Concept" was the naming job's recommendation and was turned down; the UI, the docs and the job
  file all say role.
- Diagrams draw only the links the job already declares, nothing inferred, and are laid out at build
  time (ranked rows, no layout library). Both kinds are on by default until the maintainer says which pages want
  which (2026-10-20).
- Automatic linking of roles is worth building only as suggestions the reader accepts or crosses off, never
  written straight into the job, and without the separate check pass, which changed almost nothing. Not
  built.
- The long list of relations survives as synonyms and marginal cases; the relation set grows by adding from
  the candidates, not by starting over.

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
- **Whether picks leave the browser when not served.** `serve` writes them beside the job; a
  "copy set" button for the `file://` case is still cheap and not yet asked for.
- **Semanticore's own vocabulary.** Run the process on it with `serve examples/semanticore.json`: its roles
  include incumbent, recommended, chosen, kept, the words that cost an hour on blits. An agent drafted the
  job and no person has read it.
- **Should *fulfills / fulfilled by* replace *role of*?** Recommended as one relation, on classification
  (not dependence: neither end needs the other). Waiting on the maintainer.
- **A lineage axis for relations** (derived from, fork of, supersedes, overrides), with agency inside
  dependence. Suggested by the clustering (`research/relations/matrix/analyze.py`), and tentative: it rests
  on first-pass scores and the clusters are weak. Waiting on the maintainer.
- **Does Typora render the Mermaid Venn diagrams** inside the HTML table in `relations.md`'s contrast
  section? The fallback is pre-rendered SVGs.

## Backlog

- **Relations:** when the maintainer has edited the sheet, rerun `research/relations/matrix/analyze.py` and
  `publish_groups.py` and report what moved; settle the open questions above; then sync the page's `added`
  collection and republish the artifact (see `research/relations/README.md`, "Outside the repo").
- **Try the onboarding skill** (`skills/semanticore-scan/`, built 2026-10-24) on a real codebase with the
  maintainer, and fold what it gets wrong back into the skill.
- **Chat is verified only on haiku**, from curl and headless Chromium: one "what about X?" edit (stagehand
  onto tern's worker list, swapping out a weak word) landed valid and rebuilt the page. Not yet tried:
  sonnet, a long session, an edit that fails validation and triggers the repair turn.
- **Semanticore's own map** keeps its middle rows busy, and the tighter rows crowd a few labels.

From the feature list of 2026-09-16, what is not built yet:

- **Automatic term classes.** Kinds exist (noun, fixed, verb, operation); nothing yet suggests
  which kind a role is from how the prose and code use it.
- **Part-of-speech bleed.** One word serves as more than one part of speech, and the ambiguity
  runs further than adjective/noun. In "Accepting a recommended word makes it assigned first",
  *assigned* reads as an adjective (a state) and as a verb (an action), and the sentence can't
  say which. The kinds need a way to catch and rule on this.
- **Iterating on source fields**: asking the agent for a whole new field's column across every role,
  and tracking which fields have been tried.
- **Synonyms as a first-class mark.** A role can have one pick and other words that name the same
  thing, such as blits's `projection` with `image` beside it. Today a synonym shows only when a role
  is both informal and settled, as its other starred words. Wanted: mark any candidate or write-in
  as a synonym of the pick on any role, show them beside it in the section and the reader's set,
  and let the page's prose accept either word when it substitutes.

## Tests

`npm test` runs `test/*.test.js`: the validation cases below, the English morphology, and three
page tests in headless Chromium against pages opened from `file://`. The page tests skip when
`playwright-core` is not installed.


- Validation: a duplicate within a role fails; a
  candidate equal to a role key warns; a default absent from its role's words fails
  unless flagged; a `@v` mark on a non-verb fails; an illustration with a missing file, no alt
  text or an unsupported type fails.
- Diagrams: no two boxes overlap, a whole sits above its parts, the map fits the column, and the
  same job lays out the same way every time, for every example; links sharing a target and a
  relation draw one label; `diagrams` adds and removes each kind. In the browser,
  a pick relabels the boxes, a long write-in squeezes to fit, and a box links to its role.
- Generation: the output is a single file with no external `<script src>`, opens from `file://`,
  and contains one anchor per role word occurrence outside the exclusions.
- In a headless browser, against the generated page: picking substitutes the heading, gloss,
  relations, algebra label and picks-table row; a plural and a capitalized occurrence inflect;
  each conjugation form substitutes correctly for a regular and an irregular candidate; `a` before a
  vowel-initial pick becomes `an`; a `\word` mark is untouched; a recommended pick has no border until clicked and a white inner border after; a kept incumbent boxes in the text color; reset and clear behave;
  a seeded stale pick is dropped on load and a seeded write-in survives; no nested anchors; no
  console errors. Hovering a role link shows its definition in the current pick; an SVG
  illustration's labels follow the picks.
- Serve: the page rebuilds when the job or an illustration is written in place or replaced by rename.

## Where things are

- This repo: `~/src/semanticore`, `main`, public remote `git@github.com:orochi235/semanticore.git`,
  personal identity, MIT license.
- The worked example: `reference/2026-09-15-vocabulary.html` here, and its export
  `reference/2026-09-15-vocabulary.json`, copied from
  `~/src/blits/docs/2026-09-15-vocabulary.html`. blits is the live copy and may move on; this one
  is frozen as the reference the spec describes. The schema draft it reads with stays in blits.
- The project site: `site/`. `npm run site` builds it into `site/dist/` (gitignored, deleted
  and rebuilt every time); `npm run site -- --serve` also previews it at http://localhost:4871.
  `site/build.js` wraps the fragments in `site/pages/` in one template and renders
  `examples/queue.json` as the live example; `site/shoot.js` retakes `site/img/example.png`.
  `.github/workflows/site.yml` deploys it to GitHub Pages at https://michaelbaker.tech/semanticore/
  on every push to `main` that touches the site, the renderer or the examples.
- The decisions above that are in no file were made in conversation on 2026-09-15 and are
  recorded here so they have a home.
