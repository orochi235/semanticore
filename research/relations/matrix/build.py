# Relation feature matrix: every relation from the long list plus later additions, scored on 31 features.
import json, re
from pathlib import Path
HERE = Path(__file__).resolve().parent
OUT = HERE.parent / 'out'
OUT.mkdir(exist_ok=True)
FEATURES = [
 # code, name, question, family
 ('sym','symmetric','If A→B holds, does B→A hold under the same name?','formal'),
 ('trans','transitive','If A→B and B→C, does A→C?','formal'),
 ('refl','reflexive','Does everything stand in this relation to itself?','formal'),
 ('func','one B per A','Can an A relate to at most one B?','formal'),
 ('invfunc','one A per B','Can a B relate to at most one A?','formal'),
 ('a_alone','A without B','Can A exist or occur where B does not?','occurrence'),
 ('both','both','Can A and B exist or occur together?','occurrence'),
 ('b_alone','B without A','Can B exist or occur where A does not?','occurrence'),
 ('neither','neither','Can neither exist or occur?','occurrence'),
 ('a_proc','A is a process','Is A something that happens (an event or process) rather than a thing?','relata'),
 ('b_proc','B is a process','Is B something that happens rather than a thing?','relata'),
 ('a_info','A is information','Is A a sign, name, record or other information about something?','relata'),
 ('levels','crosses levels','Does it link a type-level thing to an instance-level or abstract to concrete?','relata'),
 ('same_kind','same kind','Are A and B the same kind of thing?','relata'),
 ('taxo','taxonomic','Is it about classes and their members or subclasses?','meaning'),
 ('mereo','part-whole','Is it about wholes and their parts or contents?','meaning'),
 ('ref','reference','Is A about B: naming, describing, pointing at it?','meaning'),
 ('creates','creates B','Does A bring B into being?','meaning'),
 ('changes','changes B','Does A change B in place?','meaning'),
 ('destroys','ends B','Does A use up, end or remove B?','meaning'),
 ('reads','reads B','Does A use B without changing it?','meaning'),
 ('time','time order','Does it imply one comes before the other?','meaning'),
 ('causal','causal','Does A bring something about in B?','meaning'),
 ('agent','agent','Is A a doer acting on or in B?','meaning'),
 ('deriv','derivation','Did one come from the other (copied, computed, split off)?','meaning'),
 ('ident','identity','Are A and B the same thing, or nearly?','meaning'),
 ('prec','precedence','Does one outrank, replace or take priority over the other?','meaning'),
 ('necess','necessary','Does it hold by definition rather than by circumstance?','meaning'),
 ('modal','possibility','Is it about what can or cannot happen?','meaning'),
 ('alg','algebraic','Is it a law about operations and how they combine?','meaning'),
 ('verb','verb name','Is the relation named by a verb (produces) rather than a phrase (part of)?','form'),
]
SEM = ['taxo','mereo','ref','creates','changes','destroys','reads','time','causal','agent','deriv','ident','prec','necess','modal','alg','verb']
h = 0.5
R = {}
def row(name, formal, occ, relata, **sem):
    v = lambda c: {'0':0,'1':1,'h':h}[c]
    vals = [v(c) for c in formal.replace(' ','')] + [v(c) for c in occ.replace(' ','')] + [v(c) for c in relata.replace(' ','')]
    assert len(vals) == 14, name
    for k in sem: assert k in SEM, (name, k)
    R[name] = vals + [sem.get(k, 0) for k in SEM]
