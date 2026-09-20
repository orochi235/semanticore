# Draw the relation matrix several ways, from out/analysis.json (run analyze.py first) and the live matrix tab.
# Writes out/plots/*.png. Needs numpy, scipy, scikit-learn, matplotlib.
import json
from sheets import OUT, get
import numpy as np, matplotlib
matplotlib.use('Agg'); import matplotlib.pyplot as plt
from scipy.cluster.hierarchy import linkage, leaves_list, dendrogram
from sklearn.manifold import MDS

A = json.load(open(OUT / 'analysis.json'))
names, feats, axes, status = A['names'], A['feats'], A['axes'], A['status']
X = np.array(A['X']); pcs = np.array(A['pcs']); Vt = np.array(A['Vt']); var = A['var']
P = OUT / 'plots'; P.mkdir(exist_ok=True)
AXES = ['classification', 'composition', 'condition', 'reference', 'dependence', 'effect', 'time', 'contrast', 'realization']
cmap = plt.get_cmap('tab10')
COLOR = {a: cmap(i) for a, i in zip(AXES, [0, 1, 2, 3, 4, 5, 6, 9, 8])}
COLOR[''] = (0.6, 0.6, 0.6, 1)  # tab10's own gray is skipped above so it can mean no axis
MARK = {'core': ('o', 60), 'provisional': ('D', 45), 'folded': ('o', 22), 'marginal': ('x', 40)}
STEPS = 7; step = 0
def done(name):
    global step; step += 1
    print(f'{step}/{STEPS} {name}', flush=True)

def ends(i, k=3):
    o = np.argsort(Vt[i])
    return ', '.join(feats[j] for j in o[::-1][:k]), ', '.join(feats[j] for j in o[:k])

def scatter(xy, title, xlabel, ylabel, file, arrows=None):
    fig, ax = plt.subplots(figsize=(15, 11), dpi=130)
    for i, n in enumerate(names):
        m, s = MARK.get(status[i], ('o', 30))
        ax.scatter(xy[i, 0], xy[i, 1], s=s, marker=m, color=COLOR[axes[i]], zorder=3)
        ax.annotate(n, xy[i], fontsize=7.2, xytext=(4, 3), textcoords='offset points', color=COLOR[axes[i]], zorder=4,
                    fontweight='bold' if status[i] == 'core' else 'normal')
    if arrows is not None:
        L, scale = arrows
        top = np.argsort(-np.hypot(L[:, 0], L[:, 1]))[:14]
        for j in top:
            ax.annotate('', xy=L[j] * scale, xytext=(0, 0), arrowprops=dict(arrowstyle='->', color='#556', lw=1.1), zorder=2)
            ax.text(*(L[j] * scale * 1.08), feats[j], fontsize=8.5, color='#334', ha='center', va='center', zorder=5,
                    bbox=dict(boxstyle='round,pad=0.15', fc='white', ec='none', alpha=0.8))
    for a in AXES + ['']:
        ax.scatter([], [], color=COLOR[a], s=40, label=a or 'no axis (marginal)')
    for st, (m, s) in MARK.items():
        ax.scatter([], [], color='#555', marker=m, s=s, label=st)
    ax.legend(loc='upper left', fontsize=8.5, frameon=False, bbox_to_anchor=(1.0, 1.0))
    ax.axhline(0, color='#ccd3da', lw=0.8, zorder=1); ax.axvline(0, color='#ccd3da', lw=0.8, zorder=1)
    ax.set_xlabel(xlabel, fontsize=10); ax.set_ylabel(ylabel, fontsize=10); ax.set_title(title, fontsize=12, loc='left')
    for s in ['top', 'right']: ax.spines[s].set_visible(False)
    fig.tight_layout(); fig.savefig(P / file); plt.close(fig)
    done(file)

# Names for each component's two ends, read off its loadings and its extreme relations. A component's sign is
# arbitrary, so each is flipped to put its anchor relation on the + side; if an anchor stops sitting near its end
# after the sheet changes, the name no longer fits and needs rereading from analyze.py's output.
PCNAME = [('doing', 'being', 'alias of'), ('sameness', 'reference', 'describes'),
          ('records', 'control', 'constrains'), ('symmetry', 'nesting', 'step of')]
for i, (_, _, anchor) in enumerate(PCNAME):
    if pcs[names.index(anchor), i] < 0: pcs[:, i] *= -1; Vt[i] *= -1

def pclabel(i):
    lo, hi, _ = PCNAME[i]
    return f'PC{i + 1} ({var[i] * 100:4.1f}%):   {lo}  ←→  {hi}'

n = len(names)
scatter(pcs[:, :2], f'{n} relations on PC1 and PC2, colored by axis in relations.md', pclabel(0), pclabel(1), 'pc12_axis.png')
scatter(pcs[:, 2:4], f'{n} relations on PC3 and PC4, colored by axis in relations.md', pclabel(2), pclabel(3), 'pc34_axis.png')
scatter(pcs[:, :2], 'Biplot: PC1 and PC2, with the 14 qualities that pull hardest', pclabel(0), pclabel(1), 'biplot.png',
        arrows=(Vt[:2].T, np.abs(pcs[:, :2]).max() / np.abs(Vt[:2]).max() * 0.85))

