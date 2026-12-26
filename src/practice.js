// Подбор заданий и память о том, что уже выучено.
import { ARTERIES, artery, baseId } from './data/arteries.js'
import { QUESTIONS, TOPICS } from './data/questions.js'
import { SCHEMES } from './data/schemes.js'
import { keep } from './store.js'

const KEY = 'practice', DAY = 864e5, GAP = [0, 1, 3, 7, 16, 35]
export const shuffle = a => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]] } return b }

let mem = { cards: {}, miss: {}, topics: TOPICS.map(t => t.id) }
try { mem = { ...mem, ...JSON.parse(localStorage.getItem(KEY) || '{}') } } catch { /* начнём с чистого листа */ }
export const memory = () => mem
const save = () => keep(KEY, JSON.stringify(mem))
export function setTopics(t) { mem = { ...mem, topics: t }; save() }

const schemeById = id => SCHEMES.find(s => s.id === id)

/** Артерии темы, которые подписаны на плакатах, со схемой, где их показать. */
export function vesselsOf(topics) {
  const out = new Map()
  for (const t of TOPICS) if (topics.includes(t.id)) for (const sid of t.schemes) for (const l of schemeById(sid).labels) {
    const id = baseId(l.id)
    if (ARTERIES[id] && !ARTERIES[id].group && !out.has(id)) out.set(id, { id, raw: l.id, side: l.side, scheme: sid, topic: t.id })
  }
  return [...out.values()]
}

const options = (ok, wrong) => shuffle([{ t: ok, ok: true }, ...wrong.map(t => ({ t, ok: false }))])
const mc = q => ({ kind: 'mc', key: q.key, topic: q.topic, q: q.q, id: q.id, why: q.why, answer: q.a, options: options(q.a, q.w) })
function task(kind, v) {
  const ru = artery(v.id).ru, base = { kind, key: `${kind}:${v.id}`, topic: v.topic, id: v.id, raw: v.raw, side: v.side, scheme: v.scheme, answer: ru }
  if (kind === 'find') return { ...base, q: ru }
  const near = schemeById(v.scheme).labels.map(l => artery(l.id)?.ru).filter(n => n && n !== ru)
  return { ...base, q: 'Как называется выделенная артерия?', options: options(ru, shuffle([...new Set(near)]).slice(0, 3)) }
}

export function makeQuiz(topics, n = 10) { return shuffle(QUESTIONS.filter(q => topics.includes(q.topic))).slice(0, n).map(mc) }
export function makeModel(topics, n = 10) { return shuffle(vesselsOf(topics)).slice(0, n).map((v, i) => task(i % 2 ? 'find' : 'name', v)) }
export function makeExam(topics) { return shuffle([...makeQuiz(topics, 20), ...makeModel(topics, 10)]) }
export function missCount(topics) { return Object.keys(mem.miss).filter(k => { const q = fromKey(k); return q && topics.includes(q.topic) }).length }
export function makeMistakes(topics) { return shuffle(Object.keys(mem.miss).map(fromKey).filter(q => q && topics.includes(q.topic))).slice(0, 30) }
function fromKey(k) {
  const q = QUESTIONS.find(x => x.key === k)
  if (q) return mc(q)
  const [kind, id] = k.split(':'), v = vesselsOf(TOPICS.map(t => t.id)).find(x => x.id === id)
  return v && (kind === 'find' || kind === 'name') ? task(kind, v) : null
}
export function record(key, ok) {
  const miss = { ...mem.miss }
  ok ? delete miss[key] : (miss[key] = (miss[key] || 0) + 1)
  mem = { ...mem, miss }
  save()
}

// ---------- карточки ----------
export function deck(topics, kind) {
  return kind === 'q'
    ? QUESTIONS.filter(q => topics.includes(q.topic)).map(q => ({ key: 'q:' + q.key, q: q.q, a: q.a, why: q.why, id: q.id, topic: q.topic }))
    : vesselsOf(topics).map(v => ({ key: 'a:' + v.id, id: v.id, raw: v.raw, side: v.side, scheme: v.scheme, topic: v.topic }))
}
export function deckStats(topics, kind) {
  const d = deck(topics, kind), now = Date.now()
  let due = 0, fresh = 0, known = 0
  for (const c of d) { const m = mem.cards[c.key]; if (!m) fresh++; else { if (m.t <= now) due++; if (m.b >= 2) known++ } }
  return { all: d.length, due, fresh, known }
}
export function session(topics, kind, n = 20) {
  const now = Date.now(), d = deck(topics, kind)
  const due = d.filter(c => mem.cards[c.key]?.t <= now).sort((a, b) => mem.cards[a.key].t - mem.cards[b.key].t), fresh = shuffle(d.filter(c => !mem.cards[c.key]))
  const q = [...due, ...fresh].slice(0, n)
  return q.length ? q : shuffle(d).slice(0, n)
}
export function rate(key, know) {
  const b = know ? Math.min(5, (mem.cards[key]?.b ?? 0) + 1) : 0
  mem = { ...mem, cards: { ...mem.cards, [key]: { b, t: Date.now() + GAP[b] * DAY } } }
  save()
}
