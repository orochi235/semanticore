# Relations between roles

A role can say how it relates to other roles in the same job: *a batch is a member of the
history*, *undo inverts redo*. The page shows these on one line under the first line of the
role's gloss. Each named role is a link, and it changes to the new word when you pick one. This
page lists the relations a job may use, and the cases where the list is still unsettled. It is for
anyone writing or reviewing a job file, or honing the list.

Only add a link when it holds from both ends. Say "a gloss describes a role" only if every role's
gloss really does. Leave the line off rather than stretch a relation to fit.

## In the job file

A role lists its links next to its `gloss`:

```json
"links": [{ "rel": "member of", "to": "history" }, { "rel": "inverts", "to": "v-redo" }]
```

`to` is the key of another role. For a verb or an operation, put `v-` in front of the key, the
same as in `defaults`. Write each link on one role only. The page also shows it on the other role,
using the second column below, and orders a role's relations by axis. `semanticore check` rejects
a relation that is not in the first column, a key that no role has, and a role that links to
itself. The list lives in `src/relations.js`; a test keeps it and this page in step.

## The relations

Twenty-four relations on nine axes. Each axis is one question you can ask about two roles, and its
relations run from one end of the possible answers to the other, so picking a link is two steps:
which question, then where on it. Most of the longer list this replaced folds into one of these as
a synonym; the rest are under *Marginal cases*.

In the example column, a plain pair comes from a job in `examples/`; an *italic* one is an
illustration. The synonyms run from everyday words to formal names: OWL, RDF and SKOS are the W3C
vocabularies for linked data; RO is the OBO Relation Ontology; BFO is Basic Formal Ontology; PROV is
the W3C provenance model; `dcterms` is Dublin Core.

### Classification: general to specific

What is it?

| relation | read from the other role | means | synonyms | example |
|---|---|---|---|---|
| **kind of** | has kind | a narrower class of the other | **subclass**, subtype, is-a, specialization, special case, variant; **superclass** and parent from the other end; hyponym, `rdfs:subClassOf` | inverse is a kind of edit |
| **instance of** | has instance | one member of a class, not a subclass | **is a**, example of, specimen; class and **type** from the other end; `rdf:type` | *Tuesday is an instance of weekday* |
| **same as** | same as | the same thing under another name | **synonym**, alias, a.k.a., shorthand for; `skos:exactMatch`, `owl:equivalentClass` | *dead-letter queue is the same as graveyard* |

### Composition: tight to loose

What is it made of, or what does it belong to? From a piece the whole cannot do without, to a thing
that merely sits inside another.

| relation | read from the other role | means | synonyms | example |
|---|---|---|---|---|
| **part of** | comprises | a piece the other is built from | **component**, piece, portion, layer, step of; **whole** from the other end; meronym, RO `part_of`, UML composition | attempt is part of job |
| **attribute of** | has attribute | a named value the other carries | **property**, field, facet, aspect, measure, unit; UML attribute | kind is an attribute of role |
| **member of** | has member | one item of a collection, or anything held inside the other without being made from it | **element of**, entry in, one of, contained in, inside, within; **collection** and **container** from the other end; `skos:member`, UML aggregation, RO `located_in` | batch is a member of history |

### Condition

What condition is it in?

| relation | read from the other role | means | synonyms | example |
|---|---|---|---|---|
| **state of** | has state | a condition the other can be in | **status**, mode, phase, stage; BFO quality | kept is a state of pick |

### Reference: exact to loose

What does it point at?

| relation | read from the other role | means | synonyms | example |
|---|---|---|---|---|
| **identifies** | identified by | picks out exactly one of the other | **key**, id, handle, names, indexes; `dcterms:identifier` | id identifies job |
| **describes** | described by | says what the other is | **definition**, explanation, documentation; `rdfs:comment`, `skos:definition` | gloss describes role |

### Dependence: hard to soft

What does it need? From cannot exist without, to is shaped by, to is outranked by.

| relation | read from the other role | means | synonyms | example |
|---|---|---|---|---|
| **requires** | required by | cannot happen or exist without the other, and leaves it in place | **prerequisite**, needs, depends on, enabled by; UML dependency | undo requires inverse |
| **derived from** | derives | computed or copied from the other | **computed from**, based on, view of, snapshot of, copy of, version of, fork of; PROV `wasDerivedFrom` | delay is derived from attempt |
| **constrains** | constrained by | limits or sets how the other behaves | **restricts**, governs, configures, limit of, parameter of, schedules, prevents | checkpoint constrains squash |
| **overrides** | overridden by | wins when the two disagree; says nothing about whether they can occur together | **takes precedence over**, shadows, trumps | enshrined overrides reset |

### Effect: creates, changes, consumes

What does it do to the other? Make it, change it, or take it in.

