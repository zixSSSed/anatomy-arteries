// Артерии: из осей и радиусов строятся трубки. У каждой есть стенка и просвет на срезе,
// у каждой вершины - путь от сердца, по нему идут кровоток, пульс и «наливка».
import { BufferAttribute, BufferGeometry, Vector3 } from 'three'

const segments = r => (r < 0.25 ? 5 : r < 0.6 ? 6 : r < 1.2 ? 8 : r < 2.4 ? 12 : r < 6 ? 18 : 28)

export function buildVessels(atlas, pts, firstSlot) {
  const list = atlas.arteries
  let rings = 0
  for (const a of list) for (const s of a.s) rings += s[1] + 14
  const cap = rings * 30
  let pos = new Float32Array(cap * 3), nor = new Int8Array(cap * 4), part = new Uint16Array(cap), info = new Float32Array(cap * 3)
  let idx = new Uint32Array(cap * 6), nv = 0, ni = 0
  const T = new Vector3(), N = new Vector3(), B = new Vector3(), P = new Vector3(), Q = new Vector3(), T0 = new Vector3()

  const vert = (x, y, z, nx, ny, nz, slot, len, r, kind) => {
    pos[nv * 3] = x / 1000; pos[nv * 3 + 1] = y / 1000; pos[nv * 3 + 2] = z / 1000
    nor[nv * 4] = nx * 127; nor[nv * 4 + 1] = ny * 127; nor[nv * 4 + 2] = nz * 127
    part[nv] = slot; info[nv * 3] = len; info[nv * 3 + 1] = r; info[nv * 3 + 2] = kind
    return nv++
  }
  const bridge = (a, b, n, flip) => {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      if (flip) { idx[ni++] = a + i; idx[ni++] = a + j; idx[ni++] = b + i; idx[ni++] = a + j; idx[ni++] = b + j; idx[ni++] = b + i }
      else { idx[ni++] = a + i; idx[ni++] = b + i; idx[ni++] = a + j; idx[ni++] = a + j; idx[ni++] = b + i; idx[ni++] = b + j }
    }
  }

  const items = list.map((a, i) => {
    const slot = firstSlot + i
    const lo = new Vector3(1e9, 1e9, 1e9), hi = new Vector3(-1e9, -1e9, -1e9)
    let main = null, best = -1, vol = 0
    const cen = new Vector3(), i0 = ni
    for (const [o, n, d0, pr] of a.s) {
      // точки оси; у устья ветви добавляем кольца, чтобы сделать плавную воронку
      const X = []
      let len = 0
      for (let k = 0; k < n; k++) {
        const j = (o + k) * 4
        const p = [pts[j], pts[j + 1], pts[j + 2], pts[j + 3], 0]
        if (k) len += Math.hypot(p[0] - X[X.length - 1][0], p[1] - X[X.length - 1][1], p[2] - X[X.length - 1][2])
        p[4] = len
        if (k && len - X[X.length - 1][4] < 1e-4) continue
        X.push(p)
      }
      if (X.length < 2) continue
      const r0 = X[0][3], branch = pr > r0 * 1.15 && len > pr * 1.5
      let R = X
      if (branch) {
        R = [X[0]]
        const step = Math.max(r0 * 0.4, 0.25), end = pr + r0 * 3
        for (let k = 1; k < X.length; k++) {
          const p = X[k - 1], q = X[k], seg = q[4] - p[4]
          if (p[4] < end) {
            const m = Math.min(8, Math.floor(Math.min(seg, end - p[4]) / step))
            for (let u = 1; u <= m; u++) { const t = (u * step) / seg; if (t < 0.98) R.push(p.map((v, c) => v + (q[c] - v) * t)) }
          }
          R.push(q)
        }
      }
      const rmax = Math.max(...R.map(p => p[3])), seg = segments(rmax)
      if ((nv + (R.length + 8) * seg) * 1 > pos.length / 3) {
        const grow = (A, C, k) => { const M = new C(A.length * 2 + k); M.set(A); return M }
        pos = grow(pos, Float32Array, 3000); nor = grow(nor, Int8Array, 4000); part = grow(part, Uint16Array, 1000); info = grow(info, Float32Array, 3000); idx = grow(idx, Uint32Array, 6000)
      }
      const first = nv
      let ring0 = 0, ringN = 0
      for (let k = 0; k < R.length; k++) {
        const p = R[k], a0 = R[Math.max(0, k - 1)], b0 = R[Math.min(R.length - 1, k + 1)]
        T.set(b0[0] - a0[0], b0[1] - a0[1], b0[2] - a0[2]).normalize()
        if (!k) { N.set(Math.abs(T.y) < 0.9 ? 0 : 1, Math.abs(T.y) < 0.9 ? 1 : 0, 0).cross(T).normalize(); T0.copy(T) }
        else N.addScaledVector(T, -N.dot(T)).normalize()
        B.crossVectors(T, N)
        let r = p[3]
        if (branch) { const e = (p[4] - pr * 0.92) / (r0 * 1.15); r *= 1 + 0.42 * Math.exp(-e * e * (e < 0 ? 0.15 : 1)) }
        const ring = nv
        for (let i2 = 0; i2 < seg; i2++) {
          const th = (i2 / seg) * Math.PI * 2, c = Math.cos(th), s = Math.sin(th)
          const nx = N.x * c + B.x * s, ny = N.y * c + B.y * s, nz = N.z * c + B.z * s
          vert(p[0] + nx * r, p[1] + ny * r, p[2] + nz * r, nx, ny, nz, slot, d0 + p[4], r, 0)
        }
        if (k) bridge(ringN, ring, seg, true); else ring0 = ring
        ringN = ring
        lo.min(P.set(p[0] - r, p[1] - r, p[2] - r)); hi.max(P.set(p[0] + r, p[1] + r, p[2] + r))
        const w = r * r
        cen.addScaledVector(P.set(p[0], p[1], p[2]), w); vol += w
      }
      // торцы: у крупных сосудов видны стенка и просвет, мелкие скругляются
      for (const end of [0, 1]) {
        const p = end ? R[R.length - 1] : R[0], q = end ? R[R.length - 2] : R[1], src = end ? ringN : ring0, r = Math.hypot(pos[src * 3] * 1000 - p[0], pos[src * 3 + 1] * 1000 - p[1], pos[src * 3 + 2] * 1000 - p[2])
        T.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]).normalize()
        const l = d0 + p[4]
        if (r > 0.75) {
          const a1 = nv
          for (let u = 0; u < seg; u++) { const v = src + u; vert(pos[v * 3] * 1000, pos[v * 3 + 1] * 1000, pos[v * 3 + 2] * 1000, T.x, T.y, T.z, slot, l, r, 1) }
          const inner = [[0.7, 0, 1], [0.7, 0, 2], [0.62, 1.1, 2]].map(([k2, dep, kind]) => {
            const b = nv
            for (let u = 0; u < seg; u++) {
              const v = src + u, dx = pos[v * 3] * 1000 - p[0], dy = pos[v * 3 + 1] * 1000 - p[1], dz = pos[v * 3 + 2] * 1000 - p[2]
              if (kind === 1) vert(p[0] + dx * k2, p[1] + dy * k2, p[2] + dz * k2, T.x, T.y, T.z, slot, l, r, 1)
              else vert(p[0] + dx * k2 - T.x * r * dep, p[1] + dy * k2 - T.y * r * dep, p[2] + dz * k2 - T.z * r * dep, -dx / r, -dy / r, -dz / r, slot, l, r, 2)
            }
            return b
          })
          bridge(a1, inner[0], seg, !!end); bridge(inner[1], inner[2], seg, !!end)
          const c = vert(p[0] - T.x * r * 1.1, p[1] - T.y * r * 1.1, p[2] - T.z * r * 1.1, T.x, T.y, T.z, slot, l, r, 2)
          for (let u = 0; u < seg; u++) { const w = (u + 1) % seg; if (end) { idx[ni++] = inner[2] + u; idx[ni++] = inner[2] + w; idx[ni++] = c } else { idx[ni++] = inner[2] + w; idx[ni++] = inner[2] + u; idx[ni++] = c } }
        } else {
          const b = nv
          for (let u = 0; u < seg; u++) {
            const v = src + u, dx = pos[v * 3] * 1000 - p[0], dy = pos[v * 3 + 1] * 1000 - p[1], dz = pos[v * 3 + 2] * 1000 - p[2]
            Q.set(dx / r + T.x, dy / r + T.y, dz / r + T.z).normalize()
            vert(p[0] + dx * 0.7 + T.x * r * 0.7, p[1] + dy * 0.7 + T.y * r * 0.7, p[2] + dz * 0.7 + T.z * r * 0.7, Q.x, Q.y, Q.z, slot, l, r, 0)
          }
          bridge(src, b, seg, !!end)
          const c = vert(p[0] + T.x * r, p[1] + T.y * r, p[2] + T.z * r, T.x, T.y, T.z, slot, l, r, 0)
          for (let u = 0; u < seg; u++) { const w = (u + 1) % seg; if (end) { idx[ni++] = b + u; idx[ni++] = b + w; idx[ni++] = c } else { idx[ni++] = b + w; idx[ni++] = b + u; idx[ni++] = c } }
        }
      }
      const score = len * rmax
      if (score > best) { best = score; main = X }
      void first
    }
    if (vol) cen.divideScalar(vol)
    return { slot, id: a.id, side: a.side, var: a.var || '', up: a.up, main, start: a.s[0]?.[2] ?? 0, c: cen.toArray(), lo: lo.toArray(), hi: hi.toArray(), splines: a.s, i: [i0, ni - i0] }
  })

  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(pos.slice(0, nv * 3), 3))
  g.setAttribute('normal', new BufferAttribute(nor.slice(0, nv * 4), 4, true))
  g.setAttribute('aPart', new BufferAttribute(part.slice(0, nv), 1))
  g.setAttribute('aInfo', new BufferAttribute(info.slice(0, nv * 3), 3))
  g.setIndex(new BufferAttribute(idx.slice(0, ni), 1))
  return { geometry: g, items }
}

/** Точка на главной оси артерии: t от 0 (начало) до 1. */
export function pointOn(item, t, spline, pts) {
  let X = item.main
  if (spline != null && item.splines[spline]) {
    const [o, n] = item.splines[spline]
    X = []
    let len = 0
    for (let k = 0; k < n; k++) {
      const j = (o + k) * 4, p = [pts[j], pts[j + 1], pts[j + 2], pts[j + 3], 0]
      if (k) len += Math.hypot(p[0] - X[k - 1][0], p[1] - X[k - 1][1], p[2] - X[k - 1][2])
      p[4] = len
      X.push(p)
    }
  }
  const s = X[X.length - 1][4] * t
  let k = 1
  while (k < X.length - 1 && X[k][4] < s) k++
  const a = X[k - 1], b = X[k], u = (s - a[4]) / (b[4] - a[4] || 1)
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]
}
