// Куда уходит каждая деталь при разборке. Направления анатомические: рёбра в стороны, грудина вперёд,
// череп по швам, кисть веером, артерии расходятся в местах, где одна переходит в другую.
const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l) }
const add = (a, b, k = 1) => a.map((x, i) => x + b[i] * k)
const sub = (a, b) => a.map((x, i) => x - b[i])

const HAND = [-263, -10, 862], FOOT = [-70, 20, 70], SKULL = [0, 18, 1598]

export function structureVector(p) {
  const s = p.side === 'l' || (p.side === '' && p.c[0] > 0) ? 1 : -1, c = p.c
  const m = [Math.abs(c[0]) * -1, c[1], c[2]] // зеркалим всё к правой половине, направление вернём в конце
  const back = v => [v[0] * (p.side === 'l' ? -1 : 1), v[1], v[2]]
  switch (p.chunk) {
    case 'b-skull': {
      if (p.id === 'mandible') return [0, -38, -46]
      const d = sub(c, SKULL)
      const k = { 'maxilla': [-14, -52, -20], 'frontal-bone': [0, -46, 34], 'occipital-bone': [0, 62, -14], 'sphenoid-bone': [0, -8, -6], 'ethmoid-bone': [0, -34, 6], 'vomer': [0, -40, -26], 'nasal-bone': [-8, -74, 6], 'zygomatic-bone': [-48, -44, -6], 'temporal-bone': [-66, 12, -10], 'parietal-bone': [-38, 14, 52], 'lacrimal-bone': [-20, -62, 8], 'palatine-bone': [-16, -30, -36], 'inferior-nasal-concha-bone': [-16, -58, -14] }[p.id]
      return k ? back(k) : norm(d).map(x => x * 60)
    }
    case 'b-spine': return [0, 82, (c[2] - 1190) * 0.1]
    case 'b-thorax': {
      if (/sternum|xiphoid/.test(p.id)) return [0, -120, 8]
      if (/cartilage/.test(p.id)) return back([-34, -96, -4])
      return back([-86, 26, (c[2] - 1250) * 0.12])
    }
    case 'b-neck': return p.id === 'hyoid-bone' ? [0, -52, 14] : p.id === 'epiglottis' ? [0, -30, 34] : [0, -46, -8]
    case 'b-arm': {
      if (/hand|carp|scaphoid|lunate|triquetrum|pisiform|trapez|capitate|hamate/.test(p.id)) { const d = sub(m, HAND); return back(add([0, 30, 0], d, 0.34)) }
      return back({ clavicle: [-14, -34, 52], scapula: [-34, 74, 12], humerus: [-42, 34, 0], radius: [-34, 26, 0], ulna: [26, 40, 0] }[p.id] || [0, 40, 0])
    }
    case 'b-leg': {
      if (/foot|tarsal|talus|calcan|navic|cuboid|cuneif/.test(p.id)) { const d = sub(m, FOOT); return back(add([0, 0, -8], d, 0.36)) }
      return back({ 'hip-bone': [-66, 44, 10], femur: [-44, 42, 0], patella: [0, -62, 0], tibia: [18, 44, 0], fibula: [-52, 46, 0] }[p.id] || [0, 40, 0])
    }
    case 'm-head': {
      if (/trapezius|splenius|levator-scapulae|occipitalis/.test(p.id)) return back([-46, 70, 0])
      if (/hyoid|digastric|thyro|pharyng|cricothyroid|genio|hyoglossus/.test(p.id)) return back([-26, -52, -16])
      if (/scalen|longus/.test(p.id)) return back([-48, 22, 0])
      return back([-74, -22, (c[2] - 1560) * 0.25])
    }
    case 'm-trunk': return p.id === 'diaphragm' ? [0, -40, 96] : p.id === 'inguinal-ligament' ? back([-30, -60, 0]) : p.id.startsWith('internal') ? back([-120, 20, 0]) : back([-58, 46, -8])
    case 'm-arm': {
      const ax = m[2] > 1100 ? [-178 + (1390 - m[2]) * -0.16, 26] : [-240 - (1090 - m[2]) * 0.13, 8]
      if (/pectoral|subclav|serratus|latissimus|subscap/.test(p.id)) return back(/latissimus|subscap/.test(p.id) ? [34, 60, -20] : [30, -84, 0])
      const d = norm([m[0] - ax[0], m[1] - ax[1], 0])
      return back(add([0, 0, m[2] < 860 ? -10 : 0], d, m[2] < 860 ? 30 : 62))
    }
    case 'm-leg': {
      const ax = [-82, m[2] > 480 ? 0 : 24], d = norm([m[0] - ax[0], m[1] - ax[1], 0])
      return back(add([0, 0, 0], d, m[2] < 130 ? 28 : 82))
    }
    default: {
      const O = { liver: [-110, -34, 46], gallbladder: [-60, -70, -10], stomach: [70, -96, 34], duodenum: [-74, -40, -6], pancreas: [26, -66, -30], spleen: [104, 18, 26], 'kidney-r': [-92, 34, -8], 'kidney-l': [92, 34, -8], 'suprarenal-gland-r': [-70, 24, 42], 'suprarenal-gland-l': [70, 24, 42], 'ureter-r': [-54, 20, -22], 'ureter-l': [54, 20, -22], 'urinary-bladder': [0, -50, -46], jejunum: [0, -140, -20], 'ascending-colon': [-104, -26, 0], 'transverse-colon': [0, -150, 26], 'descending-colon': [104, -20, 0], 'sigmoid-colon': [30, -40, -66], 'vermiform-appendix': [-70, -36, -46], 'transverse-colon-lifted': [0, -26, 74], 'jejunum-spread': [74, -30, -4], 'ileum-spread': [0, -40, -70], 'left-ventricle': [66, -92, -30], 'right-ventricle': [-6, -124, -26], 'left-atrium': [16, 34, 18], 'right-atrium': [-76, -64, 0], trachea: [0, -52, 62], oesophagus: [0, 62, 0], 'left-main-bronchus': [44, -30, 30], 'right-main-bronchus': [-44, -30, 30], 'bifurcation-of-pulmonary-trunk': [16, -86, 48], 'thyroid-gland': [0, -58, -10], tongue: [0, -54, 0], 'parotid-gland': [-70, 6, 0], 'submandibular-gland': [-52, -26, -22], 'testis-r': [-26, -20, -30], 'testis-l': [26, -20, -30] }
      if (O[p.id]) return p.pair ? back(O[p.id]) : O[p.id]
      if (/lung/.test(p.id)) return [s * 134, 14, 4]
      return [s * 60, -40, 0]
    }
  }
}

