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
