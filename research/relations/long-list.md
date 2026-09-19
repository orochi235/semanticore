# Relations between roles

A role can say how it relates to other roles in the same job: *a batch is an entry in the
history*, *undo inverts redo*. The page shows these on one line under the first line of the
role's gloss. Each named role is a link, and it changes to the new word when you pick one. This
page lists the relations a job may use. It is for anyone writing or reviewing a job file.

Only add a link when it holds from both ends. Say "a gloss describes a role" only if every role's
gloss really does. Leave the line off rather than stretch a relation to fit. When two relations
both hold, pick the narrower one: *attribute of* over *part of*, *ends* over *consumes*.

## In the job file

A role lists its links next to its `gloss`:

```json
"links": [{ "rel": "entry in", "to": "history" }, { "rel": "inverts", "to": "v-redo" }]
```

`to` is the key of another role. For a verb or an operation, put `v-` in front of the key, the
same as in `defaults`. Write each link on one role only. The page also shows it on the other role,
using the second column below, and orders a role's relations by the groups on this page.
`semanticore check` rejects a relation that is not in the first column, a key that no role has,
and a role that links to itself. The list itself lives in `src/relations.js`; a test keeps it and
this page in step.

## The relations

The groups follow the split the formal ontologies make. Classification, composition, quality and
reference relate things as they are at a moment. Process and lifecycle relate things that happen
over time. Dependence, contrast and realization connect across both. In the example column, a
plain pair comes from a job in `examples/`; an *italic* one is an illustration.

The synonyms run from everyday words to formal names. The formal ones use these abbreviations:
OWL, RDF and SKOS are the W3C vocabularies for linked data; RO is the OBO Relation Ontology; BFO
is Basic Formal Ontology; PROV is the W3C provenance model; `dcterms` is Dublin Core.

### Classification: what it is

| relation | read from the other role | means | synonyms | example |
|---|---|---|---|---|
| **instance of** | has instance | one member of a class, not a subclass | **is a**, example of, occurrence of, specimen; class and **type** read from the other end; `rdf:type` | *Tuesday is an instance of weekday* |
| **kind of** | has kind | a narrower class of the other | **subclass**, subtype, is-a, specialization, child class; **superclass** and parent read from the other end; hyponym, `rdfs:subClassOf`, UML generalization | inverse is a kind of edit |
| **sibling of** | sibling of | another kind of the same parent | sister, peer, co-hyponym, **sister term**; two children of the same parent | chosen is a sibling of kept |
| **special case of** | generalizes | the other with something fixed | **specialization**, restriction, degenerate case; the other end is the generalization | *a square is a special case of a rectangle* |
| **role of** | plays | a part something plays without being a kind of it | plays, **acts as**, serves as, capacity; BFO role | *a word plays the incumbent* |
| **variant of** | has variant | the other with small differences | **flavor**, form, version, edition, dialect | *a British spelling is a variant of the US one* |
| **synonym of** | synonym of | the same meaning under another name | **equivalent**, same as, also known as; `skos:exactMatch`, `owl:equivalentClass` | *dead-letter queue is a synonym of graveyard* |
| **alias of** | has alias | another name for the very same thing | nickname, **a.k.a.**, shortcut, symlink | *`ll` is an alias of `ls -l`* |
| **aspect of** | has aspect | one way of looking at the other | **facet**, dimension, angle, perspective, concern | *tone is an aspect of style* |

### Composition: what it's made of

| relation | read from the other role | means | synonyms | example |
|---|---|---|---|---|
| **part of** | has part | a piece the other is built from | **component**, piece, element, constituent; **whole** and assembly read from the other end; meronym, RO `part_of`, UML composition | payload is part of job |
| **member of** | has member | one item of a collection | **element of**, item in, one of; **collection**, group and set read from the other end; `skos:member`, UML aggregation | job is a member of queue |
| **attribute of** | has attribute | a named value the other carries | **property**, field, feature, characteristic, trait; UML attribute | kind is an attribute of role |
| **contained in** | contains | inside the other without being made from it | **inside**, within, located in, housed in; **container** from the other end; RO `located_in` | *a file is contained in a folder* |
| **portion of** | has portion | a slice of something you cannot count | **slice**, share, segment, fraction, piece of stuff | *a range is a portion of the document* |
| **layer of** | has layer | one level of a stack | level, **tier**, stratum, stage of a stack | *transport is a layer of the network stack* |
| **entry in** | has entry | one record in an ordered log or list | **record**, row, item, line; **log**, ledger and register read from the other end | batch is an entry in history |

### Quality: how it is

