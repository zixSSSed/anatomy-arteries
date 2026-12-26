import { Hand, HeartPulse, RotateCcw, Tags } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { restoreAll, schemeOf, set, setExplode, setExtra, setFlow, setHand, setLabels, toggleLayer, useStore } from '../store.js'
import { IconButton } from './bits.jsx'

const LAYERS = [['bone', 'Кости'], ['muscle', 'Мышцы'], ['organ', 'Органы'], ['outline', 'Контур'], ['through', 'Пунктир']]
const TIPS = { outline: 'Контур тела', through: 'Показывать пунктиром артерии за костями и органами' }

export function LayerToggles() {
  const layers = useStore(s => s.layers), extra = useStore(s => s.extra), scheme = schemeOf(useStore(s => s.scheme))
  return (
    <div className="layers" role="group" aria-label="Слои">
      {LAYERS.filter(([k]) => k === 'outline' || k === 'through' || scheme.chunks[k]).map(([k, name]) => (
        <button key={k} type="button" className={`layer ${k}`} aria-pressed={!!layers[k]} title={TIPS[k]} onClick={() => toggleLayer(k, !layers[k])}><i aria-hidden="true" />{name}</button>
      ))}
      {scheme.extra && <button type="button" className="layer vessel" aria-pressed={extra} onClick={() => setExtra(!extra)}><i aria-hidden="true" />{scheme.extra.name}</button>}
    </div>
  )
}

export function Explode() {
  const v = useStore(s => s.explode), hand = useStore(s => s.hand), hidden = useStore(s => s.hidden)
  return (
    <div className="explode">
      <label htmlFor="explode">Разобрать</label>
      <input id="explode" type="range" min="0" max="1" step="0.01" value={v} style={{ '--v': v }} onChange={e => setExplode(+e.target.value)} aria-valuetext={`${Math.round(v * 100)}%`} />
      <IconButton icon={Hand} label="Двигать детали рукой" on={hand} onClick={() => setHand(!hand)} />
      <IconButton icon={RotateCcw} label="Собрать и вернуть всё на место" disabled={!v && !hidden} onClick={restoreAll} />
    </div>
  )
}

const NEXT = { names: 'numbers', numbers: 'off', off: 'names' }, WORD = { names: 'Названия', numbers: 'Номера', off: 'Без подписей' }
export function LabelsButton({ compact }) {
  const v = useStore(s => s.labels)
  const next = compact ? (v === 'off' ? 'numbers' : 'off') : NEXT[v]
  return <button type="button" className="btn flat" onClick={() => setLabels(next)} title="Подписи на модели: названия, только номера, без подписей"><Tags size={16} strokeWidth={1.5} aria-hidden="true" />{compact ? (v === 'off' ? 'Без номеров' : 'Номера') : WORD[v]}</button>
}
export function FlowButton() {
  const on = useStore(s => s.flow)
  return <button type="button" className="btn flat" aria-pressed={on} onClick={() => setFlow(!on)}><HeartPulse size={16} strokeWidth={1.5} aria-hidden="true" />Кровоток</button>
}

export default function Dock() {
  const el = useRef(null)
  useLayoutEffect(() => {
    // панель может перейти в две строки: карточка, плакат и сцена должны это знать
    const f = () => { const h = el.current.offsetHeight + 34; document.documentElement.style.setProperty('--dock', h + 'px'); set({ dock: h }) }
    const o = new ResizeObserver(f)
    o.observe(el.current)
    f()
    return () => o.disconnect()
  }, [])
  return (
    <div className="dock" ref={el}>
      <LayerToggles />
      <span className="rule" />
      <Explode />
      <span className="rule" />
      <FlowButton />
      <LabelsButton />
    </div>
  )
}
