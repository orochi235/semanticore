---
name: semanticore-scan
description: Use when starting a naming job on a codebase with semanticore — "name the roles in this repo", "start a semanticore job here", "scan this codebase for semanticore", "what should we call things in this project". Reads the code and docs, proposes the roles with the user, then writes a job file that passes `semanticore check`, ready for `semanticore serve`.
---

# Start a semanticore job from a codebase

You are in the codebase being named. The output is one job file in this repository, valid, with a
first pass at everything, which the user then works through in `semanticore serve`.

## 0. Find semanticore

This skill is a link into the semanticore repository. Find the repository's absolute path once:

```sh
dirname "$(dirname "$(dirname "$(readlink -f "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/skills/semanticore-scan/SKILL.md")")")"
```

Shell variables do not survive between commands, so write that path out in full wherever `$SC`
appears below.

Before writing anything, read in `$SC/README.md` the sections *The process* (roles, candidates,
sets, recommendation, relations, verbs) and *Data* (the job shape), and skim
`$SC/examples/queue.json` as a complete job. Those are the rules; this skill does not restate them.
Link names come from `$SC/relations.md`.

## 1. Scan

- Read the README, any design docs, and the module that holds the core types.
- Run `node "$SC/skills/semanticore-scan/words.mjs" . --top 60`. It prints the type names the code
  declares and the words most files lean on, counted separately in code and in prose (comments
  count as prose). A word high in both columns with no type of its own is a candidate for an unnamed
  role.
- List the public methods a caller uses: these are the verb roles. Methods the design runs on its
  own data and a caller never calls are operations.

## 2. Propose roles, in two passes

Show the user one table per pass, with columns for key, kind, incumbent (the word the role has
today, the type name, or `—`), a one-line gloss a person could say aloud, and where you found it
(file and symbol, or the words.mjs line).

1. **The obvious roles:** the declared types and the verbs a caller types.
2. **The unnamed ones:** concepts the code and prose lean on without naming them: a value every
   function threads through, the result of combining two things, the thing a lock protects. On blits
   these were the roles that mattered most.

Then stop and let the user respond. Do not write the job yet.

## 3. "What about X?"

The user will propose words and roles. Answer each in the same shape: where it fits, what it gets
right, what it costs, then add it to the table. Refuse nothing. A word offered for one role often
belongs to another: say "no, but here". When a word fits one role from some field, check that
field for the other roles before answering. Reprint the table when it changes. Move on only when the
user says the list is right.

## 4. Write the job

1. Pick the path: `docs/naming/<name>.json` unless the user names another.
2. Scaffold: `node "$SC/bin/semanticore.js" new "<name> vocabulary" <key>... v-<verb>... -o <path>`.
3. Fill each role in place: `title`, `was`, `description` (a short row label), `gloss` (a lead line
   and a few items), `links` to other roles, and for verbs a real `signature` from the code
   (`queue.push(job)`) with `kind` set to `verb` or `operation`.
4. Candidates: about twenty per role, grouped by the fields that already have a word for this job,
   not synonyms. Every role has a `math` group; star two to four per role; keep the obviously wrong
   entries; leave out the incumbent. Use the same fields across roles, since they become the
   consistent-sets columns.
5. `fields`, `sets` (per role, the word each field uses), `defaults` (the set you would recommend),
   and `relations` (one formula per role, `job = id + payload`, each with a gloss).
6. `prose.why` (why the current names are what they are) and `prose.recommendation` (which set you
   would take, and why). Leave `algebra` empty unless the design has real structure to state.
7. Run `node "$SC/bin/semanticore.js" check <path>` and fix every error. Read the warnings: a
   candidate that is another role's key is sometimes meant, never by accident.

Grep the prose for every form of every role key after writing it. Plain-English uses of a role word
get `\word`; a word that is both a noun and a verb role gets `word@n` or `word@v`.

## 5. Hand off

Tell the user the path and the command to run, and do not start it yourself, since it is a
long-running server:

```sh
node "$SC/bin/semanticore.js" serve <path>
```

Commit the job file in this repository if its usual rules allow it.
