import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { loadChunk, loadManifest, loadVessels } from './load.js'
import { buildVessels, pointOn } from './vessels.js'
import { depthMaterial, hiddenVesselMaterial, makeShared, outlineMaterials, pickMaterial, structureMaterial, TEX_W, vesselMaterial } from './materials.js'
import { structureVector, vesselVectors } from './explode.js'
import { Labels } from './labels.js'
import { ORGAN_TONE } from '../data/tones.js'

THREE.Object3D.DEFAULT_UP.set(0, 0, 1)
const FOV = 24, TAN = Math.tan((FOV / 2) * Math.PI / 180), rad = d => d * Math.PI / 180
const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export class Stage {
  constructor({ canvas, overlay, onSelect, onHover, onProgress, onHidden }) {
    this.canvas = canvas
    this.cb = { onSelect, onHover, onProgress, onHidden }
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, stencil: true, powerPreference: 'high-performance' })
    r.setClearAlpha(0)
    r.toneMapping = THREE.NeutralToneMapping
    r.shadowMap.enabled = true
    r.shadowMap.type = THREE.PCFShadowMap
    r.info.autoReset = false
    this.scene = new THREE.Scene()
    this.pickScene = new THREE.Scene()
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.02, 30)
    this.controls = new OrbitControls(this.camera, canvas)
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.09, rotateSpeed: 0.75, zoomSpeed: 0.9, zoomToCursor: true, minDistance: 0.05, maxDistance: 9, minPolarAngle: 0.08, maxPolarAngle: Math.PI - 0.08 })
    this.controls.addEventListener('change', () => this.wake())
    this.controls.addEventListener('start', () => { this.flight = null; this.moving = true })
    this.controls.addEventListener('end', () => { this.moving = false; this.wake() })
    this.shared = makeShared()
    this.labels = new Labels(overlay, l => this.cb.onSelect({ id: l.id, side: l.side3 ?? '', to: l.to, from: 'label' }))
    this.insets = { l: 0, t: 0, r: 0, b: 0 }
    this.shift = [0, 0]
    this.layers = { bone: true, muscle: false, organ: true, outline: false, through: false }
    this.hidden = new Set()
    this.only = null
    this.sel = []
    this.explode = { v: 0, to: 0 }
    this.flow = false
    this.chunks = {}
    this.waiting = new Map()
    this.moved = new Map()
    this.tw = {}
    this.clock = 0
    this.lights()
    this.bind()
    this.loop = this.loop.bind(this)
    requestAnimationFrame(this.loop)
  }

  lights() {
    const env = new THREE.Scene(), box = (w, h, p, look, k, c = '#ffffff') => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }))
      m.position.set(...p); m.lookAt(...look); env.add(m)
    }
    env.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec3 v; void main(){ float h = v.z * .5 + .5; gl_FragColor = vec4(mix(vec3(.20, .195, .185), vec3(.80, .83, .84), smoothstep(.1, .95, h)), 1.); }' })))
    box(9, 6, [-5, -7, 9], [0, 0, 0], 5.2)
    box(2.2, 11, [9, -5, 2], [0, 0, 0], 3.6, '#eef4ff')
    box(1.4, 9, [-10, -2, 1], [0, 0, 0], 2.6)
    box(8, 3, [0, 10, 5], [0, 0, 0], 2.2, '#fff4e6')
    const g = new THREE.PMREMGenerator(this.renderer)
    this.scene.environment = g.fromScene(env, 0.035).texture
    this.scene.environmentIntensity = 0.62
    const key = this.key = new THREE.DirectionalLight('#fff6ea', 2.5)
    key.castShadow = true
    key.shadow.mapSize.setScalar(matchMedia('(pointer: coarse)').matches ? 1024 : 2048)
    key.shadow.radius = 2.4
    this.scene.add(key, key.target)
    this.rim = new THREE.DirectionalLight('#dfe9f2', 0.85)
    this.scene.add(this.rim, this.rim.target)
  }

  async load() {
    const atlas = this.atlas = await loadManifest()
    const P = this.P = atlas.parts.length
    this.pts = await loadVessels(atlas)
    this.parts = []
    atlas.parts.forEach((p, i) => {
      const m = /-(r|l)$/.exec(p.id), side = p.pair ? 'r' : m ? m[1] : ''
      this.parts[i] = { ...p, slot: i, kind: p.layer, side, base: m && !p.pair ? p.id.slice(0, -2) : p.id }
      this.parts[i + P] = p.pair ? { ...this.parts[i], slot: i + P, side: 'l', c: [-p.c[0], p.c[1], p.c[2]], lo: [-p.hi[0], p.lo[1], p.lo[2]], hi: [-p.lo[0], p.hi[1], p.hi[2]] } : null
    })
    const v = buildVessels(atlas, this.pts, 2 * P)
    for (const a of v.items) this.parts[a.slot] = { ...a, kind: 'vessel', base: a.id }
    this.N = this.parts.length
    this.vessels = v.items.map(a => this.parts[a.slot])
    const H = Math.ceil(this.N * 3 / TEX_W)
    this.data = new Float32Array(TEX_W * H * 4)
    this.state = new THREE.DataTexture(this.data, TEX_W, H, THREE.RGBAFormat, THREE.FloatType)
    this.shared.uState.value = this.state
    // текущее и целевое: сдвиг, видимость, подсветка, приглушение
    this.now = new Float32Array(this.N * 8)
    this.to = new Float32Array(this.N * 8)
    const vv = vesselVectors(v.items)
    this.parts.forEach((p, i) => {
      if (!p) return
      p.ex = p.kind === 'vessel' ? vv[p.slot - 2 * P] : structureVector(p)
      const c = p.kind === 'organ' ? ORGAN_TONE(p.id) : [1, 1, 1, ((i * 0.618) % 1)]
      this.data.set(c, (i * 3 + 2) * 4)
    })
    const g = v.geometry, m = new THREE.Mesh(g, vesselMaterial(this.shared))
    m.castShadow = m.receiveShadow = true
    m.customDepthMaterial = depthMaterial(this.shared, false, 0, true)
    m.renderOrder = 2
    m.frustumCulled = false
    const hid = this.ghost = new THREE.Mesh(g, hiddenVesselMaterial(this.shared))
    hid.renderOrder = 1
    hid.frustumCulled = false
    const pick = new THREE.Mesh(g, pickMaterial(this.shared, false, 0, true))
    pick.frustumCulled = false
    this.scene.add(m, hid)
    this.pickScene.add(pick)
    this.vesselMesh = m
    this.vesselIndex = g.index.array
    this.maxPath = Math.max(...v.items.flatMap(a => a.splines.map(s => s[2]))) + 60
    this.ready = true
    return atlas
  }

  /** Загрузить часть геометрии один раз и поставить в сцену (с зеркальной половиной, если нужна). */
  need(name) {
    if (this.chunks[name]) return Promise.resolve()
    if (this.waiting.has(name)) return this.waiting.get(name)
    const total = this.atlas.chunks[name].bytes
    this.cb.onProgress?.(0, total)
    const job = loadChunk(this.atlas, name, n => this.cb.onProgress?.(n, 0)).then(d => {
      const layer = name[0] === 'b' ? 'bone' : name[0] === 'm' ? 'muscle' : name === 'skin' ? 'skin' : 'organ'
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(d.position, 3))
      g.setAttribute('normal', new THREE.BufferAttribute(d.normal, 4, true))
      g.setIndex(new THREE.BufferAttribute(d.index, 1))
      if (layer === 'skin') { this.addSkin(g); this.chunks[name] = { layer }; this.refresh(); return }
      g.setAttribute('aPart', new THREE.BufferAttribute(d.part, 1))
      g.setAttribute('aMix', new THREE.BufferAttribute(d.mix, 4, true))
      if (d.fibre) g.setAttribute('aFib', new THREE.BufferAttribute(d.fibre, 3))
      const cut = name === 'b-thorax' || name === 'm-trunk'
      const meshes = []
      for (const mir of this.atlas.parts.some(p => p.chunk === name && p.pair) ? [false, true] : [false]) {
        const mesh = new THREE.Mesh(g, structureMaterial(this.shared, layer, mir, this.P, cut))
        mesh.customDepthMaterial = depthMaterial(this.shared, mir, this.P, false, cut)
        mesh.castShadow = mesh.receiveShadow = true
        const pick = new THREE.Mesh(g, pickMaterial(this.shared, mir, this.P, false, cut))
        for (const o of [mesh, pick]) { if (mir) o.scale.x = -1; o.frustumCulled = false; o.updateMatrixWorld() }
        this.scene.add(mesh)
        this.pickScene.add(pick)
        meshes.push(mesh, pick)
      }
      this.chunks[name] = { layer, meshes }
      this.refresh()
    })
    this.waiting.set(name, job)
    return job
  }

  addSkin(g) {
    const { mask, line } = outlineMaterials(this.shared)
    this.outline = line
    const grp = this.skin = new THREE.Group()
    for (const s of [1, -1]) {
      const a = new THREE.Mesh(g, mask); a.scale.x = s; a.renderOrder = 10; a.frustumCulled = false
      grp.add(a)
    }
    for (const s of [1, -1]) {
      const b = new THREE.Mesh(g, line); b.scale.x = s; b.renderOrder = 11; b.frustumCulled = false
      grp.add(b)
    }
    this.scene.add(grp)
    this.themeOutline()
  }

  setTheme({ paper, ink, dark }) {
    this.shared.uPaper.value.set(paper)
    this.ink = ink
    this.dark = dark
    this.shared.uInk.value = dark ? 0.12 : 0.34
    this.shared.uVivid.value = dark ? 1.5 : 1
    this.renderer.toneMappingExposure = dark ? 0.96 : 1.02
    this.scene.environmentIntensity = dark ? 0.4 : 0.62
    this.rim.intensity = dark ? 2.3 : 0.8
    if (this.ghost) this.ghost.material.uniforms.uColor.value.set(dark ? '#ff6a55' : '#c4281c')
    this.themeOutline()
    this.wake()
  }

  themeOutline() { if (this.outline && this.ink) this.outline.uniforms.uColor.value.set(this.ink) }

  // ---------- схема и видимость ----------
  async setScheme(s, { fly = true, view = 0 } = {}) {
    const first = !this.scheme
    this.scheme = s
    this.hidden.clear(); this.only = null; this.moved.clear(); this.sel = []
    this.cb.onHidden?.(0)
    this.layers = { ...this.layers, bone: !!s.on.bone, muscle: !!s.on.muscle, organ: !!s.on.organ, outline: !!s.on.outline, through: !!s.on.through }
    this.setExplode(0)
    this.vset = new Set(s.vessels)
    this.extra = false
    const list = s.labels.map(l => ({ ...l, part: this.findVessel(l.part ?? l.id, l.side, s) ?? this.findPart(l.id, l.side) })).filter(l => l.part)
    for (const l of list) { l.p = l.at ?? (l.part.kind === 'vessel' ? pointOn(l.part, l.t ?? 0.5, l.spl, this.pts) : l.part.c); l.side3 = l.part.side }
    this.labels.set(list)
    this.refresh()
    if (fly) this.fly(s.views[view], first ? 0 : 1100)
    const want = Object.entries(s.chunks).filter(([k]) => this.layers[k]).flatMap(([, v]) => v)
    if (this.layers.outline) want.push('skin')
    await Promise.all(want.map(n => this.need(n)))
  }

  findVessel(id, side, s = this.scheme) {
    const l = this.vessels.filter(a => a.id === id && (!a.var || a.var === (s.variant || 'body')))
    return l.find(a => a.side === side) ?? l.find(a => a.side === (s.side || 'r')) ?? l[0]
  }

  findPart(id, side) {
    const l = this.parts.filter(p => p && p.kind !== 'vessel' && p.id === id)
    return l.find(p => p.side === side) ?? l[0]
  }

  async setLayer(k, on) {
    this.layers[k] = on
    this.refresh()
    if (on) await Promise.all((k === 'outline' ? ['skin'] : this.scheme.chunks[k] ?? []).map(n => this.need(n)))
  }

  /** Пересчитать целевое состояние всех деталей. */
  refresh() {
    if (!this.ready || !this.scheme) return
    const s = this.scheme, sel = new Set(this.sel), act = Object.values(s.chunks).flat(), any = sel.size > 0
    for (let i = 0; i < this.N; i++) {
      const p = this.parts[i]
      if (!p) continue
      let on
      if (p.kind === 'vessel') on = this.vset.has(p.id) && (!p.var || p.var === (s.variant || 'body')) && (!s.side || !p.side || p.side === s.side || s.both?.includes(p.id))
      else on = this.layers[p.kind] && !!this.chunks[p.chunk] && act.includes(p.chunk) && !s.hide?.includes(p.id) && (!s.show?.[p.chunk] || s.show[p.chunk].includes(p.id)) && (!s.side || !p.side || p.side === s.side || (p.kind === 'bone' && !/arm|leg/.test(p.chunk)))
      if (this.hidden.has(i)) on = false
      if (this.only && !this.only.has(i)) on = false
      const o = i * 8, mv = this.moved.get(i)
      this.to[o + 3] = on ? 1 : 0
      p.cut = s.cut && (p.chunk === 'b-thorax' || p.chunk === 'm-trunk') ? s.cut[p.id] ?? (p.chunk === 'b-thorax' ? s.cut.ribs : 9) : 9
      this.to[o + 4] = sel.has(i) ? 1 : 0
      this.to[o + 5] = any && !sel.has(i) ? (p.kind === 'vessel' ? 0.82 : 0.4) : 0
      p.mv = mv
      p.gh = s.through && !s.through.includes(p.id) ? 0 : 1
    }
    for (const l of this.labels.items) l.show = this.to[l.part.slot * 8 + 3] > 0
    this.dirty = true
    this.wake()
  }

  setExtra(on) { this.extra = on; for (const v of this.scheme.extra?.vessels ?? []) on ? this.vset.add(v) : this.vset.delete(v); this.refresh() }

  visible(i) { return this.to[i * 8 + 3] > 0.5 }

  setExplode(v) { this.explode.to = v; this.dirty = true; this.wake() }

  select(slots, main = slots) { this.sel = slots; this.labels.mark(new Set(main), new Set(slots)); this.labels.measure(); this.refresh() }

  hide(i) { this.hidden.add(i); this.sel = this.sel.filter(x => x !== i); this.cb.onHidden?.(this.hidden.size + (this.only ? 1 : 0)); this.refresh() }
  isolate(slots) { this.only = new Set(slots); this.cb.onHidden?.(this.hidden.size + 1); this.refresh() }
  restore() { this.hidden.clear(); this.only = null; this.moved.clear(); this.setExplode(0); this.cb.onHidden?.(0); this.refresh() }

  setFlow(on) { this.flow = on; this.tween('uFlow', on ? 1 : 0, 400); this.wake() }

  tween(k, to, ms) { this.tw[k] = { from: this.shared[k].value, to, t: 0, ms: calm() ? 1 : ms } }

  /** «Наливка»: сосуды заполняются от сердца к периферии. */
  pour(ms = 2600) {
    if (calm()) return
    this.shared.uFill.value = 0
    this.tw.uFill = { from: 0, to: this.maxPath, t: 0, ms, done: () => { this.shared.uFill.value = 1e6 } }
    this.wake()
  }

  // ---------- камера ----------
  setInsets(i, instant) {
    this.insets = i
    const W = this.W || 1, H = this.Hh || 1
    this.shiftTo = [(i.l - i.r) / 2, (i.t - i.b) / 2]
    if (instant || !this.shiftSet) { this.shift = [...this.shiftTo]; this.shiftSet = true }
    void W; void H
    this.wake()
  }

  distFor(w, h) {
    const { l, r, t, b } = this.insets, compact = this.W < 760, side = compact ? 40 : this.labels.names ? Math.min(210, this.labels.colW + 40) : 70
    const fw = Math.max(120, this.W - l - r - side * 2), fh = Math.max(120, this.Hh - t - b - (compact ? 20 : 36))
    const s = Math.min(fw / w, fh / h)
    return this.Hh / (2 * TAN * s) / 1000
  }

  fly(v, ms = 900, keepDir) {
    if (!v) return
    const c = new THREE.Vector3(...v.c).multiplyScalar(0.001), d = this.distFor(v.w, v.h)
    const cur = this.pose(), aim = this.flight?.to ?? cur // ракурс, к которому камера уже летит
    const to = { c, az: keepDir ? aim.az : rad(v.az ?? 0), el: keepDir ? aim.el : rad(v.el ?? 0), d }
    if (!ms || calm()) { this.applyPose(to); this.flight = null; this.wake(); return }
    while (to.az - cur.az > Math.PI) to.az -= Math.PI * 2
    while (to.az - cur.az < -Math.PI) to.az += Math.PI * 2
    this.flight = { from: cur, to, t: 0, ms }
    this.wake()
  }

  pose() {
    const c = this.controls.target.clone(), o = this.camera.position.clone().sub(c), d = o.length() || 1
    return { c, az: Math.atan2(o.x, -o.y), el: Math.asin(THREE.MathUtils.clamp(o.z / d, -1, 1)), d }
  }

  applyPose({ c, az, el, d }) {
    this.controls.target.copy(c)
    this.camera.position.set(c.x + d * Math.sin(az) * Math.cos(el), c.y - d * Math.cos(az) * Math.cos(el), c.z + d * Math.sin(el))
    this.camera.lookAt(c)
  }

  /** Показать деталь крупно, не меняя ракурс. */
  focus(slots, ms = 900, least = 0) {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]
    for (const i of slots) { const p = this.parts[i], o = i * 8; for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p.lo[k] + this.now[o + k] * 1000); hi[k] = Math.max(hi[k], p.hi[k] + this.now[o + k] * 1000) } }
    const s = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2])
    const z = Math.min(Math.max(s * 1.55, 90, least, this.scheme.views[0].h * 0.22), this.scheme.views[0].h * 1.05)
    this.fly({ c: lo.map((v, k) => (v + hi[k]) / 2), w: Math.min(z, this.scheme.views[0].w * 1.2), h: z }, ms, true)
  }

  orbit(az, el) { const p = this.pose(); this.fly({ c: p.c.clone().multiplyScalar(1000).toArray(), w: 1, h: 1, az, el }, 800); this.flight && (this.flight.to.d = p.d); if (!this.flight) { this.applyPose({ ...p, az: rad(az), el: rad(el) }) } }

  // ---------- выбор и перетаскивание ----------
  pickAt(x, y, radius) {
    const n = radius * 2 + 1, W = this.W, H = this.Hh
    if (!this.rt || this.rt.width !== n) { this.rt?.dispose(); this.rt = new THREE.WebGLRenderTarget(n, n, { magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter }); this.buf = new Uint8Array(n * n * 4) }
    const [sx, sy] = this.shift
    this.camera.setViewOffset(W, H, x - radius - sx, y - radius - sy, n, n)
    const r = this.renderer, tm = r.toneMapping
    r.toneMapping = THREE.NoToneMapping
    r.setRenderTarget(this.rt); r.setClearColor(0, 0); r.clear(); r.render(this.pickScene, this.camera)
    r.readRenderTargetPixels(this.rt, 0, 0, n, n, this.buf)
    r.setRenderTarget(null); r.toneMapping = tm
    this.applyShift()
    let best = null, bd = 1e9, mid = null, md = 1e9
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const o = (j * n + i) * 4, id = this.buf[o] + this.buf[o + 1] * 256
      if (!id) continue
      const d = Math.hypot(i - radius, j - radius)
      if (this.buf[o + 2] > 127) { if (d < bd) { bd = d; best = id - 1 } } else if (d < md) { md = d; mid = id - 1 }
    }
    if (best != null && bd <= radius) return best
    return md <= 2.5 ? mid : null
  }

  bind() {
    const c = this.canvas
    let down = null
    c.addEventListener('pointerdown', e => {
      this.pointers = (this.pointers || 0) + 1
      down = { x: e.offsetX, y: e.offsetY, t: performance.now(), id: e.pointerId, multi: this.pointers > 1 }
      if (this.hand && this.pointers === 1 && this.ready) {
        const i = this.pickAt(e.offsetX, e.offsetY, e.pointerType === 'touch' ? 11 : 5)
        if (i != null) {
          this.controls.enabled = false
          const p = this.parts[i], w = new THREE.Vector3(...p.c).multiplyScalar(0.001).add(new THREE.Vector3(...this.now.slice(i * 8, i * 8 + 3)))
          const depth = w.clone().sub(this.camera.position).dot(this.camera.getWorldDirection(new THREE.Vector3()))
          const m = this.moved.get(i) || [0, 0, 0]
          this.drag = { i, x: e.offsetX, y: e.offsetY, k: 2 * depth * TAN / this.Hh, m: [...m] }
          c.setPointerCapture(e.pointerId)
        }
      }
    }, true)
    c.addEventListener('pointermove', e => {
      if (this.drag) {
        const d = this.drag, dx = (e.offsetX - d.x) * d.k, dy = -(e.offsetY - d.y) * d.k, X = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0), Y = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1)
        const v = [0, 1, 2].map(k => d.m[k] + X.getComponent(k) * dx + Y.getComponent(k) * dy)
        this.moved.set(d.i, v); this.parts[d.i].mv = v; this.now.set(this.target(d.i), d.i * 8); this.dirty = true; this.wake()
        return
      }
      if (e.pointerType !== 'mouse' || e.buttons || !this.ready) return
      this.hover = [e.offsetX, e.offsetY]; this.wake()
    })
    c.addEventListener('pointerleave', () => { this.hover = null; if (this.over != null) { this.over = null; this.cb.onHover?.(null) } })
    const up = e => {
      this.pointers = Math.max(0, (this.pointers || 1) - 1)
      const dragged = this.drag
      if (dragged) { this.drag = null; this.controls.enabled = true; if (this.moved.has(dragged.i)) this.cb.onHidden?.(this.hidden.size + this.moved.size) }
      if (!down || down.multi || e.type === 'pointercancel') { down = null; return }
      const still = Math.hypot(e.offsetX - down.x, e.offsetY - down.y) < (e.pointerType === 'touch' ? 9 : 4) && performance.now() - down.t < 600
      down = null
      if (!still || !this.ready) return
      const i = this.pickAt(e.offsetX, e.offsetY, e.pointerType === 'touch' ? 15 : 7)
      this.cb.onSelect(i == null ? null : { slot: i, from: 'model' })
    }
    c.addEventListener('pointerup', up, true)
    c.addEventListener('pointercancel', up, true)
    c.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true })
    c.addEventListener('webglcontextrestored', () => { this.lost = false; this.dirty = true; this.wake() })
  }

  target(i) {
    const p = this.parts[i], e = this.explode.v * 0.001, m = p.mv
    return [p.ex[0] * e + (m ? m[0] : 0), p.ex[1] * e + (m ? m[1] : 0), p.ex[2] * e + (m ? m[2] : 0)]
  }

  // ---------- кадр ----------
  resize(w, h) {
    this.W = w; this.Hh = h
    this.dpr = Math.min(devicePixelRatio || 1, 2)
    this.renderer.setPixelRatio(this.dpr * (this.scaleDown || 1))
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.applyShift()
    this.wake()
  }

  setScale(k) { this.scaleDown = k; this.scaledAt = performance.now(); this.pace = 16; this.renderer.setPixelRatio(this.dpr * (k || 1)); this.renderer.setSize(this.W, this.Hh, false); this.awake = 2 }

  applyShift() { const [x, y] = this.shift; this.camera.setViewOffset(this.W, this.Hh, -x, -y, this.W, this.Hh) }

  wake() { this.awake = 3 }

  dispose() { this.gone = true; this.labels.svg.remove(); this.labels.box.remove(); this.controls.dispose(); this.renderer.dispose() }

  loop(t) {
    if (this.gone) return
    requestAnimationFrame(this.loop)
    const dt = Math.min(50, t - (this.last || t)); this.last = t
    if (!this.ready || !this.W || this.lost) return
    let busy = this.step(dt)
    if (this.controls.enabled && !this.flight) this.controls.update()
    if (this.flow) busy = true
    if (busy) this.awake = Math.max(this.awake || 0, 2)
    if (!this.awake) { if (this.scaleDown) this.setScale(0); return }
    this.awake--
    this.pace = (this.pace ?? 16) * 0.9 + dt * 0.1
    if (this.pace > 42 && !this.scaleDown && t - (this.scaledAt || 0) > 1500) this.setScale(0.7)
    this.draw(dt)
  }

  step(dt) {
    let busy = false
    const k = 1 - Math.exp(-dt / 95)
    if (this.shiftTo) { let far = false; for (const i of [0, 1]) { const d = this.shiftTo[i] - this.shift[i]; if (Math.abs(d) > 0.3) { this.shift[i] += d * k; far = true } else this.shift[i] = this.shiftTo[i] } if (far) busy = true; this.applyShift() }
    for (const [name, w] of Object.entries(this.tw)) {
      w.t += dt
      const u = Math.min(1, w.t / w.ms)
      this.shared[name].value = w.from + (w.to - w.from) * (name === 'uFill' ? u * (0.35 + 0.65 * u) : ease(u))
      if (u >= 1) { delete this.tw[name]; w.done?.() }
      busy = true
    }
    if (this.flight) {
      const f = this.flight
      f.t += dt
      const u = ease(Math.min(1, f.t / f.ms)), a = f.from, b = f.to
      this.applyPose({ c: a.c.clone().lerp(b.c, u), az: a.az + (b.az - a.az) * u, el: a.el + (b.el - a.el) * u, d: Math.exp(Math.log(a.d) + (Math.log(b.d) - Math.log(a.d)) * u) })
      if (f.t >= f.ms) { this.flight = null; this.controls.update() }
      busy = true
    }
    const was = this.explode.v
    if (Math.abs(this.explode.to - this.explode.v) > 0.0008) { this.explode.v += (this.explode.to - this.explode.v) * (calm() ? 1 : 1 - Math.exp(-dt / 130)); this.dirty = true } else if (this.explode.v !== this.explode.to) { this.explode.v = this.explode.to; this.dirty = true }
    this.shared.uExplode.value = Math.min(1, this.explode.v * 1.6)
    // детали расходятся, камера чуть отъезжает
    if (was !== this.explode.v && !this.flight) { const c = this.controls.target; this.camera.position.sub(c).multiplyScalar((1 + 0.24 * this.explode.v) / (1 + 0.24 * was)).add(c) }
    if (this.dirty) {
      let far = false
      const f = calm() ? 1 : k
      for (let i = 0; i < this.N; i++) {
        const p = this.parts[i]
        if (!p) continue
        const o = i * 8, T = this.target(i), D = this.data, s = i * 12
        for (let c = 0; c < 3; c++) { const d = T[c] - this.now[o + c]; if (Math.abs(d) > 2e-5) { this.now[o + c] += d * (this.explode.v !== this.explode.to ? 1 : f); far = true } else this.now[o + c] = T[c] }
        for (let c = 3; c < 6; c++) { const d = this.to[o + c] - this.now[o + c]; if (Math.abs(d) > 0.004) { this.now[o + c] += d * f; far = true } else this.now[o + c] = this.to[o + c] }
        D[s] = this.now[o]; D[s + 1] = this.now[o + 1]; D[s + 2] = this.now[o + 2]; D[s + 3] = this.now[o + 3]
        D[s + 4] = this.now[o + 4]; D[s + 5] = this.now[o + 5]
        D[s + 6] = p.kind === 'vessel' ? p.gh ?? 1 : p.mv ? 1 : 0
        D[s + 7] = p.cut ?? 9
      }
      this.state.needsUpdate = true
      this.dirty = far
      busy = busy || far
      for (const c of Object.values(this.chunks)) if (c.meshes) for (const m of c.meshes) m.visible = true
      this.cullChunks()
      this.packVessels()
    }
    const g = this.ghost?.material.uniforms.uAlpha
    if (g) { const to = this.layers.through ? 1 : 0; if (Math.abs(to - g.value) > 0.01) { g.value += (to - g.value) * k; busy = true } else g.value = to }
    if (this.outline) { const u = this.outline.uniforms.uAlpha, to = this.layers.outline ? Math.max(0, 1 - this.explode.to * 5) : 0; if (Math.abs(to - u.value) > 0.01) { u.value += (to - u.value) * k; busy = true } else u.value = to; this.skin.visible = u.value > 0.01 }
    return busy
  }

  /** В видеокарту идут только сосуды текущей схемы. */
  packVessels() {
    const on = this.vessels.filter(v => this.now[v.slot * 8 + 3] > 0.004 || this.to[v.slot * 8 + 3] > 0), key = on.map(v => v.slot).join()
    if (key === this.packed) return
    this.packed = key
    const out = new Uint32Array(on.reduce((a, v) => a + v.i[1], 0))
    let o = 0
    for (const v of on) { out.set(this.vesselIndex.subarray(v.i[0], v.i[0] + v.i[1]), o); o += v.i[1] }
    this.vesselMesh.geometry.setIndex(new THREE.BufferAttribute(out, 1))
  }

  /** Полностью скрытые части не отправляем на видеокарту. */
  cullChunks() {
    for (const [name, c] of Object.entries(this.chunks)) {
      if (!c.meshes) continue
      let r = false, l = false
      this.atlas.parts.forEach((p, i) => { if (p.chunk !== name) return; if (this.now[i * 8 + 3] > 0.004) r = true; if (p.pair && this.now[(i + this.P) * 8 + 3] > 0.004) l = true })
      c.meshes.forEach((m, i) => { m.visible = i < 2 ? r : l })
    }
  }

  draw(dt) {
    const cam = this.camera, c = this.controls.target, d = cam.position.distanceTo(c)
    cam.near = Math.max(0.004, d - 1.6); cam.far = d + 2.4
    cam.updateProjectionMatrix(); cam.updateMatrixWorld()
    this.shared.uPx.value = 2 * d * TAN / this.Hh
    if (this.flow && !this.frozen) this.shared.uTime.value += dt / 1000
    const X = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), Y = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1), Z = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 2)
    const vr = Math.min(1.15, d * TAN * Math.max(1, cam.aspect * 0.8) * 1.05), key = this.key
    key.target.position.copy(c); key.position.copy(c).addScaledVector(X, -0.55 * 2).addScaledVector(Y, 0.85 * 2).addScaledVector(Z, 1.15 * 2)
    const sc = key.shadow.camera
    sc.left = sc.bottom = -vr; sc.right = sc.top = vr; sc.near = 0.4; sc.far = 5.4; sc.updateProjectionMatrix()
    const texel = 2 * vr / key.shadow.mapSize.x
    key.shadow.normalBias = texel * 1.1; key.shadow.bias = -texel * 0.12
    this.rim.target.position.copy(c); this.rim.position.copy(c).addScaledVector(X, 2.2).addScaledVector(Y, 0.6).addScaledVector(Z, -1.4)
    this.scene.environmentRotation.set(0, 0, Math.atan2(cam.position.x - c.x, -(cam.position.y - c.y)))
    if (this.outline) { const u = this.outline.uniforms; u.uRes.value.set(this.W, this.Hh); u.uW.value = (this.W < 760 ? 1.5 : 2.1) * (this.scheme?.id === 'body' ? 0.8 : 1); const v = this.scheme?.views[0]; if (v) u.uFocus.value.set(v.c[0] / 1000, v.c[1] / 1000, v.c[2] / 1000, this.scheme.outlineR ?? 5) }
    this.renderer.info.reset()
    this.renderer.render(this.scene, cam)
    this.drawLabels()
    if (this.hover && !this.flight) { const h = this.hover; this.hover = null; const i = this.pickAt(h[0], h[1], 5); if (i !== this.over) { this.over = i; this.cb.onHover?.(i, h) } else if (i != null) this.cb.onHover?.(i, h) }
  }

  setLabelMode(m) { this.labels.names = m === 'names'; this.labels.root.hidden = m === 'off'; this.labels.measure(); this.snap = true; this.wake() }

  drawLabels() {
    if (!this.labels.items.length || this.labels.root.hidden) return
    const W = this.W, H = this.Hh, v = new THREE.Vector3(), compact = W < 760, i = this.insets
    const P = this.labels.items.map(l => {
      const o = l.part.slot * 8
      v.set(l.p[0] / 1000 + this.now[o], l.p[1] / 1000 + this.now[o + 1], l.p[2] / 1000 + this.now[o + 2]).project(this.camera)
      const x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * H
      return v.z > 1 || x < i.l - 6 || x > W - i.r + 6 || y < i.t - 4 || y > H - i.b + 4 ? null : [x, y]
    })
    const half = (this.scheme.views[0].w / 2 + 14) / (this.shared.uPx.value * 1000), cx = W / 2 + this.shift[0]
    const free = { ml: cx - half, mr: cx + half, l: i.l + (compact ? 10 : 16), r: W - i.r - (compact ? 10 : 16), t: i.t + 8, b: H - i.b - 8 }
    if (!this.labels.layout(P, free, this.snap, compact)) this.wake()
    this.snap = false
  }
}