/** Сдвиги артерий накапливаются по дереву: каждая отходит от той, что её питает. */
export function vesselVectors(items) {
  const key = (id, side, v) => `${id}|${side}|${v || ''}`
  const map = new Map(items.map(a => [key(a.id, a.side, a.var), a]))
  const find = a => a.up && (map.get(key(a.up[0], a.up[1], a.var)) || map.get(key(a.up[0], a.up[1], '')) || map.get(key(a.up[0], a.up[1], 'body')) || map.get(key(a.up[0], a.up[1], 'gut')))
  const done = new Map()
  const walk = (a, depth = 0) => {
    if (done.has(a)) return done.get(a)
    done.set(a, [0, 0, 0])
    const up = depth < 40 ? find(a) : null
    let v = [0, 0, 0]
    if (up) {
      const base = walk(up, depth + 1), X = a.main, s = X[0], L = X[X.length - 1][4]
      let k = 0
      while (k < X.length - 1 && X[k][4] < Math.min(L, 60)) k++
      const d = norm([X[k][0] - s[0], X[k][1] - s[1], X[k][2] - s[2]])
      const g = 6 + Math.min(11, s[3] * 2.1)
      v = add(base, d, g)
    }
    done.set(a, v)
    return v
  }
  items.forEach(a => walk(a))
  return items.map(a => done.get(a))
}
