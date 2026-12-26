import { useEffect, useRef } from 'react'
import { POSTERS } from '../data/posters.js'
import { SCHEMES } from '../data/schemes.js'
import { nameOf, openScheme, selectId, useStore } from '../store.js'
import { baseId } from '../data/arteries.js'

export const posterNumber = s => (s.poster ? POSTERS[s.poster].num : null)

export function Legend({ scheme }) {
  const sel = useStore(s => s.sel)
  if (!scheme.labels.length) return <p className="quiet pad">Нажмите на сосуд или выберите схему: модель повернётся к нужной области</p>
  return (
    <ol className="legend" style={{ '--n': scheme.labels.some(l => l.n.length > 5) ? '62px' : scheme.labels.some(l => l.n.length > 2) ? '44px' : '22px' }}>
      {scheme.labels.map(l => {
        const on = sel && sel.id === baseId(l.id) && (!l.side || !sel.side || l.side === sel.side)
        return (
          <li key={l.n}>
            <button type="button" className="row" aria-current={on ? 'true' : undefined} onClick={() => selectId(l.id, l.side)}>
              <b>{l.n}</b>
              <span>{nameOf(l.id)}{twin(scheme, l) && <small>{l.side === 'r' ? 'справа' : 'слева'}</small>}</span>
            </button>
          </li>
        )
      })}
    </ol>
  )
}
const twin = (s, l) => l.side && s.labels.some(x => x !== l && x.id === l.id)

export function SchemeList({ onOpen, withLegend = true }) {
  const scheme = useStore(s => s.scheme), box = useRef(null)
  useEffect(() => { box.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, [scheme])
  return (
    <ul className="schemes" ref={box}>
      {SCHEMES.map(s => {
        const on = s.id === scheme, num = posterNumber(s)
        return (
          <li key={s.id}>
            <button type="button" className="scheme" aria-current={on ? 'page' : undefined} onClick={() => { openScheme(s.id); onOpen?.() }}>
              <span>{s.title}</span>
              {num && <span className="plate" title={`Плакат ${num}`}>{num}</span>}
            </button>
            {withLegend && on && <Legend scheme={s} />}
          </li>
        )
      })}
    </ul>
  )
}
