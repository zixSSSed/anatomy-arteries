"""Геометрия: сшивка вершин, сглаживающее подразбиение, волокна мышц, трассировка лучей для затенения."""
import numpy as np
from numba import njit, prange
from scipy import sparse
from scipy.sparse.linalg import spsolve
from scipy.sparse.csgraph import connected_components, dijkstra
from scipy.spatial import cKDTree

def weld(v, t, tol=2e-5, *attrs):
    key = np.round(v / tol).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1); t = inv[t]
    ok = (t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])
    return v[first], t[ok], ok, [a[first] for a in attrs]

def normals(v, t):
    a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]
    fn = np.cross(b - a, c - a); n = np.zeros_like(v)
    for i in range(3):
        p, q, r = v[t[:, i]], v[t[:, (i + 1) % 3]], v[t[:, (i + 2) % 3]]
        e1, e2 = q - p, r - p
        w = np.arccos(np.clip((e1 * e2).sum(1) / (np.linalg.norm(e1, axis=1) * np.linalg.norm(e2, axis=1) + 1e-20), -1, 1))
        u = fn / (np.linalg.norm(fn, axis=1, keepdims=True) + 1e-20)
        for k in range(3): n[:, k] += np.bincount(t[:, i], (u[:, k] * w), minlength=len(v))
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-20)

def signed_volume(v, t):
    return np.einsum('ij,ij->i', v[t[:, 0]], np.cross(v[t[:, 1]], v[t[:, 2]])).sum() / 6

def edges(t):
    e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), axis=1)
    u, inv = np.unique(e, axis=0, return_inverse=True)
    return u, inv.reshape(-1)

def facet_error(v, t):
    """насколько заметна огранка: стрела прогиба на ребре, мм"""
    u, inv = edges(t); n = normals(v, t)
    L = np.linalg.norm(v[u[:, 0]] - v[u[:, 1]], axis=1); d = np.clip((n[u[:, 0]] * n[u[:, 1]]).sum(1), -1, 1)
    return np.percentile(L * np.arccos(d) / 8 * 1000, 85)

def subdivide(v, t, *attrs):
    """подразбиение по кривым PN-треугольникам: исходные вершины остаются на месте, силуэт становится гладким"""
    n = normals(v, t); u, inv = edges(t); a, b = u[:, 0], u[:, 1]
    w12 = ((v[b] - v[a]) * n[a]).sum(1, keepdims=True); w21 = ((v[a] - v[b]) * n[b]).sum(1, keepdims=True)
    m = (v[a] + v[b]) / 2 - (w12 * n[a] + w21 * n[b]) / 8
    F = len(t); e0, e1, e2 = inv[:F] + len(v), inv[F:2 * F] + len(v), inv[2 * F:] + len(v)
    nt = np.concatenate([np.stack([t[:, 0], e0, e2], 1), np.stack([t[:, 1], e1, e0], 1), np.stack([t[:, 2], e2, e1], 1), np.stack([e0, e1, e2], 1)])
    return np.concatenate([v, m]), nt, [np.concatenate([x, (x[a] + x[b]) / 2]) for x in attrs]

def vertex_mask(nv, t, facemask):
    s = np.zeros(nv); c = np.zeros(nv)
    for i in range(3): s += np.bincount(t[:, i], facemask, minlength=nv); c += np.bincount(t[:, i], minlength=nv)
    return s / np.maximum(c, 1)

@njit(cache=True)
def _transport(order, indptr, indices, h, q, fixed):
    for v in order:
        if fixed[v]: continue
        w = 0.0; x = y = z = 0.0
        for k in range(indptr[v], indptr[v + 1]):
            j = indices[k]
            d = (h[v] - h[j]) if h[v] >= 0.5 else (h[j] - h[v])
            if d > 0 and fixed[j]:
                w += d; x += d * q[j, 0]; y += d * q[j, 1]; z += d * q[j, 2]
        if w > 0:
            q[v, 0] = x / w; q[v, 1] = y / w; q[v, 2] = z / w; fixed[v] = True

@njit(cache=True)
def _spread(indptr, indices, q, fixed):
    """места прикрепления: продолжить волокна от уже рассчитанных соседей"""
    n = len(fixed)
    for _ in range(400):
        new = []
        for v in range(n):
            if fixed[v]: continue
            w = 0.0; x = y = z = 0.0
            for k in range(indptr[v], indptr[v + 1]):
                j = indices[k]
                if fixed[j]: w += 1; x += q[j, 0]; y += q[j, 1]; z += q[j, 2]
            if w > 0: q[v, 0] = x / w; q[v, 1] = y / w; q[v, 2] = z / w; new.append(v)
        if len(new) == 0: break
        for v in new: fixed[v] = True

