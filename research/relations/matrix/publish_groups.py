import json
from sheets import SID, OUT, HERE, call, get
import numpy as np, matplotlib
matplotlib.use('Agg'); import matplotlib.pyplot as plt
A = json.load(open(OUT / 'analysis.json')); sid = SID
GROUP = {1: 'acts on another', 2: 'sequence of events', 3: 'information about', 4: 'either-or', 5: 'laws and units',
         6: 'same kind or same thing', 7: 'needs, enables, controls', 8: 'lineage and replacement', 9: 'attached to or realized by'}
names, pcs, k9 = A['names'], np.array(A['pcs']), A['k9']
# plot
fig, ax = plt.subplots(figsize=(15, 11), dpi=130)
cmap = plt.get_cmap('tab10')
for g in range(1, 10):
    idx = [i for i in range(len(names)) if k9[i] == g]
    ax.scatter(pcs[idx, 0], pcs[idx, 1], s=38, color=cmap(g - 1), label=f'{g}. {GROUP[g]} ({len(idx)})', zorder=3)
    for i in idx:
        ax.annotate(names[i], (pcs[i, 0], pcs[i, 1]), fontsize=7.2, xytext=(4, 3), textcoords='offset points', color=cmap(g - 1), zorder=4)
v = A['var']
ax.set_xlabel(f'PC1 ({v[0] * 100:.1f}%): things and information  ←→  events and verbs', fontsize=10)
ax.set_ylabel(f'PC2 ({v[1] * 100:.1f}%): about something else  ←→  same kind, by definition', fontsize=10)
ax.axhline(0, color='#ccd3da', lw=0.8, zorder=1); ax.axvline(0, color='#ccd3da', lw=0.8, zorder=1)
ax.legend(loc='upper left', fontsize=8.5, frameon=False, bbox_to_anchor=(1.0, 1.0))
ax.set_title('91 relations on the first two principal components, colored by cluster (Ward, k = 9)', fontsize=12, loc='left')
for s in ['top', 'right']: ax.spines[s].set_visible(False)
fig.tight_layout(); fig.savefig(OUT / 'pca.png')
print('plot saved', flush=True)
# sheet tab
meta = call('GET', f'https://sheets.googleapis.com/v4/spreadsheets/{sid}?fields=sheets.properties')
reqs = [{'deleteSheet': {'sheetId': 13}}] if any(s['properties']['sheetId'] == 13 for s in meta['sheets']) else []
reqs.append({'addSheet': {'properties': {'sheetId': 13, 'title': 'groups', 'index': 2, 'gridProperties': {'rowCount': len(names) + 20, 'columnCount': 10, 'frozenRowCount': 1, 'frozenColumnCount': 3}}}})
call('POST', f'https://sheets.googleapis.com/v4/spreadsheets/{sid}:batchUpdate', {'requests': reqs})
inv = {r[0]: r[1] for r in get('matrix!A3:B200')}
# Opposites share a row: the second of each pair is squashed to 1px, like the folded names, unless it is core.
PAIRS = [('starts', 'ends'), ('contained in', 'independent of'), ('produces', 'consumes'), ('enables', 'prevents'), ('alternative to', 'complements'),
         ('reverts', 'restores'), ('merges', 'fork of'), ('synonym of', 'opposite of'), ('overrides', 'default of'), ('triggers', 'inhibits')]
opp = {**dict(PAIRS), **{b: a for a, b in PAIRS}}
order = sorted(range(len(names)), key=lambda i: (k9[i], -pcs[i, 0]))
rows = [['relation', 'from the other end', 'opposite', 'group', 'group name', 'axis now', 'status', 'PC1', 'PC2', 'PC3']] + \
       [[names[i], '' if inv[names[i]] == names[i] else inv[names[i]], opp.get(names[i], ''), k9[i], GROUP[k9[i]], A['axes'][i], A['status'][i], round(pcs[i, 0], 2), round(pcs[i, 1], 2), round(pcs[i, 2], 2)] for i in order]
call('POST', f'https://sheets.googleapis.com/v4/spreadsheets/{sid}/values:batchUpdate', {'valueInputOption': 'RAW', 'data': [{'range': 'groups!A1', 'values': rows}]})
fmt = [{'repeatCell': {'range': {'sheetId': 13, 'startRowIndex': 0, 'endRowIndex': 1}, 'cell': {'userEnteredFormat': {'textFormat': {'bold': True}, 'backgroundColor': {'red': .93, 'green': .95, 'blue': .96}}}, 'fields': 'userEnteredFormat(textFormat,backgroundColor)'}},
       {'repeatCell': {'range': {'sheetId': 13, 'startRowIndex': 1, 'startColumnIndex': 7, 'endColumnIndex': 10}, 'cell': {'userEnteredFormat': {'numberFormat': {'type': 'NUMBER', 'pattern': '+0.00;-0.00;0.00'}, 'textFormat': {'fontFamily': 'Roboto Mono'}, 'horizontalAlignment': 'RIGHT'}}, 'fields': 'userEnteredFormat(numberFormat,textFormat,horizontalAlignment)'}},
       {'updateDimensionProperties': {'range': {'sheetId': 13, 'dimension': 'COLUMNS', 'startIndex': 0, 'endIndex': 1}, 'properties': {'pixelSize': 170}, 'fields': 'pixelSize'}},
       {'updateDimensionProperties': {'range': {'sheetId': 13, 'dimension': 'COLUMNS', 'startIndex': 1, 'endIndex': 2}, 'properties': {'pixelSize': 170}, 'fields': 'pixelSize'}},
       {'updateDimensionProperties': {'range': {'sheetId': 13, 'dimension': 'COLUMNS', 'startIndex': 2, 'endIndex': 3}, 'properties': {'pixelSize': 150}, 'fields': 'pixelSize'}},
       {'updateDimensionProperties': {'range': {'sheetId': 13, 'dimension': 'COLUMNS', 'startIndex': 4, 'endIndex': 5}, 'properties': {'pixelSize': 200}, 'fields': 'pixelSize'}}]
# banding by group
prev, start = None, 1
bands = []
for r, i in enumerate(order, start=1):
    if k9[i] != prev:
        if prev is not None: bands.append((start, r, prev))
        prev, start = k9[i], r
bands.append((start, len(order) + 1, prev))
for a, b, g in bands:
    if g % 2 == 0: fmt.append({'repeatCell': {'range': {'sheetId': 13, 'startRowIndex': a, 'endRowIndex': b}, 'cell': {'userEnteredFormat': {'backgroundColor': {'red': .96, 'green': .97, 'blue': .98}}}, 'fields': 'userEnteredFormat.backgroundColor'}})
squash = {n for n, st in zip(names, A['status']) if st == 'folded'} | {b for a, b in PAIRS if A['status'][names.index(b)] != 'core'}
fmt += [{'updateDimensionProperties': {'range': {'sheetId': 13, 'dimension': 'ROWS', 'startIndex': r, 'endIndex': r + 1}, 'properties': {'pixelSize': 1}, 'fields': 'pixelSize'}}
        for r, i in enumerate(order, start=1) if names[i] in squash]
call('POST', f'https://sheets.googleapis.com/v4/spreadsheets/{sid}:batchUpdate', {'requests': fmt})
print('groups tab written', flush=True)
