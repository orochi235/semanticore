# Handoff — semanticore, 2026-09-19

**For:** the session that builds semanticore, or the next one that runs the naming process on a
new subject. **Answers:** what state the repos are in, what the first run of the process taught
that the spec does not say, and what to do next. The spec itself is `README.md`; do not restate it.

## Where things are

- **semanticore** (`~/src/semanticore`, `main`, private remote `orochi235/semanticore`, pushed;
  on the onto fleet): v1 built 2026-09-16 — `build`, `check`, `serve` (with chat), `new`; the README's *Shape
  of the tool* describes it. `examples/` holds three mock jobs (tern, a job queue; palimpsest, an
  editor's undo history; semanticore's own vocabulary). `reference/` holds the blits sheet, its
  export and the extractor.
- **blits** (`~/src/blits`, `main`, remote `orochi235/blits`): `docs/2026-09-15-schema.html` is the effects-schema
  design, `docs/2026-09-15-vocabulary.html` is the live naming sheet, `docs/2026-09-15-vocabulary.json`
  its export, `docs/export-vocabulary.py` regenerates it. Latest commit `96a6d8c`. The sheet is
  ahead of the reference copy here whenever Mike has been picking words; re-copy before lifting.
- The blits naming is **not settled**. Mike's picks live in his browser's localStorage; the last
  ones seen were frame, dimension, image, target, curve, voice, identity, coefficient for nouns and
  play, probe, jump, wipe, shed, combine, attenuate for verbs. The schema doc still uses the
  incumbent words and gets renamed once he calls the set.

## The state model, as it finally landed

The README's "Picking" section was rewritten tonight to match this. Every word in the page is in
one of four states, and the sheet spent an hour wrong about which was which:

| state | how it got there | button | in the prose | in the sidebar |
|---|---|---|---|---|
| unpicked | nobody has touched the role | plain | muted dashed underline | plain |
| recommended | the page's default, not yet clicked | filled, no border | accent dashed underline, no box | accent color only |
| chosen | the reader clicked or wrote it | filled with a white inner border | solid accent box | solid accent box |
| kept | the reader clicked the incumbent | filled in the text color | solid box in the text color | solid box in the text color |

Two rules that were wrong for most of the evening: "a pick equal to the incumbent is not a
substitution, so no box" (it is a deliberate choice and gets the border like any other), and "a
recommended default is outlined" (the border marks *chosen*, not *recommended*). Both came from
reading Mike's word "default" as the page's recommendation when he meant the incumbent.

## Words that cost an hour

**"Default" means two things and the sheet must never use it bare.** Mike says *default* for the
word a role has today, the incumbent. The sheet used *default* for the word the page recommends
and picks on load. Every instruction about "chosen defaults" was heard as the wrong one, four fixes
went in the wrong direction, and the right one took a screenshot and a shouted sentence. In
semanticore's own vocabulary: **incumbent** (the `was` word), **recommended** (the page's pick on
load), **chosen** (the reader clicked or wrote it), **kept** (the reader chose the incumbent).
Name these in the UI and the spec before the first job runs.

Other words that needed a second definition once the first was read cold: *offset* ("partial
record" meant nothing until it said which slots and who decides), *handle* (needed the scenario:
you added a flicker, now you want *that* one to stop), *sample* against *frame* (a frame is the
moment, a sample is one cell of it; `frame` had to come off the sample list), *contribution*
against *weight* (influence is the knob, contribution is what gets through it). The fix each time
was the same: a lead sentence a person could say aloud, then a short list, with an example that
names real pieces. A single paragraph carrying four ideas was the failure every time.

## The method, as it actually ran

The process in the README is right in outline. What it looked like in practice:

- **The work is the loop "what about X?"** Mike proposed a word every few minutes: voice, force,
  domain, range, axes, gamut, remit, persona, impact, influence, volume, dimension, factor,
  feature, pose, position, movement, sequence, phase, theta. Every one got the same answer shape:
  where it fits, what it gets right, its costs, and then it went on the list, starred or not.
  Nothing proposed was refused. The list is the record of the argument; the chat is not.
- **Half the proposals belonged to a different role than the one asked about.** Position and pose
  were asked for offset and belong to sample. Dimension was asked for table and belongs to channel.
  Movement was asked for offset and belongs to a sequence role the schema does not have yet.
  Phase was asked for signal and is the normalized time. Answering "no, but here" is the job.
