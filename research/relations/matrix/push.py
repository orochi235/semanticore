import json
from sheets import SID, OUT, HERE, call, get
M = json.load(open(OUT / 'matrix.json')); sid = SID
codes = [f[0] for f in M['features']]
YN = ['yes', 'sometimes', 'no']
yn = lambda x: {1: 'yes', 0.5: 'sometimes', 0: 'no'}[x]
def friendly(v):
    g = dict(zip(codes, v))
    card = {(1, 1): 'one-to-one', (1, 0): 'many-to-one', (0, 1): 'one-to-many', (0, 0): 'many-to-many'}[(int(g['func'] == 1), int(g['invfunc'] == 1))]
    regions = []
    for k, label in [('a_alone', 'A alone'), ('both', 'both'), ('b_alone', 'B alone'), ('neither', 'neither')]:
        if g[k] == 1: regions.append(label)
        elif g[k] == 0.5: regions.append(f'({label})')
    a_is = 'information' if g['a_info'] == 1 else 'process' if g['a_proc'] == 1 else 'thing or process' if g['a_proc'] == 0.5 else 'thing'
    b_is = 'process' if g['b_proc'] == 1 else 'thing or process' if g['b_proc'] == 0.5 else 'thing'
    if g['changes'] == 0.5 and g['reads'] == 0.5: eff = 'reads or changes'
    else: eff = next((w for k, w in [('creates', 'creates'), ('destroys', 'ends'), ('changes', 'changes'), ('reads', 'reads')] if g[k] == 1), 'none')
    return [yn(g['sym']), yn(g['trans']), yn(g['refl']), card, ' · '.join(regions) or 'none', a_is, b_is, yn(g['levels']), yn(g['same_kind']),
            yn(g['taxo']), yn(g['mereo']), yn(g['ref']), eff, yn(g['time']), yn(g['causal']), yn(g['agent']), yn(g['deriv']), yn(g['ident']),
            yn(g['prec']), yn(g['necess']), yn(g['modal']), yn(g['alg']), 'verb' if g['verb'] == 1 else 'phrase']
LABELS = ['relation', 'from the other end', 'means', 'original group', 'status', 'axis or fold']
# friendly column: (header, family, question, allowed values or None)
FC = [
 ('symmetric', 'formal', 'If A→B holds, does B→A hold under the same name?', YN),
 ('transitive', 'formal', 'If A→B and B→C, does A→C?', YN),
 ('reflexive', 'formal', 'Does everything stand in this relation to itself?', YN),
 ('cardinality', 'formal', 'How many B per A, and A per B? many-to-one means each A has at most one B.', ['one-to-one', 'many-to-one', 'one-to-many', 'many-to-many']),
 ('can occur', 'occurrence', 'Which of A alone, both, B alone, neither can exist or occur. A region in parentheses can sometimes.', None),
 ('A is', 'relata', 'What kind of thing A is.', ['thing', 'process', 'thing or process', 'information']),
 ('B is', 'relata', 'What kind of thing B is.', ['thing', 'process', 'thing or process']),
 ('crosses levels', 'relata', 'Does it link type to instance, or abstract to concrete?', YN),
 ('same kind', 'relata', 'Are A and B the same kind of thing?', YN),
 ('taxonomic', 'meaning', 'Is it about classes and their members or subclasses?', YN),
 ('part-whole', 'meaning', 'Is it about wholes and their parts or contents?', YN),
 ('reference', 'meaning', 'Is A about B: naming, describing, pointing at it?', YN),
 ('effect on B', 'meaning', 'What A does to B.', ['none', 'reads', 'reads or changes', 'changes', 'creates', 'ends']),
 ('time order', 'meaning', 'Does one come before the other?', YN),
 ('causal', 'meaning', 'Does A bring something about in B?', YN),
 ('agent', 'meaning', 'Is A a doer acting on or in B?', YN),
 ('derivation', 'meaning', 'Did one come from the other: copied, computed, split off?', YN),
 ('identity', 'meaning', 'Are A and B the same thing, or nearly?', YN),
 ('precedence', 'meaning', 'Does one outrank, replace or take priority over the other?', YN),
 ('necessary', 'meaning', 'Does it hold by definition rather than by circumstance?', YN),
 ('possibility', 'meaning', 'Is it about what can or cannot happen?', YN),
 ('algebraic', 'meaning', 'Is it a law about operations and how they combine?', YN),
 ('name form', 'form', 'Is it named by a verb (produces) or a phrase (part of)?', ['verb', 'phrase']),
]
nl, nf, nr = len(LABELS), len(FC), len(M['rows'])
def colname(i):
    s = ''
    i += 1
    while i: i, r = divmod(i - 1, 26); s = chr(65 + r) + s
    return s
