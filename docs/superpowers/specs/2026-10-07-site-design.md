# Project site — design

**Status: designed 2026-10-07, not built.** Delete this file once the site lands; anything durable
moves into the README's "Where things are".

**For:** whoever builds the site. **Answers:** what pages it has, how it is built, and how it is
checked.

## Goal

A homepage and docs for semanticore, written for someone who has never heard of it, plus one
live naming page to try. Built locally into a static directory; nothing is deployed until Mike
decides to publish (GitHub Pages can serve the output as-is).

## Pages

| Path | Content |
|---|---|
| `index.html` | Tagline "Spend less time naming things, and more time worrying about cache invalidation." (Karlton's "two hard things" line), one paragraph on what semanticore does, a screenshot of a naming page, a link to the live example, quick start (`npm install`, `semanticore build`), links to the docs |
| `docs/process.html` | How a vocabulary gets chosen: roles, candidates, consistent sets, recommendation, relations, verbs. Rewritten for strangers from the README's "The process" |
| `docs/page.html` | Using a naming page: layout, picking, substitution, persistence, accents |
| `docs/cli.html` | `build`, `check`, `serve`, `new`, and the `job.json` format |
| `example/index.html` | The page built from `examples/queue.json`, with a banner saying chat needs `semanticore serve` |

The README is a build spec, not user docs: only "Why this exists", "The process", "The page" and
the CLI usage carry over, and they are rewritten rather than copied.

## Look

The site uses the color tokens from `src/page.css` so it reads as the same product. Light and
dark themes, usable at phone width.

## Build

- Sources in `site/`: one shared template (head, nav) as a function in `site/build.js`, page
  bodies as HTML fragments.
- `npm run site` runs `site/build.js`: deletes `site/dist/`, renders every page through the
  template, and builds the example page from `examples/queue.json` with the existing renderer.
- `site/dist/` is gitignored and wiped on every build, which is what keeps it bounded.
- `npm run site -- --serve` starts a small Node static server on `::`, port 4871, for preview.

## Testing

- A `node:test` file builds into a scratch directory and asserts that every internal `href`/`src`
  resolves to a built file and that the example page exists. The scratch directory is removed
  after the test.
- Headless screenshots of each page, posted to the wall, for visual review.

## Out of scope

Deploying, search, a docs generator, more than one example page.
