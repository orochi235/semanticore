// The relations a role may declare to another, on axes ordered from one end of each to the other,
// each with the name read from the other end. A relation whose inverse is itself reads the same from
// either role. relations.md explains each, the names folded into them, and the cases still open.
export const AXES = [
  ['classification', 'general to specific', [['kind of', 'has kind'], ['instance of', 'has instance'], ['same as', 'same as']]],
  ['composition', 'tight to loose', [['part of', 'comprises'], ['attribute of', 'has attribute'], ['member of', 'has member'], ['contained in', 'contains']]],
  ['condition', '', [['state of', 'has state']]],
  ['reference', 'exact to loose', [['identifies', 'identified by'], ['describes', 'described by']]],
  ['dependence', 'hard to soft', [['requires', 'required by'], ['derived from', 'derives'], ['constrains', 'constrained by'], ['overrides', 'overridden by']]],
  ['effect', 'creates, reads, changes, destroys', [['produces', 'produced by'], ['reads', 'read by'], ['modifies', 'modified by'], ['consumes', 'consumed by']]],
  ['time', 'order, replacement, undoing', [['precedes', 'follows'], ['supersedes', 'superseded by'], ['inverts', 'inverts']]],
  ['contrast', 'apart to together', [['mutually exclusive with', 'mutually exclusive with'], ['alternative to', 'alternative to'], ['accompanies', 'accompanied by'], ['complements', 'complements']]],
  ['realization', '', [['implements', 'implemented by']]],
];

// Contrast relations as the regions of a two-circle Venn diagram that can occur: a (A alone), ab
// (both), b (B alone), n (neither). Each shades a different set; a relation that shades none is
// not a contrast.
export const VENN = {
  'mutually exclusive with': ['a', 'b', 'n'],
  'alternative to': ['a', 'b'],
  accompanies: ['ab', 'b', 'n'],
  complements: ['ab', 'n'],
};

export const RELATIONS = Object.fromEntries(AXES.flatMap(([, , rels]) => rels));

// Display order on the page: by axis, a relation and its inverse together.
export const ORDER = new Map(AXES.flatMap(([, , rels]) => rels).flatMap(([rel, inv], i) => [[rel, i], [inv, i]]));
