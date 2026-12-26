// Номера по краям и выносные линии, как на учебных плакатах.
const SVG = 'http://www.w3.org/2000/svg'

export class Labels {
  constructor(root, onPick) {
    this.root = root
    this.svg = document.createElementNS(SVG, 'svg')
    this.svg.setAttribute('aria-hidden', 'true')
    this.box = document.createElement('div')
    this.box.className = 'nums'
    root.append(this.svg, this.box)
    this.items = []
    this.onPick = onPick
    this.names = true
    this.settled = true
  }

  set(list) {
    this.svg.replaceChildren()
    this.box.replaceChildren()
    this.items = list.map(l => {
      const el = document.createElement('button')
      el.type = 'button'
      el.tabIndex = -1
      el.className = l.link ? 'num go' : 'num'
      const b = document.createElement('b')
      b.textContent = l.n
      const s = document.createElement('span')
      s.textContent = l.link ? l.title : l.name
      l.link ? el.append(s) : el.append(b, s)
      el.setAttribute('aria-label', l.link ? l.title : `${l.n}. ${l.name}`)
      el.addEventListener('click', e => { e.stopPropagation(); this.onPick(l) })
      const g = document.createElementNS(SVG, 'g')
      const line = document.createElementNS(SVG, 'path')
      const dot = document.createElementNS(SVG, 'circle')
      dot.setAttribute('r', '2.6')
      g.append(line, dot)
      this.svg.append(g)
      this.box.append(el)
      return { ...l, el, g, line, dot, y: null, x: null, side: 0, h: 24, w: 24 }
    })
    this.measure()
  }

  measure() {
    this.root.dataset.names = this.names ? 'on' : 'off'
    for (const l of this.items) { l.h = l.el.offsetHeight || 24; l.w = l.el.offsetWidth || 24 }
    this.colW = Math.max(24, ...this.items.map(l => l.w))
  }

  /** main: выбранные детали, all: всё подсвеченное (например, путь крови) */
  mark(main, all) {
    for (const l of this.items) {
      const on = main.has(l.part.slot), near = all.has(l.part.slot)
      l.el.classList.toggle('on', on)
      l.el.classList.toggle('off', all.size > 0 && !near)
      l.g.setAttribute('class', on ? 'on' : all.size && !near ? 'off' : '')
    }
  }

  /** P: экранные точки якорей; free: свободная область {l, t, r, b} в пикселях */
  layout(P, free, snap, compact) {
    const n = this.items.length
    if (!n) return true
    const mid = (free.l + free.r) / 2
    let minX = 1e9, maxX = -1e9
    P.forEach((p, i) => { if (this.items[i].show !== false && p) { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]) } })
    const gapX = compact ? 18 : 46, pad = compact ? 4 : 6
    const colL = Math.max(free.l + (compact ? 0 : this.colW), Math.min(minX - gapX, mid - 40, free.ml)), colR = Math.min(free.r - (compact ? 0 : this.colW), Math.max(maxX + gapX, mid + 40, free.mr))
    const xl = compact ? free.l : colL, xr = compact ? free.r : colR
    const cols = [[], []]
    this.items.forEach((l, i) => {
      const p = P[i]
      const vis = !!p && l.show !== false
      l.el.style.display = vis ? '' : 'none'
      l.g.style.display = vis ? '' : 'none'
      if (!vis) { l.y = null; return }
      const c = (xl + xr) / 2, d = p[0] - c // к ближайшему краю
      if (!l.side || Math.abs(d) > 26) l.side = d < 0 ? -1 : 1
      cols[l.side < 0 ? 0 : 1].push({ l, p })
    })
    // колонки не должны переполняться: лишние номера у середины переходят на другую сторону
    const room = free.b - free.t
    const need = c => c.reduce((a, q) => a + q.l.h + pad, 0)
    for (let k = 0; k < 30; k++) {
      const [a, b] = need(cols[0]) >= need(cols[1]) ? [cols[0], cols[1]] : [cols[1], cols[0]]
      if (need(a) <= room || need(b) + 30 > room) break
      const s = a === cols[0] ? 1 : -1
      a.sort((q, w) => (w.p[0] - q.p[0]) * s)
      b.push(a.shift())
    }
    let calm = true
    cols.forEach((col, ci) => {
      col.sort((a, b) => a.p[1] - b.p[1])
      const off = []
      let o = 0
      col.forEach((q, i) => { if (i) o += (col[i - 1].l.h + q.l.h) / 2 + pad; off.push(o) })
      const pools = []
      col.forEach((q, i) => {
        pools.push({ s: q.p[1] - off[i], n: 1 })
        while (pools.length > 1 && pools[pools.length - 2].s / pools[pools.length - 2].n > pools[pools.length - 1].s / pools[pools.length - 1].n) { const z = pools.pop(); const t = pools[pools.length - 1]; t.s += z.s; t.n += z.n }
      })
      const z = []
      pools.forEach(p => { for (let k = 0; k < p.n; k++) z.push(p.s / p.n) })
      const lo = free.t + (col[0]?.l.h ?? 0) / 2, hi = free.b - (col[col.length - 1]?.l.h ?? 0) / 2 - o
      col.forEach((q, i) => {
        const l = q.l, ty = Math.max(lo, Math.min(Math.max(lo, hi), z[i])) + off[i], tx = ci ? xr : xl
        if (l.y == null || snap || l.ci !== ci) { l.y = ty; l.x = tx; l.ci = ci }
        else { const dy = ty - l.y, dx = tx - l.x; l.y += Math.abs(dy) < 0.4 ? dy : dy * 0.28; l.x += Math.abs(dx) < 0.4 ? dx : dx * 0.28; if (Math.abs(dy) >= 0.4 || Math.abs(dx) >= 0.4) calm = false }
        const y = l.y, x = l.x
        l.el.dataset.side = ci ? 'r' : 'l'
        const ex = compact ? (ci ? x - l.w : x) : (ci ? x : x - l.w)
        l.el.style.transform = `translate(${ex.toFixed(1)}px, ${(y - l.h / 2).toFixed(1)}px)`
        const sx = compact ? (ci ? x - l.w - 2 : x + l.w + 2) : (ci ? x - 4 : x + 4), k = ci ? -1 : 1, e = sx + k * (compact ? 6 : 16)
        l.line.setAttribute('d', `M${sx.toFixed(1)} ${y.toFixed(1)}H${e.toFixed(1)}L${q.p[0].toFixed(1)} ${q.p[1].toFixed(1)}`)
        l.dot.setAttribute('cx', q.p[0].toFixed(1))
        l.dot.setAttribute('cy', q.p[1].toFixed(1))
      })
    })
    this.settled = calm
    return calm
  }
}
