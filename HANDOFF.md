# Handoff — semanticore, 2026-09-19, updated 2026-10-20

**For:** the session that builds semanticore, or the next one that runs the naming process on a
new subject. **Answers:** what state the repos are in, what the first run of the process taught
that the spec does not say, and what to do next. The spec itself is `README.md`; do not restate it.

## The method, as it actually ran

- **Roles were found in two passes and then a third.** The ten obvious nouns; then eight unnamed
  ones read out of the design doc (host, rest, weight, sample, contribution, context, period,
  group); then the verbs; then the operations the channels declare (join, scale, lerp, fold),
  which had been written in the algebra all along without a list. Expect a pass for each *kind*.
- **Glosses that had to be read cold were fixed the same way every time**: a lead sentence a person
  could say aloud, then a short list, with an example that names real pieces. A single paragraph
  carrying four ideas was the failure every time.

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

## Relations between roles (2026-09-18 and 19)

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

## Link diagrams (2026-10-20)

**Decided in conversation:** draw only the links the job already declares, nothing inferred; build
both kinds and let the job's `diagrams` field choose, with the default left at both until Mike says
which pages want which; lay out at build time (ranked rows, no layout library).

**Open:** in semanticore's own map the middle rows stay busy, and the tighter rows crowd a few labels.

## Next

1. **Relations:** when Mike has edited the sheet, rerun `research/relations/matrix/analyze.py` and
   `publish_groups.py` and report what moved; settle the open questions above; then sync
   the page's `added` collection and republish the artifact from `research/relations/page/build.py`.
2. **Run the process on semanticore's own vocabulary** with `serve examples/semanticore.json`: its
   roles include incumbent, recommended, chosen, kept, the words that cost an hour on blits. The
   job was drafted by an agent and has not been read by a person.
3. **Onboarding skill** (`skills/semanticore-scan/`, built 2026-10-24, linked into `~/.claude-msb/skills`): run it on a real codebase with the maintainer and fold what it gets wrong back into the skill.
4. **Chat is verified only on haiku, from curl and headless Chromium.** One "what about X?" edit
   (stagehand onto tern's worker list, swapping out a weak word) landed valid and rebuilt the page.
   Not yet tried: sonnet, a long session, an edit that fails validation and triggers the repair turn.

## Loose ends

- `was` on verb roles holds the signature, duplicating `signature`; the generator shows the
  signature beside a verb and the bare key in the picks table, so `was` on verbs is unused.
