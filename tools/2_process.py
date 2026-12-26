"""Этап 2. Сшивка, сглаживание грубых деталей, волокна мышц. python 2_process.py <raw_dir> <out_dir>"""
import sys, json, time, os
import numpy as np
from concurrent.futures import ProcessPoolExecutor
import meshlib as G
MODE = {'Internal intercostal muscles': (0, -0.5, 0.86), 'Iliotibial tract': (0, 0, 1), 'Inguinal ligament': (0.75, -0.3, -0.6)}
FINE = ('b-arm', 'b-leg', 'b-skull', 'b-neck', 'm-head')

def work(job):
    p, v, t, km, em, org, ins = job
    v = v.astype(np.float64); km = km.astype(float)
    sep = np.zeros(len(v)); sep[t[em > 0].reshape(-1)] = 1                      # зубы и бронхи не сшиваем с основной деталью
    vv, t, ok, _ = G.weld(np.c_[v, sep * 10], t); v = vv[:, :3]; tooth = (vv[:, 3] > 5).astype(float); km = km[ok]
    used = np.unique(t); remap = np.full(len(v), -1); remap[used] = np.arange(len(used)); v, tooth, t = v[used], tooth[used], remap[t]
    if G.signed_volume(v - v.mean(0), t) < 0: t = t[:, ::-1]
    mask = G.vertex_mask(len(v), t, km); lv = 0; lim = 0.08 if p['chunk'] in FINE else 0.17
    while lv < 2 and len(v) < 6000 and G.facet_error(v, t) > lim:
        v, t, (mask, tooth) = G.subdivide(v, t, mask, tooth); lv += 1
    q = None
    if p['layer'] == 'muscle': q = G.fibres(v, t, org, ins, tendon=mask if p['name'] == 'Diaphragm' else None, mode=MODE.get(p['name']))
    return v, t, G.normals(v, t), np.where(tooth > .5, 2.0, mask), q, lv

def tidy(v, t):
    """закрыть мелкие щели между областями кожи и слегка сгладить стыки"""
    from parts_io import loops
    for L in loops(t):
        if len(L) > 60 and np.abs(v[L, 0]).max() < 2e-3: continue       # срединный срез оставляем открытым
        if len(L) <= 60: t = np.r_[t, np.stack([np.full(len(L), len(v)), np.roll(L, -1), L], 1)]; v = np.r_[v, v[L].mean(0)[None]]
    u, _ = G.edges(t); n = len(v)
    for lam in (.5, -.52, .5, -.52, .5, -.52):
        s = np.zeros_like(v); c = np.zeros(n)
        for a, b in ((0, 1), (1, 0)): c += np.bincount(u[:, a], minlength=n)
        for k in range(3): s[:, k] = np.bincount(u[:, 0], v[u[:, 1], k], n) + np.bincount(u[:, 1], v[u[:, 0], k], n)
        d = s / np.maximum(c, 1)[:, None] - v; d[np.abs(v[:, 0]) < 1e-6, 0] = 0; v = v + lam * d
    return v, t

if __name__ == '__main__':
    raw, out = sys.argv[1], sys.argv[2]; os.makedirs(out, exist_ok=True); t0 = time.time()
    Z = np.load(raw + '/parts.npz'); parts = json.load(open(raw + '/parts.json', encoding='utf-8')); e = np.zeros((0, 3))
    jobs = [(p, Z[p['key'] + 'v'], Z[p['key'] + 't'], Z[p['key'] + 'k'], Z[p['key'] + 'e'], Z[p['key'] + 'o'] if p['layer'] == 'muscle' else e, Z[p['key'] + 'i'] if p['layer'] == 'muscle' else e) for p in parts]
    with ProcessPoolExecutor(10) as ex: res = list(ex.map(work, jobs, chunksize=4))
    # кожа для контура тела
    v, t, _, _ = G.weld(Z['skinv'].astype(np.float64), Z['skint'], 4e-4)
    if G.signed_volume(v - v.mean(0), t) < 0: t = t[:, ::-1]
    v[np.abs(v[:, 0]) < 6e-4, 0] = 0; v, t = tidy(v, t); v, t, _ = G.subdivide(v, t); v, t, _ = G.subdivide(v, t)
    res.append((v, t, G.normals(v, t), np.zeros(len(v)), None, 1)); parts.append({'layer': 'skin', 'chunk': 'skin', 'name': 'Skin', 'side': 'pair'})
    # плоский двоичный файл для Node: позиции, нормали, маска, волокна, индексы
    meta, blob, o = [], [], 0
    for p, (v, t, n, m, q, lv) in zip(parts, res):
        d = {k: p[k] for k in ('layer', 'chunk', 'name', 'side')}; d['nv'] = len(v); d['nt'] = len(t); d['off'] = o
        for a in (v.astype('<f4'), n.astype('<f4'), m.astype('<f4'), (q if q is not None else np.zeros((0, 3))).astype('<f4'), t.astype('<u4')): b = a.tobytes(); blob.append(b); o += len(b)
        d['q'] = q is not None; meta.append(d)
    open(out + '/dense.bin', 'wb').write(b''.join(blob)); json.dump(meta, open(out + '/dense.json', 'w', encoding='utf-8'), ensure_ascii=False)
    print('verts', sum(m['nv'] for m in meta), 'subdivided', sum(r[5] > 0 for r in res), 'skin bbox', v.min(0).round(3), v.max(0).round(3), '%.1fs' % (time.time() - t0))
