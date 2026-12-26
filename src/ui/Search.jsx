import { Search as Icon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { ARTERIES } from '../data/arteries.js'
import { structure } from '../data/structures.js'
import { goTo, ref, set, useStore } from '../store.js'
import { Dialog, norm } from './bits.jsx'

export default function Search() {
  const open = useStore(s => s.search)
  return <Dialog open={open} onClose={() => set({ search: false })} label="Поиск" className="search">{open && <Box />}</Dialog>
}

function Box() {
  const [q, setQ] = useState(''), [at, setAt] = useState(0)
  const all = useMemo(() => {
    const a = Object.entries(ARTERIES).map(([id, x]) => ({ id, ru: x.ru, la: x.la, more: Object.values(x.poster ?? {}).join(' '), kind: x.extra ? 1 : 0 }))
    const seen = new Set(), b = []
    for (const p of ref.stage?.atlas?.parts ?? []) { const s = structure(p.id); if (p.layer === 'skin' || seen.has(s.ru)) continue; seen.add(s.ru); b.push({ id: p.id, ru: s.ru, la: s.la, more: '', kind: 2 }) }
    return [...a, ...b]
  }, [])
  const words = norm(q.trim()).split(/\s+/).filter(Boolean)
  const found = words.length ? all.filter(x => { const t = norm(`${x.ru} ${x.la} ${x.more}`); return words.every(w => t.includes(w)) }).sort((x, y) => x.kind - y.kind || norm(x.ru).indexOf(words[0]) - norm(y.ru).indexOf(words[0])).slice(0, 40) : all.filter(x => x.kind === 0).slice(0, 12)
  const pick = x => { set({ search: false, mode: 'atlas' }); goTo(x.id) }
  const key = e => {
    if (e.key === 'Escape') { e.preventDefault(); set({ search: false }) } // иначе поле только очистится
    if (e.key === 'ArrowDown') { e.preventDefault(); setAt(Math.min(at + 1, found.length - 1)) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setAt(Math.max(at - 1, 0)) }
    if (e.key === 'Enter' && found[at]) { e.preventDefault(); pick(found[at]) }
  }
  return (
    <>
      <label className="field"><Icon size={18} strokeWidth={1.5} aria-hidden="true" /><input autoFocus type="search" name="q" autoComplete="off" spellCheck={false} placeholder="Название по-русски или по-латыни…" aria-label="Найти артерию, кость, мышцу или орган" value={q} onChange={e => { setQ(e.target.value); setAt(0) }} onKeyDown={key} /></label>
      <ul className="found" role="listbox" aria-label="Результаты">
        {found.map((x, i) => (
          <li key={x.id} role="option" aria-selected={i === at}><button type="button" tabIndex={-1} onMouseMove={() => setAt(i)} onClick={() => pick(x)}><i className={x.kind < 2 ? 'dot' : 'dot part'} aria-hidden="true" /><span>{x.ru}</span><em lang="la" translate="no">{x.la}</em></button></li>
        ))}
        {!found.length && <li className="quiet pad">Ничего не нашлось. Попробуйте другое слово или латинское название</li>}
      </ul>
    </>
  )
}