C = {h: colname(nl + i) for i, (h, *_) in enumerate(FC)}
# numeric columns: header, formula template on {c}=cell ref
YNF = lambda h: (h, lambda r: f'=SWITCH(matrix!{C[h]}{r},"yes",1,"sometimes",0.5,"no",0,"")')
def rx(h, pat, full): return lambda r: f'=IF(REGEXMATCH(matrix!{C[h]}{r},"\\({pat}\\)"),0.5,IF(REGEXMATCH(matrix!{C[h]}{r},"{pat}"),1,0))'
NUM = [YNF('symmetric'), YNF('transitive'), YNF('reflexive'),
 ('one B per A', lambda r: f'=IF(OR(matrix!{C["cardinality"]}{r}="one-to-one",matrix!{C["cardinality"]}{r}="many-to-one"),1,0)'),
 ('one A per B', lambda r: f'=IF(OR(matrix!{C["cardinality"]}{r}="one-to-one",matrix!{C["cardinality"]}{r}="one-to-many"),1,0)'),
 ('A alone', rx('can occur', 'A alone', 1)), ('both', rx('can occur', 'both', 1)), ('B alone', rx('can occur', 'B alone', 1)), ('neither', rx('can occur', 'neither', 1)),
 ('A thing', lambda r: f'=SWITCH(matrix!{C["A is"]}{r},"thing",1,"thing or process",0.5,0)'),
 ('A process', lambda r: f'=SWITCH(matrix!{C["A is"]}{r},"process",1,"thing or process",0.5,0)'),
 ('A information', lambda r: f'=IF(matrix!{C["A is"]}{r}="information",1,0)'),
 ('B thing', lambda r: f'=SWITCH(matrix!{C["B is"]}{r},"thing",1,"thing or process",0.5,0)'),
 ('B process', lambda r: f'=SWITCH(matrix!{C["B is"]}{r},"process",1,"thing or process",0.5,0)'),
 YNF('crosses levels'), YNF('same kind'), YNF('taxonomic'), YNF('part-whole'), YNF('reference'),
 ('effect: none', lambda r: f'=IF(matrix!{C["effect on B"]}{r}="none",1,0)'),
 ('effect: reads', lambda r: f'=SWITCH(matrix!{C["effect on B"]}{r},"reads",1,"reads or changes",0.5,0)'),
 ('effect: changes', lambda r: f'=SWITCH(matrix!{C["effect on B"]}{r},"changes",1,"reads or changes",0.5,0)'),
 ('effect: creates', lambda r: f'=IF(matrix!{C["effect on B"]}{r}="creates",1,0)'),
 ('effect: ends', lambda r: f'=IF(matrix!{C["effect on B"]}{r}="ends",1,0)'),
 YNF('time order'), YNF('causal'), YNF('agent'), YNF('derivation'), YNF('identity'), YNF('precedence'), YNF('necessary'), YNF('possibility'), YNF('algebraic'),
 ('verb name', lambda r: f'=IF(matrix!{C["name form"]}{r}="verb",1,0)'),
]
nn = len(NUM)
matrix = [LABELS + [h for h, *_ in FC] + ['notes'], [''] * nl + [f for _, f, *_ in FC] + ['']] + [r[:nl] + friendly(r[nl:]) + [''] for r in M['rows']]
numeric = [['relation'] + [h for h, _ in NUM]] + [[f'=matrix!A{i}'] + [fn(i) for _, fn in NUM] for i in range(3, nr + 3)]
features = [['column', 'family', 'question', 'values', 'numeric columns']]
for h, fam, q, vals in FC:
    ncols = [n for n, _ in NUM if n == h or n.startswith(h.split()[0] + ' ') or n.startswith('effect:') and h == 'effect on B']
    extra = {'cardinality': ['one B per A', 'one A per B'], 'can occur': ['A alone', 'both', 'B alone', 'neither'], 'A is': ['A thing', 'A process', 'A information'],
             'B is': ['B thing', 'B process'], 'name form': ['verb name']}.get(h)
    features.append([h, fam, q, ' / '.join(vals) if vals else 'A alone · both · B alone · neither, any subset; (x) = sometimes', ', '.join(extra or ncols or [h])])
