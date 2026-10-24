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
for d in "$CLAUDE_CONFIG_DIR" ~/.claude ~/.claude-*; do f="$d/skills/semanticore-scan/SKILL.md"
  [ -n "$d" ] && [ -e "$f" ] && { dirname "$(dirname "$(dirname "$(readlink -f "$f")")")"; break; }; done
```

If it prints nothing, the skill is not linked where this harness can see it: stop and ask the user
where semanticore is. Shell variables do not survive between commands, so write the path out in
full wherever `$SC` appears below.

Before writing anything, read in `$SC/README.md` the sections *The process* (roles, candidates,
sets, recommendation, relations, verbs) and *Data* (the job shape). Those are the rules; this skill
does not restate them. Link names come from `$SC/relations.md`. For a complete role to copy the
shape of, print one from an example rather than reading the whole file:
`jq 'first(.roles[] | select(.groups)), .verbs[0], .sets[0], .relations[0], .defaults' "$SC/examples/queue.json"`.

## 1. Scan

- Read the README, then the design docs by their headings first: read whole only the sections that
  define the core things, since a design doc can run to a thousand lines. Then read the module that
  holds the core types.
- Run `node "$SC/skills/semanticore-scan/words.mjs" . --top 60`. It prints the types the codebase
  declares, ranked by how many files use them, and the words most files lean on, counted
  separately in code and in prose (comments count as prose, and plurals fold into the singular). A
  word high in both columns with no type of its own is a candidate for an unnamed role, and two
  words with the same job (a type name in code, another word in prose) are a naming split worth
  showing the user.
- List what a caller does: these are the verb roles. For a library that is its public methods; for a
  command-line tool, its subcommands; for an app, the actions its UI offers. Where a CLI and a UI
  both reach the same action, it is one verb. Things the system does on its own data that no caller
  asks for (expiry, compaction, merging) are operations.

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
   and a few items), `links` to other roles, and for verbs a real `signature` in the caller's own
   terms (`queue.push(job)`, or `transom post <file>` for a command), with `kind` set to `verb` or
   `operation`. A verb's `was` is its signature too; `new` scaffolds both as `<key>()`.
4. Candidates: twenty per role (the README's rule; `check` does not count them), grouped by the
   fields that already have a word for this job, not synonyms, and no word twice in one role. Every
   role has a `math` group; star two to four per role; keep the obviously wrong entries; leave out
   the incumbent, and where the type name and the everyday word differ (`WallItem`, called *card*
   in the docs), leave out the type name and keep the everyday word as a candidate.
5. `fields` lists the consistent-sets columns: pick four or five fields most roles have a word in.
   A role's groups may include other fields too. `sets` has one row per noun role, the word each
   column uses (verbs have no row; `check` rejects one). `defaults` is the set you would recommend,
   keyed by role key, with verbs as `v-<key>`. `relations` holds one formula per role,
   `job = id + payload`, each with a gloss.
6. `prose.why` (why the current names are what they are) and `prose.recommendation` (which set you
   would take, and why). Leave `algebra` empty unless the design has real structure to state.
7. Run `node "$SC/bin/semanticore.js" check <path>` and fix every error. Read the warnings: a
   candidate that is another role's key is sometimes meant, never by accident.

After writing, grep every string that renders for every form of every role key (plural, -s, -ed,
-ing): glosses and their items, relation glosses, and prose alike, since all of them substitute and
`check` cannot tell a role word from the same word in plain English. A noun key that is also an
everyday verb (`take`, `set`, `run`) is the usual collision. Mark each plain-English use as `\word`,
written `\\word` inside the JSON string. A word that is both a noun role and a verb role gets
`word@n` or `word@v`.

## 5. Hand off

Tell the user the path and the command to run, and do not start it yourself, since it is a
long-running server:

```sh
node "$SC/bin/semanticore.js" serve <path>
```

Commit the job file in this repository if its usual rules allow it.
