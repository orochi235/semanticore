# Pull the numeric tab, run PCA and hierarchical clustering, compare clusters with the core axes.
import json
from sheets import SID, OUT, HERE, call, get
import numpy as np
from scipy.cluster.hierarchy import linkage, fcluster
from sklearn.metrics import silhouette_score, adjusted_rand_score
num = get('numeric!A1:AZ200', 'UNFORMATTED_VALUE'); mat = get('matrix!A3:F200', 'UNFORMATTED_VALUE')
print('1/4 pulled', len(num) - 1, 'relations', flush=True)
feats = num[0][1:]; names = [r[0] for r in num[1:]]
X = np.array([[float(v) if v != '' else 0.0 for v in r[1:len(feats) + 1]] for r in num[1:]])
keep = X.std(0) > 0; feats = [f for f, k in zip(feats, keep) if k]; X = X[:, keep]
status = {r[0]: (r[4], r[5] if len(r) > 5 else '') for r in mat}
# axis for each relation: its own if core; the axis of its fold target if folded
core_axis = {n: s[1] for n, s in status.items() if s[0] in ('core', 'provisional')}
def axis_of(n):
    st, home = status[n]
    if st in ('core', 'provisional'): return home
    if st == 'folded': return core_axis.get(home.replace(' (reversed)', ''), '')
    return ''
axes = [axis_of(n) for n in names]
# PCA
Xc = X - X.mean(0); U, s, Vt = np.linalg.svd(Xc, full_matrices=False)
var = s ** 2 / (s ** 2).sum(); pcs = Xc @ Vt[:4].T
print('2/4 PCA: variance explained by the first 8 components:', ' '.join(f'{v * 100:4.1f}%' for v in var[:8]), flush=True)
print(f'         cumulative: 2 → {var[:2].sum() * 100:4.1f}%, 4 → {var[:4].sum() * 100:4.1f}%, 6 → {var[:6].sum() * 100:4.1f}%, 10 → {var[:10].sum() * 100:4.1f}%')
for i in range(4):
    order = np.argsort(Vt[i])
    neg = ', '.join(f'{feats[j]} {Vt[i][j]:+.2f}' for j in order[:4]); pos = ', '.join(f'{feats[j]} {Vt[i][j]:+.2f}' for j in order[::-1][:4])
    lo = ', '.join(names[j] for j in np.argsort(pcs[:, i])[:5]); hi = ', '.join(names[j] for j in np.argsort(pcs[:, i])[::-1][:5])
    print(f'  PC{i + 1}: + {pos}\n        − {neg}\n        high: {hi}\n        low:  {lo}')
# clustering
Z = linkage(X, 'ward')
print('3/4 clustering: silhouette by number of groups (higher = cleaner separation)', flush=True)
sil = {}
for k in range(4, 17):
    lab = fcluster(Z, k, 'maxclust'); sil[k] = silhouette_score(X, lab)
    print(f'  k={k:2d}  silhouette {sil[k]:.3f}')
best = max(sil, key=sil.get)
mask = np.array([a != '' for a in axes])
for k in sorted({9, best}):
    lab = fcluster(Z, k, 'maxclust')
    ari = adjusted_rand_score(np.array(axes)[mask], lab[mask])
    print(f'\n  k={k}: agreement with the nine axes (adjusted Rand, 0 = chance, 1 = identical): {ari:.2f}')
    for c in range(1, k + 1):
        members = [names[i] for i in range(len(names)) if lab[i] == c]
        ax = {}
        for i in range(len(names)):
            if lab[i] == c and axes[i]: ax[axes[i]] = ax.get(axes[i], 0) + 1
        axs = ', '.join(f'{a} {n}' for a, n in sorted(ax.items(), key=lambda x: -x[1]))
        print(f'   group {c:2d} ({len(members):2d}) [{axs}]: {", ".join(members)}')
lab9 = fcluster(Z, 9, 'maxclust'); labb = fcluster(Z, best, 'maxclust')
json.dump({'names': names, 'axes': axes, 'status': [status[n][0] for n in names], 'pcs': pcs.tolist(), 'var': var.tolist(), 'k9': lab9.tolist(), 'kbest': labb.tolist(), 'best': int(best), 'feats': feats, 'Vt': Vt[:4].tolist(), 'X': X.tolist()}, open(OUT / 'analysis.json', 'w'))
print('4/4 saved', flush=True)