- **Whole columns arrived from single questions.** "Where does feature fit?" produced the learning
  column; "what about force?" produced the physics column; "domain is the set the operations act
  on" produced the algebra column. When a word fits one role from a field, check the field for the
  other roles before answering.
- **Roles were found in two passes and then a third.** The ten obvious nouns; then eight unnamed
  ones read out of the design doc (host, rest, weight, sample, contribution, context, period,
  group); then the verbs; then the operations the channels declare (join, scale, lerp, fold),
  which had been written in the algebra all along without a list. Expect a pass for each *kind*.
- **Kinds matter to the machinery.** Nouns substitute by walking the page. Verbs need conjugation
  and the English uses marked. Operations are verbs a host never calls. A fixed role has a gloss
  and no picker. `phase` was fixed by Mike's decision, with the klieg rename cost recorded in its
  gloss.

## Findings about the subject worth carrying to any job

These are about blits but the pattern recurs.

- **The value set of a role depends on which function you are holding.** Facing the curves the
  table is their range; facing the channel operations it is their domain. Mike flipped between the
  two readings twice and both were right. `space` takes no side.
- **A channel is one name and one rule, not one axis.** Position is a triple under one rule.
  `factor` (of a product) is exact where `axis` and `dimension` are exact only for scalars.
- **Only one of the four operations is an operation.** join is binary on the set; scale is an
  action of [0,1] on it; lerp is a family indexed by u, and derivable from the other two wherever
  the channel adds; fold is join iterated. The everyday word covers all four and the strict
  account lives in the algebra section, which is the right split.
- **A role that is both a noun and a verb is the hard case.** `sample` is the resolved record and
  the method that reads it. The walker can only take one; the other is marked by hand. The
  confusion this caused was misdiagnosed twice (as a stale pick, then as a cache) before the real
  cause showed: the verb's sidebar entry was plain text, so the noun walker claimed it.

## Traps met tonight, beyond the README's list

- **Every rewrite of prose reintroduces English uses of role words.** "triples add", "position and
  scale", "a blend of the two" all appeared in glosses written to be clearer. Grep every form of
  every role word after any prose change; the page has no way to know.
- **Irregular plurals.** `axis` became "axises" in a heading. A small table fixes it; expect more
  as roles change.
- **Old picks without provenance.** Picks stored before the page tracked *chosen* rendered as
  recommended. Rule now: any stored pick that is not the recommended word was chosen.
- **A scrolling sidebar clips what hangs outside it.** The nav marker was drawn for an hour where
  `overflow-y: auto` hid it. Put indicators inside the box.
- **The tester and the reader see different pages.** Every fix was verified in headless Chromium
  against a cache-busted URL and reported as working; Mike was looking at a `file://` load that
  needed a hard reload, in dark mode, with his own localStorage. Three "I still don't see it"
  rounds were partly that. A generated page should show a build stamp so the two can compare.

## Decided tonight, in no file but this one

- The tool is a repo, not a skill, and its name is semanticore. `red-yarn` and `rimuru` were
  considered and passed over; the reasons are in the README's opening.
- Where a blits name collides with a klieg name, klieg renames, provided blits earns it. This
  is also in the harness memory.
- Exactly 20 alternatives per role, plus the incumbent on its own keep row; every role has a math
  group; a candidate equal to a role key is a warning, not a failure. The extractor exits non-zero on 20-violations.
- Verbs substitute page-wide with conjugation; nouns amber, verbs and operations lime.
- Both tables lead with the reader's pick, and the sets table also marks the pick in the field
  column it came from.

## Relations between roles (2026-09-18 and 19)

A role can declare typed links to other roles; the page shows them under the gloss lead. Twenty-four
relations on nine axes; the list,
its nine axes and the open cases are in `relations.md`; the code is `src/relations.js`, checked by
`test/relations.test.js`. The research behind it is in `research/relations/` (its README says what
each script does).

**Outside the repo:**

- *Relation Axes* artifact, https://claude.ai/artifact/XrKwxmk9xh1yhSn8hgG5rw — the core set plus
  the long-list candidates, with an add button that saves to the page's db collection `added`. It
  is stale: it still shows *overrides* under contrast and *has part*, and has no Venn diagrams.
  Read `added` with ArtifactData before republishing, and fold what Mike added into
  `src/relations.js` and `relations.md` when he asks.
