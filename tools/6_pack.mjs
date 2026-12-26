// Этап 6. Упаковка: квантование и сжатие meshopt. node 6_pack.mjs <proc_dir> <public_dir>
import fs from 'node:fs'
import { MeshoptEncoder as E } from 'meshoptimizer'
await E.ready
const [, , dir, pub] = process.argv, meta = JSON.parse(fs.readFileSync(dir + '/final.json')), buf = fs.readFileSync(dir + '/final.bin'), ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
fs.mkdirSync(pub + '/data', { recursive: true }); for (const f of fs.readdirSync(pub + '/data')) fs.rmSync(pub + '/data/' + f)
const slug = s => s.toLowerCase().replace(/[()]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const chunks = {}, parts = []; for (const m of meta) (chunks[m.chunk] ??= []).push(m)
const oct = (x, y, z) => { const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; x /= s; y /= s; if (z < 0) { const a = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1), b = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1); x = a; y = b } return [Math.round(x * 127), Math.round(y * 127)] }
const manifest = { chunks: {}, parts, arteries: [] }; let total = 0
for (const [name, list] of Object.entries(chunks)) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const m of list) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], m.lo[k]); hi[k] = Math.max(hi[k], m.hi[k]) }
  const ext = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) + 1e-5, nv = list.reduce((a, m) => a + m.nv, 0), nt = list.reduce((a, m) => a + m.nt, 0), hasQ = list.some(m => m.q)
  const A = new Uint16Array(nv * 4), Bf = new ArrayBuffer(nv * 8), Bi = new Int8Array(Bf), Bu = new Uint8Array(Bf), Q = hasQ ? new Uint16Array(nv * 4) : null, I = new Uint32Array(nt * 3); let v0 = 0, i0 = 0
  const qz = (v, k) => Math.max(0, Math.min(65535, Math.round((v - lo[k] + .004) / (ext + .008) * 65535)))
  for (const m of list) {
    const n = m.nv, V = new Float32Array(ab, m.off, n * 3), N = new Float32Array(ab, m.off + n * 12, n * 3), M = new Float32Array(ab, m.off + n * 24, n * 3), q = m.q ? new Float32Array(ab, m.off + n * 36, n * 3) : null, T = new Uint32Array(ab, m.off + n * 36 + (m.q ? n * 12 : 0), m.nt * 3).slice()
    const [rm, un] = E.reorderMesh(T, true, true), id = parts.length
    for (let i = 0; i < n; i++) {
      const j = rm[i]; if (j === 0xffffffff) continue; const o = v0 + j
      for (let k = 0; k < 3; k++) A[o * 4 + k] = qz(V[i * 3 + k], k); A[o * 4 + 3] = id
      const [a, b] = oct(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); Bi[o * 8] = a; Bi[o * 8 + 1] = b; Bu[o * 8 + 2] = Math.round(M[i * 3] * 255); Bu[o * 8 + 3] = Math.round(M[i * 3 + 1] * 255); Bu[o * 8 + 4] = M[i * 3 + 2] > 1.5 ? 255 : Math.round(M[i * 3 + 2] * 200)
      if (q) for (let k = 0; k < 3; k++) Q[o * 4 + k] = qz(q[i * 3 + k], k)
    }
    for (let i = 0; i < T.length; i++) I[i0 + i] = T[i] + v0
    const mm = a => a.map(v => Math.round(v * 10000) / 10); parts.push({ id: slug(m.name), src: m.name, layer: m.layer, chunk: name, pair: m.side === 'pair' ? 1 : 0, c: mm(m.c), lo: mm(m.lo), hi: mm(m.hi), i: [i0, T.length] }); v0 += un; i0 += T.length
  }
  const u8 = a => new Uint8Array(a.buffer ?? a, a.byteOffset ?? 0, a.byteLength), en = [E.encodeVertexBuffer(u8(A).slice(0, v0 * 8), v0, 8), E.encodeVertexBuffer(new Uint8Array(Bf).slice(0, v0 * 8), v0, 8)]
  if (Q) en.push(E.encodeVertexBuffer(u8(Q).slice(0, v0 * 8), v0, 8)); en.push(E.encodeIndexBuffer(u8(I), I.length, 4))
  const file = Buffer.concat(en.map(x => Buffer.from(x))); fs.writeFileSync(`${pub}/data/${name}.bin`, file); total += file.length
  manifest.chunks[name] = { bytes: file.length, nv: v0, ni: I.length, len: en.map(x => x.length), q: hasQ ? 1 : 0, o: lo.map(v => +(v - .004).toFixed(6)), s: +(ext + .008).toFixed(6) }
  console.log(name.padEnd(10), String(v0).padStart(7), 'вершин', String(nt).padStart(7), 'треуг.', (file.length / 1024).toFixed(0).padStart(5), 'КБ')
}
// артерии: ось и радиус каждой точки
const art = JSON.parse(fs.readFileSync(dir + '/arteries.json')), pts = art.reduce((a, r) => a + r.splines.reduce((b, s) => b + s.p.length, 0), 0), P = new Uint16Array(pts * 4); let o = 0; const O = [-900, -300, -20], K = 0.03
for (const r of art) {
  const sp = []; for (const s of r.splines) { sp.push([o, s.p.length, s.d0, s.pr]); for (const p of s.p) { for (let k = 0; k < 3; k++) P[o * 4 + k] = Math.round((p[k] - O[k]) / K); P[o * 4 + 3] = Math.round(p[3] * 1000); o++ } }
  manifest.arteries.push({ id: r.id, side: r.side, var: r.var || undefined, up: r.parent, s: sp })
}
const pe = Buffer.from(E.encodeVertexBuffer(new Uint8Array(P.buffer), pts, 8)); fs.writeFileSync(pub + '/data/arteries.bin', pe); manifest.vessels = { bytes: pe.length, n: pts, o: O, k: K }
fs.writeFileSync(pub + '/data/atlas.json', JSON.stringify(manifest)); console.log('артерии', pts, 'точек', (pe.length / 1024).toFixed(0), 'КБ; манифест', (fs.statSync(pub + '/data/atlas.json').size / 1024).toFixed(0), 'КБ; всего', ((total + pe.length) / 1048576).toFixed(2), 'МБ')