| relation | read from the other role | means | synonyms | example |
|---|---|---|---|---|
| **state of** | has state | a condition the other can be in | **status**, condition, mode, quality; BFO quality | kept is a state of pick |
| **phase of** | has phase | a stage the other passes through in order | **stage**, step, period, lifecycle stage | *a draft is a phase of a document* |
| **measure of** | measured by | a number that says how much of the other | **metric**, count, amount, size, gauge | *latency is a measure of a request* |
| **unit of** | has unit | what the other is counted in | scale, **denomination**, grain | *a pixel is a unit of width* |
| **value of** | has value | what the other is set to | **setting**, reading, level | *42 is a value of the setting* |
| **limit of** | limited by | the bound the other cannot pass | bound, **cap**, ceiling, maximum, threshold | *the attempt limit is a limit of retries* |

### Reference: what points at what

| relation | read from the other role | means | synonyms | example |
|---|---|---|---|---|
| **identifies** | identified by | picks out exactly one of the other | **key**, id, handle, name for; `dcterms:identifier` | id identifies job |
| **describes** | described by | says what the other is | **definition**, explanation, documentation, annotation; `rdfs:comment`, `skos:definition` | gloss describes role |
| **names** | named by | the word the other goes by | **label**, title, calls; `rdfs:label` | *a label names a field* |
| **refers to** | referred to by | points at the other | **points to**, links to, mentions, cites, references | *a link refers to a page* |
| **indexes** | indexed by | an ordinal or key used to find or order the other | orders, numbers, ranks, **sequence number** | revision indexes edit |
| **view of** | has view | the other seen through a filter | **projection**, lens, window onto, filter over; SQL view | *a column is a view of a table* |
| **represents** | represented by | stands in for the other | **stands for**, proxy, symbol, model of | *an icon represents a file* |
| **snapshot of** | has snapshot | the other frozen at a moment | checkpoint, **frozen copy**, photograph, backup | *a saved set is a snapshot of the picks* |
| **copy of** | has copy | a separate duplicate of the other | clone, **duplicate**, replica, mirror | *a clone is a copy of a repo* |
| **encoding of** | encoded as | the other written in a format | format, **serialization**, representation, rendering | *JSON is an encoding of the job* |

### Dependence: what needs what

| relation | read from the other role | means | synonyms | example |
|---|---|---|---|---|
| **requires** | required by | cannot happen or exist without the other, and leaves it in place | needs, **prerequisite**, precondition, depends strictly on; UML dependency | undo requires inverse |
| **depends on** | depended on by | works worse or breaks without the other | **relies on**, uses, leans on | *a build depends on a cache* |
| **derived from** | derives | computed from the other | **computed from**, based on, calculated from, a function of; PROV `wasDerivedFrom` | delay is derived from attempt |
| **configures** | configured by | sets how the other behaves | sets up, tunes, **governs**, policy for | backoff configures queue |
| **constrains** | constrained by | limits what the other may do | limits, **restricts**, bounds, guards | checkpoint constrains squash |
| **parameter of** | has parameter | an input the other takes | **argument**, input, knob, option | *a seed is a parameter of a shuffle* |
| **determines** | determined by | fixes the other completely | decides, fixes, **defines**; functional dependency | *a key determines a row* |
| **default of** | has default | what the other is until someone chooses | initial value, **preset**, factory setting | recommended is the default of pick |
| **fallback for** | has fallback | used when the other fails or is missing | **backup**, substitute, stand-in, failover | *a system font is a fallback for a web font* |

### Process: what happens to what

| relation | read from the other role | means | synonyms | example |
|---|---|---|---|---|
| **produces** | produced by | its result is the other | creates, makes, yields, emits, **outputs**; RO `has_output` | record produces edit |
| **consumes** | consumed by | uses the other up; it is gone afterward | **uses up**, spends, eats, takes; RO `has_input`, loosely | squash consumes batch |
| **modifies** | modified by | changes the other in place | changes, **mutates**, updates, edits | push modifies queue |
| **reads** | read by | looks at the other without changing it | **inspects**, observes, queries, examines | *a report reads the log* |
| **transforms** | transformed by | turns the other into something else | **converts**, maps, turns into, translates | *a compiler transforms source* |
| **performs** | performed by | the one doing the other | does, runs, **carries out**, executes, agent of; RO `agent_in`, PROV `wasAssociatedWith` | worker performs attempt |
| **acts on** | acted on by | the other is its object | **operates on**, applies to, targets, object of | star acts on candidate |
| **participant in** | has participant | takes part in the other | **takes part in**, involved in, party to; RO `participates_in` | *a guest is a participant in a meeting* |
| **starts** | started by | begins the other | **begins**, opens, launches, initiates | *a click starts a drag* |
| **ends** | ended by | brings the other to a close | closes, finishes, **terminates**, releases | ack ends lease |
| **extends** | extended by | makes the other last longer | renews, **prolongs**, lengthens | *renew extends a lease* |
| **triggers** | triggered by | makes the other happen | **causes**, fires, sets off, prompts | *a save triggers a build* |
| **enables** | enabled by | makes the other possible without making it happen | allows, permits, unlocks, **makes possible** | *a login enables a purchase* |
| **prevents** | prevented by | stops the other from happening | **blocks**, forbids, stops, locks out | *a lock prevents a write* |
| **precedes** | follows | comes before the other | **before**, comes first, leads; follows and **after** from the other end; RO `precedes`, Allen's *before* | *parse precedes render* |
| **step of** | has step | one stage of the other | **stage**, phase, subprocess; RO `part_of` for processes | attempt is a step of job |
| **during** | spans | happens inside the other's span of time | **within**, while, inside; Allen's *during* | *a keystroke happens during a batch* |
| **retries** | retried by | runs the other again after it failed | **reruns**, repeats, tries again | *a second attempt retries the first* |
| **schedules** | scheduled by | sets when the other runs | plans, **times**, queues, books | *a cron schedules a job* |
| **holds** | held by | keeps the other for itself for a time | owns, **locks**, keeps, reserves, has checked out | lease holds job |
| **grants** | granted by | gives someone the other | gives, confers, **authorizes**, issues | *a token grants access* |