- *Relation Matrix* sheet in Mike's personal Drive,
  https://docs.google.com/spreadsheets/d/1B0gbeTMIm3NKRPboWlabwhmHkIHZGmnxXSKm5S6LTdY/edit — 91
  relations × 23 qualities in words (matrix tab, the one to edit), the same as 0..1 by formula
  (numeric), plus features, groups and about tabs. The sheet is now the source of truth for the
  scores: `matrix/push.py` rebuilds the tabs from the first-pass scores and would overwrite his
  edits.
- Sheets access goes through gcloud, not an MCP server: Mike's personal account is signed in with
  `--enable-gdrive-access`, and the Sheets API is enabled in his personal project
  `coral-gate-277601`. The application-default credentials and gcloud's default project are his
  work ones and were deliberately left alone. See the research README for the environment
  variables.

**Decided in conversation, not in code:**

- Automatic linking is worth building only as suggestions the reader accepts or crosses off, never
  written straight into the job, and without the separate check pass, which changed almost
  nothing. Not built.
- The long list survives as synonyms and marginal cases; the relation set grows by adding from the
  candidates, not by starting over.

**Open, each waiting on Mike:**

- *fulfills*: I recommended one relation, fulfills / fulfilled by, replacing *role of*, on classification
  (not dependence: neither end needs the other). He has not answered.
- The clustering (`matrix/analyze.py`, groups tab) suggested a lineage axis (derived from, fork of,
  supersedes, overrides) and put agency inside dependence. Tentative: it rests on first-pass scores
  and the clusters are weak.
- Whether Typora renders the Mermaid Venn diagrams inside the HTML table in `relations.md`'s
  contrast section. The fallback is pre-rendered SVGs.

## Next

0. **FIX THE STATUS OUTLINE. FIRST. BEFORE ANYTHING ELSE. Stop fucking around.** The whole page
   exists so an unsettled word looks unsettled, and it doesn't: roles added after the first batch
   render as bare text, so `page.css`'s "an unsettled term is always outlined" rule never matches
   them. On the blits sheet (2026-10-07) `fitreport` and the `hint*` roles had **no pick at all**
   and looked exactly like the 59 settled words around them, so Mike missed six of them for a
   release. Their headings also show the job's `title` rather than the live pick (`fitfail` reads
   "fallback" while its pick is `spill`), so the page names a different word than the one chosen.

   ```
   table      <h3><a class="r sub locked" data-r="table">kit</a></h3>   tracked, rules apply
   fitfail    <h3>fallback</h3>                                         bare: no outline, stale word
   fitreport  <h3>fitted</h3>   nav: <a href="#t-fitreport">fitted</a>  bare
   ```

   Done means: every role's heading and nav entry is a tracked `.r`/`.vb` showing its current pick,
   unpicked ones dashed, chosen ones solid, settled ones plain; and a test that renders a job, adds
   a role, and fails if any role's heading or nav entry is bare. Not another CSS patch over the
   symptom.

1. **Relations:** when Mike has edited the sheet, rerun `matrix/analyze.py` and
   `matrix/publish_groups.py` and report what moved; settle the open questions above; then sync
   the page's `added` collection and republish the artifact from `page/build.py`.
2. **Run the process on semanticore's own vocabulary** with `serve examples/semanticore.json`: its
   roles include incumbent, recommended, chosen, kept, the words that cost an hour on blits. The
   job was drafted by an agent and has not been read by a person.
3. **Freeze the blits vocabulary** when it is called: rename through the schema draft, regenerate
   the export, copy to `reference/`, record the set in blits's handoff.
4. **Backlog** in the README: the onboarding skill first, since it is how a new job gets written.
5. **Chat is verified only on haiku, from curl and headless Chromium.** One "what about X?" edit
   (stagehand onto tern's worker list, swapping out a weak word) landed valid and rebuilt the page.
   Not yet tried: sonnet, a long session, an edit that fails validation and triggers the repair turn.

## Loose ends

- Mike's picks exist only in his browser. A "copy set" export was discussed and not built.
- The schema draft (`blits/docs/2026-09-15-schema.html`) still speaks in the incumbent words and
  says "table"; it is the document the rename lands on.
- `was` on verb roles holds the signature, duplicating `signature`; the generator shows the
  signature beside a verb and the bare key in the picks table, so `was` on verbs is unused.
