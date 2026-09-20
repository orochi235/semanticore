import json
from sheets import SID, OUT, HERE, call, get
sid = SID
hdr = call('GET', f'https://sheets.googleapis.com/v4/spreadsheets/{sid}/values/matrix!G1:AC1')['values'][0]
feat = call('GET', f'https://sheets.googleapis.com/v4/spreadsheets/{sid}/values/features!A1:F40')['values']
def col(i):
    s = ''; i += 1
    while i: i, r = divmod(i - 1, 26); s = chr(65 + r) + s
    return s
NOTHING = {'cardinality': 'many-to-many', 'can occur': 'subject alone · both · object alone · neither', 'subject is': 'thing', 'object is': 'thing', 'effect on object': 'none', 'name form': 'phrase'}
cells, rule = [], {}
for i, h in enumerate(hdr):
    c = col(6 + i); rng = f'{c}$3:{c}'
    if h in NOTHING:
        f = f'=\"{h} · \"&(COUNTA({rng})-COUNTIF({rng},\"{NOTHING[h]}\"))'; rule[h] = f'rows not "{NOTHING[h]}"'
    else:
        f = f'=\"{h} · \"&(COUNTIF({rng},\"yes\")+COUNTIF({rng},\"sometimes\"))'; rule[h] = 'rows marked yes or sometimes'
    cells.append(f)
fe = [['counted in the header']] + [[rule.get(r[0], '')] for r in feat[1:]]
call('POST', f'https://sheets.googleapis.com/v4/spreadsheets/{sid}:batchUpdate', {'requests': [{'appendDimension': {'sheetId': 12, 'dimension': 'COLUMNS', 'length': 1}}, {'updateDimensionProperties': {'range': {'sheetId': 12, 'dimension': 'COLUMNS', 'startIndex': 5, 'endIndex': 6}, 'properties': {'pixelSize': 260}, 'fields': 'pixelSize'}}, {'repeatCell': {'range': {'sheetId': 12, 'startRowIndex': 0, 'endRowIndex': 1, 'startColumnIndex': 5, 'endColumnIndex': 6}, 'cell': {'userEnteredFormat': {'textFormat': {'bold': True}}}, 'fields': 'userEnteredFormat.textFormat'}}]})
call('POST', f'https://sheets.googleapis.com/v4/spreadsheets/{sid}/values:batchUpdate', {'valueInputOption': 'USER_ENTERED', 'data': [
    {'range': 'matrix!G1', 'values': [cells]}, {'range': 'features!F1', 'values': fe}]})
out = call('GET', f'https://sheets.googleapis.com/v4/spreadsheets/{sid}/values/matrix!G1:AC1')['values'][0]
print(' | '.join(out))