| relation | read from the other role | means | synonyms | example |
|---|---|---|---|---|
| **produces** | produced by | its result is the other | **outputs**, creates, makes, yields, emits; RO `has_output` | record produces edit |
| **modifies** | modified by | changes the other in place | **mutates**, updates, transforms, extends | push modifies queue |
| **consumes** | consumed by | takes the other as input, whether or not it survives | **takes as input**, reads, inspects, queries, uses up, ends, merges; RO `has_input` | ack consumes lease |

### Time: order, replacement, undoing

How do they fall in time?

| relation | read from the other role | means | synonyms | example |
|---|---|---|---|---|
| **precedes** | follows | comes before the other | **before**, leads; **after** and successor from the other end; RO `precedes` | *parse precedes render* |
| **supersedes** | superseded by | takes the other's place; the other was there first | **replaces**, obsoletes, deprecates; `dcterms:replaces` | pick supersedes incumbent |
| **inverts** | inverts | undoes the other | **cancels**, inverse; `owl:inverseOf`, loosely | undo inverts redo |

### Contrast: apart to together

Can they go together? Draw A and B as two circles inside a box, and shade the regions that can
occur: A alone, both, B alone, and neither (the box outside both circles). Every relation on this
axis shades a different set of regions, and a relation that shades no set is not a contrast: that
rule is what moved *overrides* to dependence. `src/relations.js` records each relation's regions and
a test keeps them distinct.

| relation | read from the other role | means | synonyms | example |
|---|---|---|---|---|
| **mutually exclusive with** | mutually exclusive with | at most one of the two; neither is possible | **disjoint**, incompatible, opposite of; `owl:disjointWith` | informal is mutually exclusive with important |
| **alternative to** | alternative to | exactly one of the two, never both and never neither | **either-or**, instead of, fallback for | ack is an alternative to fail |
| **accompanies** | accompanied by | never without the other, though the other can occur alone | **goes with**, companion | *a caption accompanies a figure* |
| **complements** | complements | both or neither; each needs the other | **counterpart**, pairs with, other half; not `owl:complementOf`, which means "everything that is not X" | role complements term |

The large circle is the box, shaded when neither can occur. The diagrams use Mermaid's
`venn-beta`, which needs Mermaid 12; a renderer on an older Mermaid shows the source instead.

<table>
<tr><th>relation</th><th>can occur</th><th>logic</th><th>diagram</th></tr>
<tr>
<td><b>mutually exclusive with</b></td>
<td>A alone · B alone · neither</td>
<td>at most one (NAND)</td>
<td>

```mermaid
venn-beta
  set U["neither"]:100
  set A:11
  set B:11
  union U,A:11
  union U,B:11
  union A,B:3
  union U,A,B:3
  style U fill:#0f6e6a, fill-opacity:0.25, stroke:#16202b, stroke-width:2
  style A fill:#0f6e6a, fill-opacity:0.85, stroke:#16202b, stroke-width:2
  style B fill:#0f6e6a, fill-opacity:0.85, stroke:#16202b, stroke-width:2
  style A,B fill:#ffffff, fill-opacity:1
```

</td>
</tr>
<tr>
<td><b>alternative to</b></td>
<td>A alone · B alone</td>
<td>exactly one (XOR)</td>
<td>

```mermaid
venn-beta
  set U["neither"]:100
  set A:11
  set B:11
  union U,A:11
  union U,B:11
  union A,B:3
  union U,A,B:3
  style U fill:#ffffff, fill-opacity:1, stroke:#16202b, stroke-width:2
  style A fill:#0f6e6a, fill-opacity:0.85, stroke:#16202b, stroke-width:2
  style B fill:#0f6e6a, fill-opacity:0.85, stroke:#16202b, stroke-width:2
  style A,B fill:#ffffff, fill-opacity:1
```

</td>
</tr>
<tr>
<td><b>accompanies</b></td>
<td>both · B alone · neither</td>
<td>A implies B</td>
<td>

```mermaid
venn-beta
  set U["neither"]:100
  set A:11
  set B:11
  union U,A:11
  union U,B:11
  union A,B:3
  union U,A,B:3
  style U fill:#0f6e6a, fill-opacity:0.25, stroke:#16202b, stroke-width:2
  style A fill:#ffffff, fill-opacity:1, stroke:#16202b, stroke-width:2
  style B fill:#0f6e6a, fill-opacity:0.85, stroke:#16202b, stroke-width:2
  style A,B fill:#0f6e6a, fill-opacity:0.85
```

</td>
</tr>
<tr>
<td><b>complements</b></td>
<td>both · neither</td>
<td>both or neither (XNOR)</td>
<td>

```mermaid
venn-beta
  set U["neither"]:100
  set A:11
  set B:11
  union U,A:11
  union U,B:11
  union A,B:3
  union U,A,B:3
  style U fill:#0f6e6a, fill-opacity:0.25, stroke:#16202b, stroke-width:2
  style A fill:#ffffff, fill-opacity:1, stroke:#16202b, stroke-width:2
  style B fill:#ffffff, fill-opacity:1, stroke:#16202b, stroke-width:2
  style A,B fill:#0f6e6a, fill-opacity:0.85
```

