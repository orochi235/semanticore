# Relations research

Scripts behind `relations.md`: the automatic-linking eval, the Relation Axes page, and the Relation
Matrix spreadsheet (91 relations described on 23 qualities, reduced by PCA and clustering). For
whoever picks the relation set up again. Generated files go to `out/`, which git ignores.

- `long-list.md` — the 87-relation list the core in `relations.md` replaced; input to `matrix/build.py`.
- `eval/autolink.mjs <job.json> <outdir> [model]` — has `claude -p` propose links for a job and
  scores them against the job's own. `eval/rescore.mjs <job.json> <proposed.json>` rescores a
  proposal, folding long-list names into the core.
- `page/build.py` — builds the Relation Axes artifact from `page/template.html` and `page/data.json`.
- `venn/render.html` — renders the contrast Venn diagrams with Mermaid 12; open it through a local
  server.
- `matrix/` — the spreadsheet. `build.py` writes the first-pass scores to `out/matrix.json`;
  `push.py` rebuilds the matrix, numeric and features tabs from it in their original layout (A and B
  where the sheet now says subject and object; overwriting every edit made in the sheet); `counts.py` puts live counts in the header row; `analyze.py` runs PCA and clustering on
  the live numeric tab; `publish_groups.py` rebuilds the groups tab (dropping formatting added in the sheet) and writes
  `out/pca.png`; `plots.py` draws seven more views into `out/plots/`: PC1–2 and PC3–4 colored by axis, a
  biplot, a clustered heatmap, a correspondence analysis of the raw categories, MDS, and a map of which
  qualities move together.

The sheet scripts call the Sheets API through gcloud. Set `SHEETS_ACCOUNT` to the gcloud account that
owns the sheet (signed in with `gcloud auth login <account> --enable-gdrive-access`) and
`SHEETS_PROJECT` to a Cloud project with `sheets.googleapis.com` enabled. `matrix/sheet.json` holds
the spreadsheet id. The analysis scripts need numpy, scipy, scikit-learn and matplotlib:
`uv run --with numpy --with scipy --with scikit-learn --with matplotlib python matrix/analyze.py`.

## Outside the repo

- *Relation Axes* artifact, https://claude.ai/artifact/XrKwxmk9xh1yhSn8hgG5rw — the core set plus
  the long-list candidates, with an add button that saves to the page's db collection `added`. It
  is stale: it still shows *overrides* under contrast and *has part*, and has no Venn diagrams.
  Read `added` with ArtifactData before republishing, and fold what the maintainer added into
  `src/relations.js` and `relations.md` when he asks.
- *Relation Matrix* sheet in the maintainer's personal Drive,
  https://docs.google.com/spreadsheets/d/1B0gbeTMIm3NKRPboWlabwhmHkIHZGmnxXSKm5S6LTdY/edit — 91
  relations × 23 qualities in words (matrix tab, the one to edit), the same as 0..1 by formula
  (numeric), plus features, groups and about tabs. The sheet is the source of truth for the scores,
  which `matrix/push.py` would overwrite.
- Sheets access goes through gcloud, not an MCP server: the Sheets API is enabled in the maintainer's personal
  project `coral-gate-277601`. The application-default credentials and gcloud's default project are his
  work ones and were deliberately left alone.
