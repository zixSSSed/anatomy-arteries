"""Чтение сеток после этапа 2 (подробных) или 4 (итоговых)."""
import json, numpy as np
from scipy.spatial import cKDTree
class Dense:
    def __init__(s, d):
        s.meta = json.load(open(d + '/dense.json', encoding='utf-8')); s.B = open(d + '/dense.bin', 'rb').read(); s.ix = {}
        for m in s.meta: s.ix.setdefault(m['name'], m)
    def get(s, name, left=False):
        m = s.ix[name]; n = m['nv']; f = np.frombuffer(s.B, '<f4', n * 6, m['off']).astype(float) ; v = f[:n * 3].reshape(-1, 3) * 1000; nr = f[n * 3:].reshape(-1, 3)
        t = np.frombuffer(s.B, '<u4', m['nt'] * 3, m['off'] + n * 28 + (n * 12 if m['q'] else 0)).reshape(-1, 3).astype(np.int64)
        if left: v = v * [-1, 1, 1]; nr = nr * [-1, 1, 1]; t = t[:, ::-1]
        return v, nr, t
def loops(t):
    """граничные контуры открытой сетки"""
    e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]); k = np.sort(e, 1); u, inv, c = np.unique(k, axis=0, return_inverse=True, return_counts=True)
    b = e[c[inv.reshape(-1)] == 1]; nx = {}
    for a, z in b: nx.setdefault(a, []).append(z)
    res = []; seen = set()
    for a in list(nx):
        if a in seen: continue
        L = [a]; seen.add(a); c_ = a
        while True:
            n = [q for q in nx.get(c_, []) if q not in seen]
            if not n: break
            c_ = n[0]; L.append(c_); seen.add(c_)
        if len(L) > 3: res.append(np.array(L))
    return res