</td>
</tr>
</table>

### Realization

How is it made real?

| relation | read from the other role | means | synonyms | example |
|---|---|---|---|---|
| **implements** | implemented by | the concrete thing that carries the other out | **realizes**, wraps, adapter for, encoding of, interface of from the other end; UML realization | delay implements backoff |

## Marginal cases

Where the core list loses something, or a fold is doubtful. Each is a question to settle; the
links it cost in `examples/` are named so the loss can be weighed.

- **default of.** *Recommended is the default of pick* says more than *state of*. It is a state
  with a job: what holds until someone chooses. An axis member, or a synonym?
- **triggers.** Causing something is not producing it: *a save triggers a build* makes no build.
  Causation may deserve its own place on the effect or time axis.
- **performs, participant in.** Who does it. *Worker performs attempt* has no home: agency is not
  on any axis. The strongest candidate for a tenth axis.
- **holds, grants.** Possession and permission. *Lease holds job* was dropped. Either an ownership
  axis or a synonym of *constrains*, which undersells it.
- **restores, reverts.** *Inverts* reads the same from both ends, so *undo inverts batch* would
  also say *batch inverts undo*. *Undo reverts batch* and *redo restores batch* were dropped. A
  one-way *undoes* / *undone by* would carry them.
- **acts on.** Split between *consumes* and *modifies*. *Star acts on candidate* became *modifies*,
  a stretch; *keep acts on incumbent* was dropped. The plain "is the object of" has no home.
- **role of.** Plays a part without being a kind of it: *a candidate plays recommended*. The
  automatic run found two of these and they were among its best links. Classification has no
  slot for it.
- **refers to, represents.** The loose end of reference, beyond *describes*. Nothing in the
  example jobs needs it yet.
- **starts, ends.** *Ends* folded into *consumes*, which fits a lease, which is over once acked.
- **contained in.** Folded into *member of*: in software a thing inside a container, like a file in
  a folder, is an item in a collection. The time sense left with it.
- **during.** Folded into *contained in* until it was folded away. It belongs on the time axis,
  which has no relation for one span inside another; nothing in the example jobs needs one yet.
- **reads.** Folded into *consumes*: in software, consuming means taking as input. Whether the
  input survives is not in the relation; *compose consumes edit* and *squash consumes batch* read
  alike, and the verb's gloss says which one keeps its input.
- **sibling of.** Two kinds of one parent. Computable from two *kind of* links, so not declared;
  whether the page should show it is open. *Chosen sibling of kept* was dropped.
- **determines, enables.** Both fold with the direction reversed: *a key determines a row* is *row
  derived from key*, *login enables purchase* is *purchase requires login*. Workable, but authors
  will write them the wrong way round.
- **identity for, dual of, commutes with, distributes over.** Algebra between operations. Only a
  job with operations needs them; the history job's algebra already says the empty edit is the
  identity for compose, but the empty edit is not a role. Possibly an appendix.
- **Condition has one member.** Phase and stage fold into *state of*. An axis of one is a
  relation, not an axis; it may belong in classification or composition.
- **same as inside one job.** Two roles that are the same thing under two names are a naming
  conflict, which the page already flags. Possibly a warning rather than a relation.
- **retries.** Running the other again after it failed. Folds nowhere cleanly.
- **States of one thing, pairwise.** When a thing is always in exactly one of its states, every
  pair of states is mutually exclusive, and saying so takes a link per pair: four states of pick
  took six. A single *one of* relation over a set, or computing the exclusions from shared *state
  of* links, would say it once.
- **state of or kind of.** Pick is always exactly one of recommended, chosen, kept or writein.
  Read as conditions a pick moves between, they are states; read as the cases of a sum type, they
  are kinds. Both automatic runs chose *kind of*; the hand links chose *state of*. The deciding
  question may be whether the thing changes from one to the other over its life.
- **fills.** A term fills a role. The hand links say *role complements term*; the automatic runs
  tried *term value of role* and *pick implements role*. Three attempts at one missing relation:
  a slot and what goes in it.
- **kind of between verbs.** *Keep is a kind of pick*: keeping is picking the incumbent.
  Linguists call this troponymy, a way of doing the other. It fits *kind of*, but the hand links
  said *alternative to*, and both are true.
- **Two shadings with no relation.** Of the sixteen ways to shade the four regions, two more read
  as relations: **jointly exhaustive** (A alone, both, B alone: at least one always holds) and
  **independent of** (all four: knowing one says nothing about the other). Neither is in the long
  list, and no example job needs one yet.
- **overrides.** It left contrast because it shades no regions: it says which of two wins when
  both apply, not whether both can. It sits at the soft end of dependence, which is the nearest
  fit and not a clean one.
