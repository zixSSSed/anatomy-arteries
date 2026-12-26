"""Этап 4. Затенение на итоговых вершинах: собранная и разобранная модель. python 4_shade.py <proc_dir>"""
import sys, json, time, re
import numpy as np
import meshlib as G
d = sys.argv[1]; t0 = time.time(); meta = json.load(open(d + '/dense2.json', encoding='utf-8')); cnt = json.load(open(d + '/simple.json'))
B = open(d + '/dense2.bin', 'rb').read(); I = np.fromfile(d + '/simple.bin', '<u4'); o = 0; R = []
for m, c in zip(meta, cnt):
    n = m['nv']; f = np.frombuffer(B, '<f4', n * (10 if m['q'] else 7), m['off']); t = I[o:o + c * 3].reshape(-1, 3); o += c * 3
    used = np.unique(t); rm = np.zeros(n, np.int64); rm[used] = np.arange(len(used))
    R.append({**m, 'V': f[:n * 3].reshape(-1, 3)[used].astype(float), 'N': f[n * 3:n * 6].reshape(-1, 3)[used].astype(float), 'K': f[n * 6:n * 7][used], 'Q': f[n * 7:].reshape(-1, 3)[used] if m['q'] else None, 'T': rm[t]})
mir = np.array([-1.0, 1, 1])
slug = lambda n: re.sub(r'^-|-$', '', re.sub(r'[^a-z0-9]+', '-', re.sub(r'[()]', '', n.lower())))
HID = set(json.load(open(d + '/hidden.json')))   # мышцы, убранные на схемах: их тень на соседей не кладём
GUT = {'Ascending colon', 'Descending colon', 'Sigmoid colon', 'Vermiform appendix', 'Duodenum'}
def scene(layers, skip=False):
    V, T, o = [], [], 0
    for r in R:
        if layers == 'gut':
            if r['chunk'] != 'o-gut' and r['name'] not in GUT: continue
        elif r['layer'] not in layers or r['chunk'] == 'o-gut': continue
        if skip and slug(r['name']) in HID: continue
        V.append(r['V']); T.append(r['T'] + o); o += len(r['V'])
        if r['side'] == 'pair': V.append(r['V'] * mir); T.append(r['T'][:, ::-1] + o); o += len(r['V'])
    return np.concatenate(V), np.concatenate(T)
for layer, around in (('bone', ('bone',)), ('muscle', ('bone', 'muscle')), ('organ', ('organ',)), ('gut', 'gut')):
    t1 = time.time(); L = [r for r in R if (r['chunk'] == 'o-gut' if layer == 'gut' else r['layer'] == layer and r['chunk'] != 'o-gut')]; P = np.concatenate([r['V'] for r in L]); N = np.concatenate([r['N'] for r in L]); full = G.ao(P, N, *scene(around, layer == 'muscle'), 0.035, rays=40); o = 0
    for r in L:
        n = len(r['V']); r['A'] = full[o:o + n]; o += n; size = np.ptp(r['V'], axis=0).max()
        r['S'] = G.ao(r['V'], r['N'], r['V'], r['T'], float(np.clip(size * 0.35, 0.008, 0.05)), rays=40)
        if layer == 'organ': r['A'] = r['S']      # соседние органы на схемах часто скрыты
    print('ao', layer, len(P), '%.1fs' % (time.time() - t1), 'mean', round(float(full.mean()), 3))
blob, out, o = [], [], 0
for r in R:
    n = len(r['V']); one = np.ones(n); arrs = [r['V'].astype('<f4'), r['N'].astype('<f4'), np.stack([r.get('A', one), r.get('S', one), r['K']], 1).astype('<f4'), (r['Q'] if r['Q'] is not None else np.zeros((0, 3))).astype('<f4'), r['T'].astype('<u4')]
    out.append({**{k: r[k] for k in ('layer', 'chunk', 'name', 'side', 'q')}, 'nv': n, 'nt': len(r['T']), 'off': o, 'c': r['V'].mean(0).round(5).tolist(), 'lo': r['V'].min(0).round(5).tolist(), 'hi': r['V'].max(0).round(5).tolist()})
    for a in arrs: b = a.tobytes(); blob.append(b); o += len(b)
open(d + '/final.bin', 'wb').write(b''.join(blob)); json.dump(out, open(d + '/final.json', 'w', encoding='utf-8'), ensure_ascii=False)
print('final verts', sum(r['nv'] for r in out), 'tris', sum(r['nt'] for r in out), '%.1fs' % (time.time() - t0))
