import { X, ZoomIn, ZoomOut } from 'lucide-react'
import { useState } from 'react'
import { baseId } from '../data/arteries.js'
import { POSTERS } from '../data/posters.js'
import { nameOf, schemeOf, selectId, set, useStore } from '../store.js'
import { IconButton } from './bits.jsx'

/** Фото плаката. Номера нажимаются и показывают сосуд на модели. */
export default function Poster({ mobile }) {
  const scheme = schemeOf(useStore(s => s.scheme)), sel = useStore(s => s.sel), [big, setBig] = useState(false)
  const P = POSTERS[scheme.poster]
  if (!P) return null
  const f = P.figs[scheme.fig || ''], name = P.num ? `Плакат ${P.num}` : 'Плакат без номера'
  const label = n => scheme.labels.find(l => l.n.split(', ').includes(n))
  const pick = l => { selectId(l.id, l.side); if (mobile) set({ poster: false }) }
  return (
    <section className={'poster' + (big ? ' big' : '')} aria-label={name}>
      <header>
        <h2>{name}</h2>
        <IconButton icon={big ? ZoomOut : ZoomIn} label={big ? 'Уменьшить' : 'Увеличить'} onClick={() => setBig(!big)} />
        <IconButton icon={X} label="Закрыть плакат" onClick={() => set({ poster: false })} />
      </header>
      <div className="sheetbox">
        <div className="photo" style={{ aspectRatio: `${f.w} / ${f.h}` }}>
          <img src={`${import.meta.env.BASE_URL}${f.src}?v=${__V__}`} width={f.w} height={f.h} alt={`Фото: ${name}, «${P.title}»`} />
          {f.pts.map(([n, x, y, lost], i) => {
            const l = label(n)
            if (!l) return null
            const on = sel && sel.id === baseId(l.id)
            return <button key={i} type="button" className={'spot' + (lost ? ' lost' : '')} aria-pressed={!!on} aria-label={`${n}. ${nameOf(l.id)}`} title={nameOf(l.id)} style={{ left: `${x * 100}%`, top: `${y * 100}%` }} onClick={() => pick(l)}>{lost ? n : ''}</button>
          })}
        </div>
      </div>
      {f.pts.some(p => p[3]) && <p className="quiet pad">Номера в рамке на фото не видны, их место восстановлено по указателям</p>}
    </section>
  )
}