about = [[x] for x in [
    'Relation Matrix',
    'Every relation from the semanticore long list, plus later additions, described on 23 qualities. The aim is to find the few underlying dimensions the relations vary along, and from them a smaller, principled set.',
    'matrix: the relations in plain words, one row each. Edit here; every quality column has a dropdown except "can occur". Status says whether a relation is in the core set (by axis), folds into a core relation as a synonym, or is still a marginal case.',
    'numeric: the same table as numbers from 0 to 1, computed from matrix by formula, so it follows every edit. yes = 1, sometimes = 0.5, no = 0; a column with several values becomes one numeric column per value. This is the tab to feed to a dimensionality reduction.',
    'features: each quality worded as a question, its allowed values, and the numeric columns it becomes.',
    'A is the first role in the relation as written (the part in "part of"), B the second.',
    'Every value is a first pass by Claude and is meant to be argued with: change any cell, and use the notes column for disputes.',
    'Source: relations.md in the semanticore repo, 2026-09-18.']]
meta = call('GET', f'https://sheets.googleapis.com/v4/spreadsheets/{sid}?fields=sheets.properties')
reqs = [{'addSheet': {'properties': {'sheetId': 10, 'title': 'matrix2', 'index': 0, 'gridProperties': {'rowCount': nr + 3, 'columnCount': nl + nf + 1, 'frozenRowCount': 2, 'frozenColumnCount': 1}}}},
        {'addSheet': {'properties': {'sheetId': 11, 'title': 'numeric', 'index': 1, 'gridProperties': {'rowCount': nr + 2, 'columnCount': nn + 1, 'frozenRowCount': 1, 'frozenColumnCount': 1}}}},
        {'addSheet': {'properties': {'sheetId': 12, 'title': 'features2', 'index': 2, 'gridProperties': {'rowCount': nf + 2, 'columnCount': 5, 'frozenRowCount': 1}}}}]
reqs += [{'deleteSheet': {'sheetId': s['properties']['sheetId']}} for s in meta['sheets'] if s['properties']['title'] in ('matrix', 'features')]
reqs += [{'updateSheetProperties': {'properties': {'sheetId': 10, 'title': 'matrix'}, 'fields': 'title'}},
         {'updateSheetProperties': {'properties': {'sheetId': 12, 'title': 'features'}, 'fields': 'title'}}]
call('POST', f'https://sheets.googleapis.com/v4/spreadsheets/{sid}:batchUpdate', {'requests': reqs}); print('step 1/3: tabs rebuilt', flush=True)
call('POST', f'https://sheets.googleapis.com/v4/spreadsheets/{sid}/values:batchUpdate', {'valueInputOption': 'USER_ENTERED', 'data': [
    {'range': 'matrix!A1', 'values': matrix}, {'range': 'numeric!A1', 'values': numeric}, {'range': 'features!A1', 'values': features}, {'range': 'about!A1', 'values': about}]})