# classification
row('instance of','00000','0111','h0010', taxo=1, necess=1)
row('kind of','01000','0111','hh001', taxo=1, necess=1)
row('sibling of','1h000','1111','hh001', taxo=1, necess=1)
row('special case of','01000','0111','hh001', taxo=1, necess=1)
row('role of','00000','0111','00000', taxo=h)
row('variant of','hh000','1111','hh001', taxo=h, deriv=h, ident=h)
row('synonym of','11100','1111','00101', ref=1, ident=1, necess=1)
row('alias of','01010','0111','00100', ref=1, ident=1)
row('aspect of','00010','01h1','hh000', mereo=h, necess=1)
row('same as','11111','0101','hh001', ident=1, necess=1)
row('fills','0001h','1111','00010', taxo=h, mereo=h, verb=1)
# composition
row('part of','010h0','h1h1','hh001', mereo=1, necess=h)
row('member of','00000','1111','h0000', mereo=h)
row('attribute of','00010','0111','0h000', mereo=h, necess=1)
row('contained in','010h0','1111','hh00h', mereo=h)
row('portion of','01010','0101','00001', mereo=1, necess=1)
row('layer of','00010','0101','00000', mereo=1, necess=1)
row('entry in','00010','0111','00100', mereo=h, time=h)
# quality
row('state of','00000','0111','00000', time=h, modal=h)
row('phase of','00010','0111','1h000', mereo=h, time=1)
row('measure of','00000','0111','0h100', ref=h, reads=h)
row('unit of','00000','1101','00110', necess=1)
row('value of','00010','1111','00110')
row('limit of','00010','0111','0hh00', modal=1)
# reference
row('identifies','00011','0111','00100', ref=1, ident=h, verb=1)
row('describes','00010','0111','00100', ref=1, verb=1)
row('names','00010','1111','00100', ref=1, verb=1)
row('refers to','00000','h111','00100', ref=1, verb=1)
row('indexes','00011','0111','00100', ref=1, time=h, verb=1)
row('view of','00010','0111','00101', ref=h, deriv=1, ident=h, necess=1)
row('represents','000h0','1111','00100', ref=1, verb=1)
row('snapshot of','00010','1111','0h101', time=1, deriv=1, ident=h)
row('copy of','00010','1111','00001', time=1, deriv=1, ident=h)
row('encoding of','00010','1111','00100', ref=h, deriv=h, ident=h)
# dependence
row('requires','01000','0111','hh000', necess=1, modal=1, verb=1)
row('depends on','01000','h111','hh000', modal=h, verb=1)
row('derived from','01000','h111','00h00', deriv=1, time=1, causal=h)
row('configures','00000','1111','0hh00', changes=h, causal=h, prec=h, verb=1)
row('constrains','00000','1111','hh000', modal=1, prec=h, verb=1)
row('parameter of','00000','11h1','01h00', reads=h)
row('determines','0h000','1101','00000', causal=h, necess=1, verb=1)
row('default of','00010','0111','00001', prec=1, modal=1, time=h)
row('fallback for','00000','1111','00001', prec=1, modal=1)
row('overrides','01000','1111','hh001', prec=1, verb=1)
# process
row('produces','0000h','1101','10000', creates=1, time=1, causal=1, agent=h, verb=1)
row('consumes','0000h','1111','10000', destroys=1, time=1, causal=1, verb=1)
row('modifies','00000','1111','10000', changes=1, time=h, causal=1, verb=1)
row('reads','00000','1111','10000', reads=1, verb=1)
row('transforms','00000','1111','10000', changes=1, creates=h, destroys=h, causal=1, verb=1)
row('performs','00000','1101','01000', agent=1, causal=1, verb=1)
row('acts on','00000','1111','10000', changes=h, reads=h, causal=h, verb=1)
row('participant in','00000','1101','01000', agent=h)
row('starts','0001h','1101','11001', time=1, causal=1, creates=h, verb=1)
row('ends','0001h','1101','11001', time=1, causal=1, destroys=h, verb=1)
row('extends','00000','1111','1h000', changes=1, time=1, verb=1)
row('triggers','0h000','1111','11001', time=1, causal=1, verb=1)
row('enables','0h000','1101','h1000', modal=1, causal=h, verb=1)
row('prevents','00000','1011','h1000', modal=1, causal=h, verb=1)
row('precedes','01000','1111','11001', time=1, verb=1)
row('step of','01010','01h1','11001', mereo=1, time=h)
row('during','01000','0111','11001', time=1, mereo=h)
row('retries','00010','0111','11001', time=1, ident=h, verb=1)
row('schedules','00000','1111','h1000', time=1, causal=h, agent=h, verb=1)
row('holds','00001','1111','00000', time=h, prec=h, modal=h, verb=1)
row('grants','00000','1111','h0000', creates=h, modal=1, agent=h, verb=1)
# lifecycle
row('supersedes','01000','1h11','hh001', time=1, prec=1, verb=1)
row('version of','00010','1111','00010', deriv=h, ident=h, time=h)
row('fork of','01010','1111','00001', deriv=1, time=1)
row('merges','00000','1111','10000', changes=1, destroys=h, time=1, verb=1)
row('restores','00000','1111','10000', creates=h, changes=1, time=1, verb=1)
row('reverts','00010','1111','11001', changes=1, time=1, alg=h, verb=1)
row('deprecates','01000','1111','00001', time=1, prec=1, verb=1)
row('successor of','00011','1111','00001', time=1, prec=h)
# contrast
row('mutually exclusive with','10000','1011','hh001', modal=1, necess=h)
row('alternative to','10000','1010','hh001', modal=1)
row('accompanies','00000','0111','hh000', modal=1, verb=1)
row('complements','10000','0101','hh000', modal=1, necess=1, verb=1)
row('jointly exhaustive','10000','1110','hh001', modal=1, necess=h)
row('independent of','10000','1111','hh00h')
row('opposite of','10011','101h','00001', modal=1, necess=1)
row('inverts','10011','1111','11001', changes=1, time=h, alg=1, necess=1, verb=1)
row('identity for','00000','1111','00000', alg=1, necess=1)
row('dual of','10011','1111','00001', alg=1, necess=1)
row('commutes with','10100','1111','hh001', alg=1, necess=1, verb=1)
row('distributes over','00000','1111','hh001', alg=1, necess=1, verb=1)
# realization
row('implements','00000','0111','00010', verb=1)
row('interface of','00010','0111','00h00', ref=h)
row('realizes','00000','0111','h0010', verb=1)
row('wraps','01010','0111','0000h', mereo=h, verb=1)
row('adapter for','00000','0111','00000')
row('shorthand for','00010','0111','00100', ref=1, ident=h)