def fibres(v, t, org, ins, tendon=None, mode=None):
    """для каждой вершины - точка на середине мышцы, через которую проходит её волокно"""
    if mode is not None:
        d = np.asarray(mode, float); d /= np.linalg.norm(d); return v - np.outer(v @ d, d)
    N = len(v); u, _ = edges(t)
    A = sparse.coo_matrix((np.ones(len(u) * 2), (np.r_[u[:, 0], u[:, 1]], np.r_[u[:, 1], u[:, 0]])), (N, N)).tocsr()
    nc, lab = connected_components(A, directed=False)
    lo = np.zeros(N, bool); hi = np.zeros(N, bool)
    if len(org): lo = cKDTree(org).query(v)[0] < 0.0035
    if len(ins): hi = cKDTree(ins).query(v)[0] < 0.0035
    both = lo & hi; lo &= ~both; hi &= ~both
    if tendon is not None: hi = tendon > 0.5; lo[:] = False
    for c in range(nc):
        i = np.where(lab == c)[0]
        if len(i) < 4: continue
        if tendon is not None and hi[i].any():
            dist = dijkstra(A[i][:, i].multiply(1), indices=np.where(hi[i])[0], unweighted=True, min_only=True); lo[i[dist >= np.percentile(dist, 92)]] = True; continue
        if not lo[i].any() or not hi[i].any():
            p = v[i] - v[i].mean(0); ax = np.linalg.svd(p, full_matrices=False)[2][0]; s = p @ ax
            lo[i] = s <= np.percentile(s, 6); hi[i] = s >= np.percentile(s, 94)
    L = sparse.diags(np.asarray(A.sum(1)).ravel()) - A
    fixed = lo | hi; free = ~fixed; h = np.where(hi, 1.0, 0.0)
    if free.any():
        rhs = -L[free][:, fixed] @ h[fixed]; h[free] = spsolve((L[free][:, free] + sparse.eye(free.sum()) * 1e-9).tocsc(), rhs)
    q = v.copy(); start = np.zeros(N, bool)
    cross = (h[u[:, 0]] - 0.5) * (h[u[:, 1]] - 0.5) <= 0
    start[u[cross].reshape(-1)] = True
    up = np.where(h >= 0.5)[0]; dn = np.where(h < 0.5)[0]
    fx = start.copy()
    _transport(up[np.argsort(h[up])], A.indptr, A.indices, h, q, fx); _transport(dn[np.argsort(-h[dn])], A.indptr, A.indices, h, q, fx); _spread(A.indptr, A.indices, q, fx)
    for _ in range(3): q = .5 * q + .5 * (sparse.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A @ q)
    return q

# --- BVH и затенение -------------------------------------------------------
@njit(cache=True)
def _build(cent, lo, hi, leaf):
    n = len(cent); order = np.arange(n); M = 2 * n
    nlo = np.empty((M, 3)); nhi = np.empty((M, 3)); child = np.full(M, -1, np.int64); s = np.empty(M, np.int64); e = np.empty(M, np.int64)
    s[0] = 0; e[0] = n; cnt = 1; i = 0
    while i < cnt:
        a, b = s[i], e[i]
        for k in range(3):
            mn = 1e30; mx = -1e30
            for j in range(a, b):
                o = order[j]
                if lo[o, k] < mn: mn = lo[o, k]
                if hi[o, k] > mx: mx = hi[o, k]
            nlo[i, k] = mn; nhi[i, k] = mx
        if b - a > leaf:
            ax = 0; best = -1.0
            for k in range(3):
                mn = 1e30; mx = -1e30
                for j in range(a, b):
                    c = cent[order[j], k]; mn = min(mn, c); mx = max(mx, c)
                if mx - mn > best: best = mx - mn; ax = k
            seg = order[a:b].copy(); key = np.empty(b - a)
            for j in range(b - a): key[j] = cent[seg[j], ax]
            order[a:b] = seg[np.argsort(key)]; m = (a + b) // 2
            child[i] = cnt; s[cnt] = a; e[cnt] = m; s[cnt + 1] = m; e[cnt + 1] = b; cnt += 2
        i += 1
    return order, nlo[:cnt], nhi[:cnt], child[:cnt], s[:cnt], e[:cnt]