print('step 2/3: values and formulas written', flush=True)
first, last = nl, nl + nf
rgb = lambda r, g, b: {'red': r, 'green': g, 'blue': b}
TEAL, MID, INK = rgb(.06, .43, .42), rgb(.78, .9, .88), rgb(.09, .13, .17)
fmt = [
  {'repeatCell': {'range': {'sheetId': 10, 'startRowIndex': 0, 'endRowIndex': 2}, 'cell': {'userEnteredFormat': {'textFormat': {'bold': True}, 'verticalAlignment': 'BOTTOM', 'backgroundColor': rgb(.93, .95, .96)}}, 'fields': 'userEnteredFormat(textFormat,verticalAlignment,backgroundColor)'}},
  {'repeatCell': {'range': {'sheetId': 10, 'startRowIndex': 0, 'endRowIndex': 1, 'startColumnIndex': first, 'endColumnIndex': last}, 'cell': {'userEnteredFormat': {'textRotation': {'angle': 90}, 'horizontalAlignment': 'CENTER'}}, 'fields': 'userEnteredFormat(textRotation,horizontalAlignment)'}},
  {'repeatCell': {'range': {'sheetId': 10, 'startRowIndex': 1, 'endRowIndex': 2, 'startColumnIndex': first, 'endColumnIndex': last}, 'cell': {'userEnteredFormat': {'textFormat': {'bold': False, 'italic': True, 'fontSize': 8, 'foregroundColor': rgb(.4, .45, .5)}, 'horizontalAlignment': 'CENTER'}}, 'fields': 'userEnteredFormat(textFormat,horizontalAlignment)'}},
  {'repeatCell': {'range': {'sheetId': 10, 'startRowIndex': 2, 'startColumnIndex': first, 'endColumnIndex': last}, 'cell': {'userEnteredFormat': {'horizontalAlignment': 'CENTER', 'textFormat': {'fontSize': 9}}}, 'fields': 'userEnteredFormat(horizontalAlignment,textFormat)'}},
  {'repeatCell': {'range': {'sheetId': 10, 'startRowIndex': 2, 'startColumnIndex': 0, 'endColumnIndex': 1}, 'cell': {'userEnteredFormat': {'textFormat': {'bold': True}}}, 'fields': 'userEnteredFormat.textFormat'}},
  {'repeatCell': {'range': {'sheetId': 10, 'startRowIndex': 2, 'startColumnIndex': 2, 'endColumnIndex': 3}, 'cell': {'userEnteredFormat': {'wrapStrategy': 'CLIP', 'textFormat': {'fontSize': 9}}}, 'fields': 'userEnteredFormat(wrapStrategy,textFormat)'}},
  {'updateDimensionProperties': {'range': {'sheetId': 10, 'dimension': 'COLUMNS', 'startIndex': first, 'endIndex': last}, 'properties': {'pixelSize': 78}, 'fields': 'pixelSize'}},
  {'updateDimensionProperties': {'range': {'sheetId': 10, 'dimension': 'COLUMNS', 'startIndex': 0, 'endIndex': 1}, 'properties': {'pixelSize': 170}, 'fields': 'pixelSize'}},
  {'updateDimensionProperties': {'range': {'sheetId': 10, 'dimension': 'COLUMNS', 'startIndex': 1, 'endIndex': 2}, 'properties': {'pixelSize': 150}, 'fields': 'pixelSize'}},
  {'updateDimensionProperties': {'range': {'sheetId': 10, 'dimension': 'COLUMNS', 'startIndex': 2, 'endIndex': 3}, 'properties': {'pixelSize': 240}, 'fields': 'pixelSize'}},
  {'updateDimensionProperties': {'range': {'sheetId': 10, 'dimension': 'COLUMNS', 'startIndex': nl + 3, 'endIndex': nl + 5}, 'properties': {'pixelSize': 190}, 'fields': 'pixelSize'}},
  {'updateDimensionProperties': {'range': {'sheetId': 10, 'dimension': 'COLUMNS', 'startIndex': last, 'endIndex': last + 1}, 'properties': {'pixelSize': 260}, 'fields': 'pixelSize'}},
  {'updateDimensionProperties': {'range': {'sheetId': 10, 'dimension': 'ROWS', 'startIndex': 0, 'endIndex': 1}, 'properties': {'pixelSize': 110}, 'fields': 'pixelSize'}},
  {'addConditionalFormatRule': {'index': 0, 'rule': {'ranges': [{'sheetId': 10, 'startRowIndex': 2, 'startColumnIndex': first, 'endColumnIndex': last}],
     'booleanRule': {'condition': {'type': 'TEXT_EQ', 'values': [{'userEnteredValue': 'yes'}]}, 'format': {'backgroundColor': TEAL, 'textFormat': {'foregroundColor': rgb(1, 1, 1)}}}}}},
  {'addConditionalFormatRule': {'index': 1, 'rule': {'ranges': [{'sheetId': 10, 'startRowIndex': 2, 'startColumnIndex': first, 'endColumnIndex': last}],
     'booleanRule': {'condition': {'type': 'TEXT_EQ', 'values': [{'userEnteredValue': 'sometimes'}]}, 'format': {'backgroundColor': MID}}}}},
  {'addConditionalFormatRule': {'index': 2, 'rule': {'ranges': [{'sheetId': 10, 'startRowIndex': 2, 'startColumnIndex': first, 'endColumnIndex': last}],
     'booleanRule': {'condition': {'type': 'TEXT_EQ', 'values': [{'userEnteredValue': 'no'}]}, 'format': {'textFormat': {'foregroundColor': rgb(.7, .74, .78)}}}}}},
  {'setBasicFilter': {'filter': {'range': {'sheetId': 10, 'startRowIndex': 1, 'endRowIndex': nr + 2, 'startColumnIndex': 0, 'endColumnIndex': last + 1}}}},
  # numeric
  {'repeatCell': {'range': {'sheetId': 11, 'startRowIndex': 0, 'endRowIndex': 1}, 'cell': {'userEnteredFormat': {'textFormat': {'bold': True}, 'textRotation': {'angle': 90}, 'verticalAlignment': 'BOTTOM', 'horizontalAlignment': 'CENTER', 'backgroundColor': rgb(.93, .95, .96)}}, 'fields': 'userEnteredFormat(textFormat,textRotation,verticalAlignment,horizontalAlignment,backgroundColor)'}},
  {'repeatCell': {'range': {'sheetId': 11, 'startRowIndex': 1, 'startColumnIndex': 1}, 'cell': {'userEnteredFormat': {'horizontalAlignment': 'CENTER', 'textFormat': {'fontFamily': 'Roboto Mono', 'fontSize': 9}, 'numberFormat': {'type': 'NUMBER', 'pattern': '0.0'}}}, 'fields': 'userEnteredFormat(horizontalAlignment,textFormat,numberFormat)'}},
  {'repeatCell': {'range': {'sheetId': 11, 'startRowIndex': 1, 'startColumnIndex': 0, 'endColumnIndex': 1}, 'cell': {'userEnteredFormat': {'textFormat': {'bold': True}}}, 'fields': 'userEnteredFormat.textFormat'}},
  {'updateDimensionProperties': {'range': {'sheetId': 11, 'dimension': 'COLUMNS', 'startIndex': 1, 'endIndex': nn + 1}, 'properties': {'pixelSize': 30}, 'fields': 'pixelSize'}},
  {'updateDimensionProperties': {'range': {'sheetId': 11, 'dimension': 'COLUMNS', 'startIndex': 0, 'endIndex': 1}, 'properties': {'pixelSize': 170}, 'fields': 'pixelSize'}},
  {'updateDimensionProperties': {'range': {'sheetId': 11, 'dimension': 'ROWS', 'startIndex': 0, 'endIndex': 1}, 'properties': {'pixelSize': 110}, 'fields': 'pixelSize'}},
  {'addConditionalFormatRule': {'index': 0, 'rule': {'ranges': [{'sheetId': 11, 'startRowIndex': 1, 'startColumnIndex': 1}],
     'gradientRule': {'minpoint': {'color': rgb(1, 1, 1), 'type': 'NUMBER', 'value': '0'}, 'midpoint': {'color': MID, 'type': 'NUMBER', 'value': '0.5'}, 'maxpoint': {'color': TEAL, 'type': 'NUMBER', 'value': '1'}}}}},
  # features + about
  {'repeatCell': {'range': {'sheetId': 12, 'startRowIndex': 0, 'endRowIndex': 1}, 'cell': {'userEnteredFormat': {'textFormat': {'bold': True}}}, 'fields': 'userEnteredFormat.textFormat'}},
  {'updateDimensionProperties': {'range': {'sheetId': 12, 'dimension': 'COLUMNS', 'startIndex': 2, 'endIndex': 3}, 'properties': {'pixelSize': 460}, 'fields': 'pixelSize'}},
  {'updateDimensionProperties': {'range': {'sheetId': 12, 'dimension': 'COLUMNS', 'startIndex': 3, 'endIndex': 5}, 'properties': {'pixelSize': 300}, 'fields': 'pixelSize'}},
]
for i, (h, fam, q, vals) in enumerate(FC):
    if vals: fmt.append({'setDataValidation': {'range': {'sheetId': 10, 'startRowIndex': 2, 'endRowIndex': nr + 2, 'startColumnIndex': nl + i, 'endColumnIndex': nl + i + 1},
        'rule': {'condition': {'type': 'ONE_OF_LIST', 'values': [{'userEnteredValue': v} for v in vals]}, 'showCustomUi': True, 'strict': True}}})
call('POST', f'https://sheets.googleapis.com/v4/spreadsheets/{sid}:batchUpdate', {'requests': fmt}); print('step 3/3: formatted, dropdowns set', flush=True)
chk = call('GET', f'https://sheets.googleapis.com/v4/spreadsheets/{sid}/values/numeric!A2:AI4')
for r in chk['values']: print(r)