# Clustered heatmap: relations × qualities, both reordered by Ward clustering.
rl = linkage(X, 'ward'); cl = linkage(X.T, 'ward')
fig = plt.figure(figsize=(14, 22), dpi=120)
axd = fig.add_axes([0.02, 0.06, 0.10, 0.86]); dr = dendrogram(rl, orientation='left', no_labels=True, ax=axd, color_threshold=0, above_threshold_color='#889'); axd.axis('off')
axt = fig.add_axes([0.30, 0.925, 0.60, 0.06]); dc = dendrogram(cl, no_labels=True, ax=axt, color_threshold=0, above_threshold_color='#889'); axt.axis('off')
ro, co = dr['leaves'][::-1], dc['leaves']
axh = fig.add_axes([0.30, 0.06, 0.60, 0.86])
axh.imshow(X[np.ix_(ro, co)], aspect='auto', cmap='Blues', vmin=0, vmax=1, interpolation='nearest')
axh.set_yticks(range(len(ro))); axh.set_yticklabels([names[i] for i in ro], fontsize=7.5)
for t, i in zip(axh.get_yticklabels(), ro): t.set_color(COLOR[axes[i]]); t.set_fontweight('bold' if status[i] == 'core' else 'normal')
axh.set_xticks(range(len(co))); axh.set_xticklabels([feats[j] for j in co], fontsize=8, rotation=60, ha='right')
fig.suptitle('Relations × qualities, both clustered (Ward). Darker = more; labels colored by axis', x=0.02, ha='left', fontsize=12)
fig.savefig(P / 'heatmap.png'); plt.close(fig); done('heatmap.png')

# Multiple correspondence analysis on the matrix tab's own categories, not the 0..1 collapse.
mat = get('matrix!A1:AC200', 'UNFORMATTED_VALUE'); hdr = [h.split(' · ')[0] for h in mat[0][6:]]
rows = {r[0]: r[6:] + [''] * (len(hdr) - len(r[6:])) for r in mat[2:] if r and r[0]}
cols = []; labels = []
for j, h in enumerate(hdr):
    if h == 'can occur':  # a set of regions; one indicator per region, parenthesized ones counted as present
        for reg in ['subject alone', 'both', 'object alone', 'neither']:
            cols.append([1.0 if reg in str(rows[nm][j]) else 0.0 for nm in names]); labels.append(f'{h}: {reg}')
            cols.append([0.0 if reg in str(rows[nm][j]) else 1.0 for nm in names]); labels.append(f'{h}: not {reg}')
        continue
    vals = sorted({str(rows[nm][j]) for nm in names})
    for v in vals:
        cols.append([1.0 if str(rows[nm][j]) == v else 0.0 for nm in names]); labels.append(f'{h}: {v or "blank"}')
Z = np.array(cols).T
Z = Z[:, Z.sum(0) > 0]
Pm = Z / Z.sum(); r = Pm.sum(1); c = Pm.sum(0)
S = (Pm - np.outer(r, c)) / np.sqrt(np.outer(r, c))
U, s, Vt2 = np.linalg.svd(S, full_matrices=False)
F = (U * s) / np.sqrt(r)[:, None]; inertia = s ** 2 / (s ** 2).sum()
G = (Vt2.T * s) / np.sqrt(c)[:, None]; lab_kept = [l for l, k in zip(labels, np.array(cols).sum(1) > 0) if k]
def mlabel(d):
    o = np.argsort(G[:, d]); return f'dimension {d + 1} ({inertia[d] * 100:4.1f}%):  − {", ".join(lab_kept[i] for i in o[:3])}   ←→   + {", ".join(lab_kept[i] for i in o[::-1][:3])}'
scatter(F[:, :2], 'Multiple correspondence analysis on the matrix tab’s categories', mlabel(0), mlabel(1), 'mca.png')

# MDS on a matching distance: the mean difference between two relations' 0..1 answers.
D = np.abs(X[:, None, :] - X[None, :, :]).mean(2)
xy = MDS(n_components=2, dissimilarity='precomputed', random_state=0, n_init=8).fit_transform(D)
scatter(xy, 'Multidimensional scaling: close = answers the same questions the same way', 'MDS 1 (no fixed meaning)', 'MDS 2 (no fixed meaning)', 'mds.png')

# Which qualities move together.
C = np.corrcoef(X.T); o = leaves_list(linkage(X.T, 'average', metric='correlation'))
fig, ax = plt.subplots(figsize=(13, 11.5), dpi=130)
im = ax.imshow(C[np.ix_(o, o)], cmap='RdBu_r', vmin=-1, vmax=1)
ax.set_xticks(range(len(o))); ax.set_xticklabels([feats[j] for j in o], rotation=60, ha='right', fontsize=8.5)
ax.set_yticks(range(len(o))); ax.set_yticklabels([feats[j] for j in o], fontsize=8.5)
for a in range(len(o)):
    for b in range(len(o)):
        v = C[o[a], o[b]]
        if a != b and abs(v) >= 0.4: ax.text(b, a, f'{v:+.1f}', ha='center', va='center', fontsize=6.5, color='white' if abs(v) > 0.7 else '#222')
fig.colorbar(im, fraction=0.04, pad=0.02, label='correlation across relations')
ax.set_title('Which qualities move together (|r| ≥ 0.4 printed)', fontsize=12, loc='left')
fig.tight_layout(); fig.savefig(P / 'qualities_corr.png'); plt.close(fig); done('qualities_corr.png')