### Lifecycle: what replaces what

| relation | read from the other role | means | synonyms | example |
|---|---|---|---|---|
| **supersedes** | superseded by | takes the other's place; the other was there first | **replaces**, succeeds, obsoletes, takes over from; `dcterms:replaces`, PROV `wasRevisionOf` | pick supersedes incumbent |
| **version of** | has version | one edition of the other | edition, **revision**, release; `dcterms:isVersionOf` | *1.2 is a version of the API* |
| **fork of** | forked into | split off from the other and now separate | branch of, **offshoot**, spin-off, split from | *a fork of a library* |
| **merges** | merged by | joins the other back in | joins, **integrates**, folds in, combines | *a pull request merges a branch* |
| **restores** | restored by | puts the other back as it was | resets, **reinstates**, brings back | reset restores recommended |
| **reverts** | reverted by | takes the other back out | **rolls back**, undoes, backs out | undo reverts batch |
| **deprecates** | deprecated by | marks the other for removal | retires, sunsets, **phases out** | *v2 deprecates v1* |
| **successor of** | predecessor of | the next in a line after the other | next, follow-up, heir; **predecessor** and ancestor from the other end | *HTTP/2 is the successor of HTTP/1.1* |

### Contrast: how two things sit against each other

| relation | read from the other role | means | synonyms | example |
|---|---|---|---|---|
| **alternative to** | alternative to | competes for the same place; you use one or the other | option, rival, competitor, instead of, **either-or** | ack is an alternative to fail |
| **complements** | complements | goes with the other; each needs the other to make sense | pairs with, **counterpart**, partner, other half | role complements term |
| **accompanies** | accompanied by | goes along with the other without being needed by it | **goes with**, attends, escorts, companion | *a caption accompanies a figure* |
| **opposite of** | opposite of | an antonym | **antonym**, contrary, reverse, converse | *open is the opposite of closed* |
| **inverts** | inverts | undoes the other | inverse, undoes, **cancels**, reverses; `owl:inverseOf`, loosely | undo inverts redo |
| **mutually exclusive with** | mutually exclusive with | never both at once; stronger than *alternative to* | **disjoint**, incompatible, exclusive; `owl:disjointWith` | informal is mutually exclusive with important |
| **overrides** | overridden by | wins when the two disagree | **takes precedence over**, wins over, shadows, trumps | enshrined overrides reset |
| **identity for** | has identity | combining it with anything changes nothing | **neutral element**, no-op, unit element | *the empty edit is the identity for compose* |
| **dual of** | dual of | the same structure with the arrows turned around | **mirror**, counterpart under duality | *union is the dual of intersection* |
| **commutes with** | commutes with | order between the two does not matter | **order-independent**, interchangeable with | *scale commutes with rotate* |
| **distributes over** | distributed over by | applying it to a combination equals combining the results | **factors across**, spreads over | *multiply distributes over add* |

### Realization: abstract to concrete

| relation | read from the other role | means | synonyms | example |
|---|---|---|---|---|
| **implements** | implemented by | the thing that carries the other out | **realizes**, carries out, concrete version of; UML realization | delay implements backoff |
| **interface of** | has interface | the surface through which the other is used | **API**, surface, facade, front end | *the CLI is an interface of the tool* |
| **realizes** | realized by | makes the other concrete | **embodies**, instantiates, carries out; BFO `realizes` | *a performance realizes a score* |
| **wraps** | wrapped by | contains the other and passes calls through | encloses, **decorates**, proxies, shell around | *a client wraps a socket* |
| **adapter for** | has adapter | lets the other fit where it would not | **shim**, bridge, translator, glue | *a shim is an adapter for an old API* |
| **shorthand for** | expands to | a short form written in place of the other | **abbreviation**, short form, sugar, macro | *`@v` is shorthand for a verb span* |
