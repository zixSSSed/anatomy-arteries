// Состояние приложения и действия над сценой.
import { useSyncExternalStore } from 'react'
import { ARTERIES, artery, baseId } from './data/arteries.js'
import { SCHEMES } from './data/schemes.js'
import { hasStructure, structure } from './data/structures.js'

const saved = k => { try { return localStorage.getItem(k) } catch { return null } }
export const keep = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v) } catch { /* хранилище может быть закрыто */ } }

let state = {
  mode: 'atlas', scheme: 'body', view: 0, sel: null, layers: {}, explode: 0, hand: false, flow: false, extra: false,
  labels: saved('labels') || 'names', theme: saved('theme') || 'auto', hidden: 0, poster: false, search: false, about: false,
  ready: false, busy: false, failed: null, load: { got: 0, all: 0 }, hint: true, hover: null, path: false, dock: 92,
}
const subs = new Set()
export const get = () => state
export function set(p) { state = { ...state, ...(typeof p === 'function' ? p(state) : p) }; subs.forEach(f => f()) }
export const useStore = sel => useSyncExternalStore(f => (subs.add(f), () => subs.delete(f)), () => sel(state))

export const ref = { stage: null, onPick: null }
export const schemeOf = id => SCHEMES.find(s => s.id === id)

/** Имя детали или артерии на этой схеме. */
export function nameOf(id) { return artery(id)?.ru ?? structure(id).ru }

function labelsFor(s) {
  const list = s.labels.map(l => ({ ...l, name: nameOf(l.id) }))
  return [...list, ...(s.links ?? []).map(l => ({ ...l, n: '', link: true, title: l.name }))]
}

export async function openScheme(id, { view = 0, sel, side, fly = true } = {}) {
  const s = schemeOf(id) ?? SCHEMES[0], st = ref.stage
  set({ scheme: s.id, view, sel: null, explode: 0, extra: false, path: false, hidden: 0, layers: { bone: !!s.on.bone, muscle: !!s.on.muscle, organ: !!s.on.organ, outline: !!s.on.outline, through: !!s.on.through } })
  if (!st?.ready) return
  const job = st.setScheme({ ...s, labels: labelsFor(s) }, { view, fly })
  if (sel) selectId(sel, side, { focus: false })
  route()
  await job.catch(e => set({ failed: String(e.message || e) }))
  set({ load: { got: 0, all: 0 } })
}

const sideWord = { r: 'справа', l: 'слева' }

/** Все видимые на схеме сосуды с этим именем (или деталь). */
export function slotsOf(id, side) {
  const st = ref.stage, A = ARTERIES[baseId(id)], s = schemeOf(state.scheme)
  if (!st?.ready) return []
  if (A) {
    const ids = A.group ?? [baseId(id)]
    const all = st.vessels.filter(v => ids.includes(baseId(v.id)) && (!v.var || v.var === (s.variant || 'body')) && st.vset?.has(v.id))
    const bySide = side ? all.filter(v => !v.side || v.side === side) : all
    return (bySide.length ? bySide : all).filter(v => !s.side || !v.side || v.side === s.side).map(v => v.slot)
  }
  return st.parts.filter(p => p && p.kind !== 'vessel' && p.id === id && (!side || !p.side || p.side === side)).map(p => p.slot)
}

export function selectId(id, side, { focus = true } = {}) {
  const slots = slotsOf(id, side)
  set({ sel: { id: ARTERIES[baseId(id)] ? baseId(id) : id, side: side || '', slots, vessel: !!artery(id) }, path: false, hint: false, search: false })
  ref.stage?.select(slots)
  if (focus && slots.length) ref.stage.focus(slots)
  route()
}

