// Загрузка атласа: описание деталей и сжатые части геометрии.
import { MeshoptDecoder } from 'meshoptimizer/decoder'

const BASE = import.meta.env.BASE_URL + 'data/'

/** Три попытки: на мобильной связи отдельный файл иногда обрывается. */
async function retry(job) {
  for (let i = 1; ; i++) {
    try { return await job() } catch (e) { if (i === 3) throw e; await new Promise(ok => setTimeout(ok, 700 * i)) }
  }
}

const get = file => fetch(`${BASE}${file}?v=${__V__}`).then(r => { if (!r.ok) throw new Error(`${file}: ${r.status}`); return r })

const fetchBytes = (file, size, onBytes) => retry(async () => {
  const res = await get(file)
  if (!res.body || !onBytes) return new Uint8Array(await res.arrayBuffer())
  const reader = res.body.getReader(), out = new Uint8Array(size)
  let n = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      if (n + value.length > size) throw new Error(`${file}: больше ${size} байт`)
      out.set(value, n)
      n += value.length
      onBytes(value.length)
    }
    if (n !== size) throw new Error(`${file}: ${n} байт из ${size}`)
    return out
  } catch (e) { onBytes(-n); throw e }
})

export async function loadManifest() {
  const [atlas] = await Promise.all([retry(() => get('atlas.json').then(r => r.json())), MeshoptDecoder.ready])
  return atlas
}

/** Оси артерий: Float32Array по 4 числа на точку, x y z радиус в миллиметрах. */
export async function loadVessels(atlas) {
  const { n, o, k } = atlas.vessels
  const src = await fetchBytes('arteries.bin')
  const raw = new Uint8Array(n * 8)
  MeshoptDecoder.decodeVertexBuffer(raw, n, 8, src)
  const q = new Uint16Array(raw.buffer)
  const pts = new Float32Array(n * 4)
  for (let i = 0; i < n * 4; i += 4) {
    pts[i] = q[i] * k + o[0]
    pts[i + 1] = q[i + 1] * k + o[1]
    pts[i + 2] = q[i + 2] * k + o[2]
    pts[i + 3] = q[i + 3] / 1000
  }
  return pts
}

/** Одна часть геометрии: позиции в метрах, нормали, затенение, волокна, индексы. */
export async function loadChunk(atlas, name, onBytes) {
  const c = atlas.chunks[name]
  const src = await fetchBytes(name + '.bin', c.bytes, onBytes)
  const cut = []
  let o = 0
  for (const l of c.len) { cut.push(src.subarray(o, o + l)); o += l }
  const A = new Uint8Array(c.nv * 8), B = new Uint8Array(c.nv * 8)
  MeshoptDecoder.decodeVertexBuffer(A, c.nv, 8, cut[0])
  MeshoptDecoder.decodeVertexBuffer(B, c.nv, 8, cut[1])
  const qa = new Uint16Array(A.buffer), qn = new Int8Array(B.buffer)
  const position = new Float32Array(c.nv * 3), normal = new Int8Array(c.nv * 4), part = new Uint16Array(c.nv), mix = new Uint8Array(c.nv * 4)
  const k = c.s / 65535
  for (let i = 0; i < c.nv; i++) {
    position[i * 3] = qa[i * 4] * k + c.o[0]
    position[i * 3 + 1] = qa[i * 4 + 1] * k + c.o[1]
    position[i * 3 + 2] = qa[i * 4 + 2] * k + c.o[2]
    part[i] = qa[i * 4 + 3]
    let x = qn[i * 8] / 127, y = qn[i * 8 + 1] / 127
    const z = 1 - Math.abs(x) - Math.abs(y)
    if (z < 0) { const t = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1); y = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1); x = t }
    const l = 127 / Math.hypot(x, y, z)
    normal[i * 4] = x * l
    normal[i * 4 + 1] = y * l
    normal[i * 4 + 2] = z * l
    mix[i * 4] = B[i * 8 + 2]
    mix[i * 4 + 1] = B[i * 8 + 3]
    mix[i * 4 + 2] = B[i * 8 + 4]
  }
  let fibre = null
  if (c.q) {
    const Q = new Uint8Array(c.nv * 8)
    MeshoptDecoder.decodeVertexBuffer(Q, c.nv, 8, cut[2])
    const qq = new Uint16Array(Q.buffer)
    fibre = new Float32Array(c.nv * 3)
    for (let i = 0; i < c.nv; i++) for (let j = 0; j < 3; j++) fibre[i * 3 + j] = qq[i * 4 + j] * k + c.o[j]
  }
  const I = new Uint8Array(c.ni * 4)
  MeshoptDecoder.decodeIndexBuffer(I, c.ni, 4, cut[cut.length - 1])
  return { position, normal, part, mix, fibre, index: new Uint32Array(I.buffer) }
}
