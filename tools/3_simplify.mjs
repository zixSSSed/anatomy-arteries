// Этап 3. Упрощение с ограничением ошибки: node 3_simplify.mjs <proc_dir>
import fs from 'node:fs'
import { MeshoptSimplifier as S } from 'meshoptimizer'
await S.ready
const dir = process.argv[2], meta = JSON.parse(fs.readFileSync(dir + '/dense2.json')), buf = fs.readFileSync(dir + '/dense2.bin'), ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
const ERR = { 'b-skull': 0.11, 'b-neck': 0.08, 'b-arm': 0.08, 'b-leg': 0.12, 'b-spine': 0.18, 'b-thorax': 0.2, 'm-head': 0.14, 'm-arm': 0.2, 'm-leg': 0.26, 'm-trunk': 0.3, 'o-chest': 0.25, 'o-abdomen': 0.2, 'o-neck': 0.12, 'o-gut': 0.12, skin: 0.22 } // мм
const out = [], idx = []; let o = 0; const sum = {}
for (const m of meta) {
  const n = m.nv, V = new Float32Array(ab, m.off, n * 3), N = new Float32Array(ab, m.off + n * 12, n * 3), K = new Float32Array(ab, m.off + n * 24, n)
  const iOff = m.off + n * 28 + (m.q ? n * 12 : 0), I = new Uint32Array(ab, iOff, m.nt * 3)
  const at = new Float32Array(n * 4); for (let i = 0; i < n; i++) { at[i * 4] = N[i * 3]; at[i * 4 + 1] = N[i * 3 + 1]; at[i * 4 + 2] = N[i * 3 + 2]; at[i * 4 + 3] = K[i] }
  const [r] = S.simplifyWithAttributes(I, V, 3, at, 4, [2.5e-4, 2.5e-4, 2.5e-4, 1e-3], null, 0, ERR[m.chunk] / 1000, ['ErrorAbsolute', 'LockBorder'].slice(0, 1))
  out.push(r.length / 3); idx.push(Buffer.from(r.buffer, r.byteOffset, r.byteLength)); const s = sum[m.chunk] ??= [0, 0, 0]; s[0]++; s[1] += m.nt; s[2] += r.length / 3
}
fs.writeFileSync(dir + '/simple.bin', Buffer.concat(idx)); fs.writeFileSync(dir + '/simple.json', JSON.stringify(out))
console.log(Object.entries(sum).map(([k, s]) => `${k}: ${s[0]} деталей, ${s[1]} -> ${s[2]} треугольников`).join('\n')); console.log('всего', Object.values(sum).reduce((a, s) => a + s[2], 0))