@njit(cache=True)
def _hit(ox, oy, oz, dx, dy, dz, tmax, A, E1, E2, order, nlo, nhi, child, s, e, stack):
    ix = 1 / dx if dx != 0 else 1e30; iy = 1 / dy if dy != 0 else 1e30; iz = 1 / dz if dz != 0 else 1e30
    sp = 1; stack[0] = 0; best = tmax
    while sp > 0:
        sp -= 1; i = stack[sp]
        a = (nlo[i, 0] - ox) * ix; b = (nhi[i, 0] - ox) * ix; t0 = min(a, b); t1 = max(a, b)
        a = (nlo[i, 1] - oy) * iy; b = (nhi[i, 1] - oy) * iy; t0 = max(t0, min(a, b)); t1 = min(t1, max(a, b))
        a = (nlo[i, 2] - oz) * iz; b = (nhi[i, 2] - oz) * iz; t0 = max(t0, min(a, b)); t1 = min(t1, max(a, b))
        if t1 < max(t0, 0.0) or t0 > best: continue
        if child[i] >= 0:
            stack[sp] = child[i]; stack[sp + 1] = child[i] + 1; sp += 2; continue
        for j in range(s[i], e[i]):
            f = order[j]
            px = dy * E2[f, 2] - dz * E2[f, 1]; py = dz * E2[f, 0] - dx * E2[f, 2]; pz = dx * E2[f, 1] - dy * E2[f, 0]
            det = E1[f, 0] * px + E1[f, 1] * py + E1[f, 2] * pz
            if abs(det) < 1e-18: continue
            inv = 1 / det; tx = ox - A[f, 0]; ty = oy - A[f, 1]; tz = oz - A[f, 2]
            u = (tx * px + ty * py + tz * pz) * inv
            if u < 0 or u > 1: continue
            qx = ty * E1[f, 2] - tz * E1[f, 1]; qy = tz * E1[f, 0] - tx * E1[f, 2]; qz = tx * E1[f, 1] - ty * E1[f, 0]
            w = (dx * qx + dy * qy + dz * qz) * inv
            if w < 0 or u + w > 1: continue
            d = (E2[f, 0] * qx + E2[f, 1] * qy + E2[f, 2] * qz) * inv
            if d > 1e-5 and d < best: best = d
    return best

@njit(parallel=True, cache=True)
def _ao(P, N, dirs, tmax, bias, A, E1, E2, order, nlo, nhi, child, s, e):
    out = np.empty(len(P)); K = len(dirs)
    for i in prange(len(P)):
        stack = np.empty(96, np.int64); nx, ny, nz = N[i]
        sg = 1.0 if nz >= 0 else -1.0; a = -1.0 / (sg + nz); b = nx * ny * a
        t0, t1, t2 = 1 + sg * nx * nx * a, sg * b, -sg * nx; b0, b1, b2 = b, sg + ny * ny * a, -ny
        ang = (i * 2.399963) % 6.2831853; ca = np.cos(ang); sa = np.sin(ang); occ = 0.0
        for k in range(K):
            x = dirs[k, 0] * ca - dirs[k, 1] * sa; y = dirs[k, 0] * sa + dirs[k, 1] * ca; z = dirs[k, 2]
            d = _hit(P[i, 0] + nx * bias, P[i, 1] + ny * bias, P[i, 2] + nz * bias, x * t0 + y * b0 + z * nx, x * t1 + y * b1 + z * ny, x * t2 + y * b2 + z * nz, tmax, A, E1, E2, order, nlo, nhi, child, s, e, stack)
            if d < tmax: occ += (1 - d / tmax)
        out[i] = 1 - occ / K
    return out

def ao(P, N, V, T, tmax, rays=48, bias=3e-4):
    k = np.arange(rays) + 0.5; r = np.sqrt(k / rays); ph = k * 2.399963229728653
    dirs = np.stack([r * np.cos(ph), r * np.sin(ph), np.sqrt(np.maximum(0, 1 - r * r))], 1)
    a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
    lo = np.minimum(np.minimum(a, b), c); hi = np.maximum(np.maximum(a, b), c)
    tree = _build((lo + hi) / 2, lo, hi, 4)
    return _ao(P.astype(np.float64), N.astype(np.float64), dirs, tmax, bias, a, b - a, c - a, *tree)