data = json.load(open(HERE.parent / 'page' / 'data.json'))
core = {r['name']: (a['axis'], r) for a in data['axes'] for r in a['rels']}
cands = {c['name']: c for c in data['cands']}
long = open(HERE.parent / 'long-list.md').read()
order = []
for sec in long[long.index('### '):].split('### ')[1:]:
    g = sec.split(':')[0].strip().lower()
    for m in re.finditer(r'^\| \*\*(.+?)\*\* \| (.+?) \| (.+?) \|', sec, re.M):
        order.append((m.group(1), m.group(2), m.group(3), g))
extra = [('same as','same as','the same thing under another name','classification'),
         ('fulfills','fulfilled by','occupies a slot: a term fulfills a role','classification'),
         ('jointly exhaustive','jointly exhaustive','at least one of the two always holds','contrast'),
         ('independent of','independent of','knowing one says nothing about the other','contrast')]
names = [o[0] for o in order] + [e[0] for e in extra]
assert set(names) == set(R), (set(names) - set(R), set(R) - set(names))
rows = []
for name, inv, means, grp in order + extra:
    if name in core: status, home = 'core', core[name][0]
    elif name in cands and cands[name]['fold']: status, home = 'folded', cands[name]['fold'] + (' (reversed)' if cands[name]['rev'] else '')
    else: status, home = 'marginal', ''
    if name == 'part of': inv = 'comprises'
    rows.append([name, inv, re.sub(r'[*`]', '', means), grp, status, home] + R[name])
json.dump({'features': FEATURES, 'rows': rows}, open(OUT / 'matrix.json', 'w'), ensure_ascii=False)
print(len(rows), 'rows ×', len(FEATURES), 'features')
