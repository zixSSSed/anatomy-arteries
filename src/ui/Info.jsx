import { ChevronLeft, EyeOff, Focus, Route, ScanSearch, X } from 'lucide-react'
import { ARTERIES, baseId } from '../data/arteries.js'
import { POSTERS } from '../data/posters.js'
import { SCHEMES } from '../data/schemes.js'
import { structure } from '../data/structures.js'
import { clear, goTo, pathOf, ref, showPath, sideWord, useStore } from '../store.js'
import { IconButton, sentence } from './bits.jsx'

const byName = new Map(Object.entries(ARTERIES).map(([id, a]) => [a.ru.toLowerCase(), id]))
const singular = { 'задние межрёберные артерии': 'intercostales-posteriores', 'подрёберная артерия': 'subcostalis', 'верхние диафрагмальные артерии': 'phrenicae-superiores', 'селезёночные ветви': 'rami-lienales', 'прободающие артерии': 'perforantes', 'общие ладонные пальцевые артерии': 'digitales-palmares-communes', 'левая общая сонная артерия': 'carotis-communis.l', 'правая общая сонная артерия': 'carotis-communis.r', 'левая подключичная артерия': 'subclavia.l', 'правая подключичная артерия': 'subclavia.r', 'верхние поджелудочно-двенадцатиперстные артерии': 'pancreaticoduodenalis-superior', 'ветви грудной аорты': 'aorta-thoracica', 'ветви брюшной аорты': 'aorta-abdominalis' }
const linkOf = t => singular[t.toLowerCase()] ?? byName.get(t.toLowerCase())

/** Где эта артерия подписана на плакатах: номер и название, если оно отличается. */
export function onPosters(id) {
  const out = []
  for (const s of SCHEMES) for (const l of s.labels) {
    if (baseId(l.id) !== id || !s.poster) continue
    const k = `${s.poster}|${l.n}`
    if (!out.some(o => o.k === k)) out.push({ k, num: POSTERS[s.poster].num, title: POSTERS[s.poster].title, n: l.n, name: ARTERIES[id]?.poster?.[s.poster] })
  }
  return out
}

export default function Info({ mobile }) {
  const sel = useStore(s => s.sel), path = useStore(s => s.path)
  if (!sel) return null
  const A = sel.vessel ? ARTERIES[sel.id] : null, d = A ?? structure(sel.id), slots = sel.slots, st = ref.stage
  const chain = A ? pathOf(sel.id, sel.side) : [], posters = A ? onPosters(sel.id) : []
  const go = v => { const [id, side] = v.split('.'); goTo(id, side || sel.side || undefined) }
  return (
    <article className="info" aria-live="polite">
      <header>
        {mobile && <button type="button" className="text back" onClick={clear}><ChevronLeft size={18} strokeWidth={1.5} aria-hidden="true" />Назад</button>}
        <h2>{d.ru}</h2>
        {d.la && <p className="latin" lang="la" translate="no">{d.la}</p>}
        {sel.side && !A?.group && <p className="quiet">{sideWord[sel.side]}</p>}
        {!mobile && <IconButton icon={X} label="Закрыть" onClick={clear} />}
      </header>
      {slots.length > 0 && (
        <div className="acts">
          <button type="button" className="btn" onClick={() => st.focus(slots)}><ScanSearch size={16} strokeWidth={1.5} aria-hidden="true" />Приблизить</button>
          {A && chain.length > 1 && <button type="button" className="btn" aria-pressed={path} onClick={() => showPath(!path)}><Route size={16} strokeWidth={1.5} aria-hidden="true" />Путь крови</button>}
          <button type="button" className="btn" title="Скрыть всё остальное" onClick={() => { st.isolate(slots); st.focus(slots) }}><Focus size={16} strokeWidth={1.5} aria-hidden="true" />Отдельно</button>
          <button type="button" className="btn" onClick={() => { slots.forEach(i => st.hide(i)); clear() }}><EyeOff size={16} strokeWidth={1.5} aria-hidden="true" />Убрать</button>
        </div>
      )}
      {A && (
        <>
          {A.from && <Row t="Начало">{sentence(A.from)}</Row>}
          {A.extra && A.up && <Row t="Начало">{ARTERIES[A.up].ru}</Row>}
          {A.way && <Row t="Ход">{sentence(A.way)}</Row>}
          {A.br?.length > 0 && (
            <Row t="Ветви">
              <ul className="branches">
                {A.br.map(b => { const l = linkOf(b); return <li key={b}>{l ? <button type="button" className="link" onClick={() => go(l)}>{b}</button> : b}</li> })}
              </ul>
            </Row>
          )}
          <Row t={A.extra ? 'Коротко' : 'Питает'}>{sentence(A.to)}</Row>
          {A.note && <div className="note"><h3>Запомнить</h3><p>{sentence(A.note)}</p></div>}
          {chain.length > 1 && (
            <Row t="Путь крови от сердца">
              <ol className="chain">
                {chain.map(k => <li key={k} aria-current={k === sel.id ? 'true' : undefined}>{k === sel.id ? ARTERIES[k].ru : <button type="button" className="link" onClick={() => go(k)}>{ARTERIES[k].ru}</button>}</li>)}
              </ol>
            </Row>
          )}
          {posters.length > 0 && (
            <Row t="На плакатах">
              <ul className="branches">
                {posters.map(p => <li key={p.k}>{p.num ? `Плакат ${p.num}` : `«${p.title}»`}, номер {p.n}{p.name && <span className="quiet">: «{p.name}»</span>}</li>)}
              </ul>
            </Row>
          )}
        </>
      )}
      {!A && (d.note ? <Row t="Связь с артериями">{sentence(d.note)}</Row> : null)}
    </article>
  )
}

function Row({ t, children }) {
  return <section><h3>{t}</h3>{typeof children === 'string' ? <p>{children}</p> : children}</section>
}