/** Выбрать артерию, даже если её нет на текущей схеме: открыть схему, где она есть. */
export function goTo(id, side) {
  const b = baseId(id), here = schemeOf(state.scheme), has = s => s.vessels.some(v => baseId(v) === b) || ARTERIES[b]?.group?.every(g => s.vessels.includes(g))
  const owns = s => s.labels.some(l => baseId(l.id) === b)
  if (!ARTERIES[b]) {
    const part = ref.stage?.parts.find(p => p && p.kind !== 'vessel' && p.id === id)
    if (!part) return
    const s = Object.values(here.chunks).flat().includes(part.chunk) ? here : SCHEMES.find(x => x.id !== 'body' && Object.values(x.chunks).flat().includes(part.chunk) && !x.hide?.includes(id) && (!x.show?.[part.chunk] || x.show[part.chunk].includes(id))) ?? SCHEMES[0]
    const after = async () => { if (!ref.stage.layers[part.kind]) await toggleLayer(part.kind, true); selectId(id) }
    return s === here ? after() : openScheme(s.id).then(after)
  }
  const target = has(here) && (owns(here) || !SCHEMES.some(owns)) ? here : SCHEMES.find(s => owns(s)) ?? SCHEMES.find(s => s.id !== 'body' && has(s)) ?? SCHEMES[0]
  if (target === here) return selectId(id, side)
  openScheme(target.id)
  setTimeout(() => selectId(id, side), 60)
}

export function clear() { ref.stage?.select([]); set({ sel: null, path: false }); route() }

/** Цепочка сосудов от сердца до артерии. */
export function pathOf(id, side) {
  const out = []
  let k = baseId(id), n = 0
  while (k && ARTERIES[k] && n++ < 20) { out.unshift(k); k = side === 'l' && ARTERIES[k].upL ? ARTERIES[k].upL : ARTERIES[k].up }
  return out
}
export function showPath(on) {
  const { sel } = state
  if (!sel) return
  set({ path: on })
  ref.stage.select(on ? pathOf(sel.id, sel.side).flatMap(k => slotsOf(k, sel.side || undefined)) : sel.slots, sel.slots)
  if (on) setFlow(true)
}

export async function toggleLayer(k, on) { set(s => ({ layers: { ...s.layers, [k]: on } })); await ref.stage.setLayer(k, on); set({ load: { got: 0, all: 0 } }) }
export function setExplode(v) { set({ explode: v, hint: false }); ref.stage.setExplode(v) }
export function setFlow(on) { set({ flow: on }); ref.stage.setFlow(on) }
export function setHand(on) { set({ hand: on, hint: false }); ref.stage.hand = on; ref.stage.canvas.style.cursor = on ? 'grab' : '' }
export function setExtra(on) { set({ extra: on }); ref.stage.setExtra(on) }
export function setLabels(v) { set({ labels: v }); keep('labels', v) }
export function setView(i) { set({ view: i }); ref.stage.fly(schemeOf(state.scheme).views[i], 1000) }
export function restoreAll() { ref.stage.restore(); set({ explode: 0, hidden: 0 }); ref.stage.fly(schemeOf(state.scheme).views[state.view], 900) }

export function setTheme(t) { set({ theme: t }); keep('theme', t === 'auto' ? null : t) }

// ---------- адресная строка ----------
let quiet = false
export function route() {
  const h = state.mode === 'practice' ? '#/practice' : `#/${state.scheme}${state.sel ? '/' + state.sel.id + (state.sel.side ? '.' + state.sel.side : '') : ''}`
  if (location.hash !== h) { quiet = true; history.replaceState(null, '', h) }
  quiet = false
}
export function readRoute() {
  const [, a, b] = location.hash.split('/')
  if (a === 'practice') return { mode: 'practice' }
  const s = SCHEMES.find(x => x.id === a)
  const [id, side] = (b || '').split('.')
  return { mode: 'atlas', scheme: s ? s.id : 'body', sel: id && (ARTERIES[id] || hasStructure(id)) ? id : null, side: side === 'r' || side === 'l' ? side : undefined }
}
export const isQuiet = () => quiet
export { sideWord }
if (import.meta.env.DEV) window.app = { get, set, openScheme, selectId, slotsOf, setExplode, setFlow, setHand, setView, toggleLayer, showPath, goTo, restoreAll, setLabels, pathOf }
