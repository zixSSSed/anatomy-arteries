import { Compass, HeartPulse, Image as Photo, Info as InfoIcon, Layers, Moon, Search as Find, Sun, SunMoon, Unplug } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Stage } from './engine/stage.js'
import { clear, get, nameOf, openScheme, readRoute, ref, route, schemeOf, selectId, set, setFlow, setTheme, setView, useStore } from './store.js'
import About from './ui/About.jsx'
import { IconButton, Segmented, useMedia } from './ui/bits.jsx'
import Dock, { Explode, LabelsButton, LayerToggles } from './ui/Dock.jsx'
import Info from './ui/Info.jsx'
import Poster from './ui/Poster.jsx'
import Practice from './ui/Practice.jsx'
import { Legend, posterNumber, SchemeList } from './ui/Schemes.jsx'
import Search from './ui/Search.jsx'

const MODES = [['atlas', 'Схемы'], ['practice', 'Практика']]
function setMode(mode) { if (mode === get().mode) return; clear(); set({ mode, poster: false }); if (mode === 'atlas') openScheme(get().scheme); route() }

export default function App() {
  const canvas = useRef(null), overlay = useRef(null), mobile = useMedia('(max-width: 859px)')
  const mode = useStore(s => s.mode), theme = useStore(s => s.theme), labels = useStore(s => s.labels), sel = useStore(s => s.sel), poster = useStore(s => s.poster), ready = useStore(s => s.ready), failed = useStore(s => s.failed), dock = useStore(s => s.dock)
  const dark = useMedia('(prefers-color-scheme: dark)') ? theme !== 'light' : theme === 'dark'
  const [sheet, setSheet] = useState(0)

  useEffect(() => {
    let st
    try {
      st = new Stage({
        canvas: canvas.current, overlay: overlay.current,
        onSelect: s => {
          if (ref.onPick) return ref.onPick(s)
          if (get().mode === 'practice') return
          if (!s) return clear()
          if (s.to) return openScheme(s.to)
          if (s.id) return selectId(s.id, s.side, { focus: false })
          const p = st.parts[s.slot]
          selectId(p.id, p.side, { focus: false })
        },
        onHover: (i, at) => { const h = get().hover; if (i == null || get().mode === 'practice') { if (h) set({ hover: null }) } else set({ hover: { name: nameOf(st.parts[i].id), x: at[0], y: at[1] } }) },
        onProgress: (got, all) => set(s => ({ load: { got: s.load.got + got, all: s.load.all + all } })),
        onHidden: n => set({ hidden: n }),
      })
    } catch { set({ failed: 'webgl' }); return }
    ref.stage = st
    const r = readRoute(), size = () => st.resize(innerWidth, innerHeight)
    size()
    addEventListener('resize', size)
    st.load().then(() => {
      set({ ready: true, mode: r.mode })
      const first = r.mode === 'practice' ? 'body' : r.scheme
      openScheme(first, { sel: r.sel, side: r.side })
      st.pour(first === 'body' ? 3000 : 1800)
    }).catch(e => set({ failed: String(e.message || e) }))
    const nav = () => { const x = readRoute(); if (x.mode !== get().mode) setMode(x.mode); if (x.mode === 'atlas' && x.scheme !== get().scheme) openScheme(x.scheme, { sel: x.sel, side: x.side }) }
    addEventListener('hashchange', nav)
    const key = e => {
      if (e.target.closest?.('input, dialog, textarea')) return
      if (e.key === '/' || (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); set({ search: true }) }
      if (e.key === 'Escape') { if (get().poster) set({ poster: false }); else if (get().sel) clear() }
    }
    addEventListener('keydown', key)
    if (import.meta.env.DEV) window.st = st
    return () => { removeEventListener('resize', size); removeEventListener('hashchange', nav); removeEventListener('keydown', key); st.dispose() }
  }, [])

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    const css = getComputedStyle(document.documentElement), paper = css.getPropertyValue('--paper').trim()
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', css.getPropertyValue('--bar').trim())
    ref.stage?.setTheme({ paper, ink: css.getPropertyValue('--ink').trim(), dark })
  }, [dark, ready])

  useEffect(() => { if (ready) ref.stage.setLabelMode(mode === 'practice' ? 'off' : (mobile || poster) && labels === 'names' ? 'numbers' : labels) }, [labels, mode, mobile, poster, ready])

  const card = !mobile && mode === 'atlas' && sel, wide = !mobile && poster && mode === 'atlas'
  useEffect(() => {
    ref.stage?.setInsets(mobile ? { l: 0, r: 0, t: 56, b: sheet + 60 } : { l: (innerWidth > 1240 ? 340 : 312) + (wide ? 428 : 0), r: card ? 364 : 0, t: 76, b: mode === 'practice' ? 24 : dock }, !ready)
  }, [mobile, sheet, card, wide, mode, ready, dock])
  // открыли или закрыли плакат: вписать схему в новое место
  const first = useRef(true)
  useEffect(() => { if (first.current) { first.current = false; return } if (ready && !mobile) ref.stage.fly(schemeOf(get().scheme).views[get().view], 700, true) }, [wide]) // eslint-disable-line

  return (
    <>
      <canvas ref={canvas} role="img" aria-label="Объёмная модель. Тяните, чтобы повернуть, нажмите на сосуд, чтобы прочитать о нём" />
      <div ref={overlay} className="overlay" />
      <Tip />
      {mobile ? <Phone dark={dark} onSheet={setSheet} /> : <Desk dark={dark} />}
      <Search />
      <About />
      {failed && <Failure why={failed} />}
    </>
  )
}

function ThemeButton() {
  const t = useStore(s => s.theme), next = { auto: 'light', light: 'dark', dark: 'auto' }[t]
  return <IconButton icon={{ auto: SunMoon, light: Sun, dark: Moon }[t]} label={{ auto: 'Тема как в системе', light: 'Светлая тема', dark: 'Тёмная тема' }[t]} onClick={() => setTheme(next)} />
}

function Desk() {
  const mode = useStore(s => s.mode), scheme = schemeOf(useStore(s => s.scheme)), view = useStore(s => s.view), poster = useStore(s => s.poster), sel = useStore(s => s.sel)
  return (
    <>
      <aside className="side">
        <header className="brand">
          <h1>Атлас артерий</h1>
          <IconButton icon={Find} label="Поиск" onClick={() => set({ search: true })} />
          <ThemeButton />
          <IconButton icon={InfoIcon} label="Об атласе" onClick={() => set({ about: true })} />
        </header>
        <div className="pad"><Segmented label="Раздел" value={mode} onChange={setMode} options={MODES} /></div>
        <div className="scroll">{mode === 'atlas' ? <nav aria-label="Схемы"><SchemeList /></nav> : <Practice />}</div>
      </aside>
      {mode === 'atlas' && (
        <>
          <header className={'top' + (poster ? ' moved' : '')}>
            <h2>{scheme.title}</h2>
            {scheme.poster && <PosterButton scheme={scheme} />}
            {scheme.views.length > 1 && <div className="views" role="group" aria-label="Ракурс">{scheme.views.map((v, i) => <button key={v.name} type="button" aria-pressed={i === view} onClick={() => setView(i)}>{v.name}</button>)}</div>}
          </header>
          {poster && <Poster />}
          <Dock />
          {sel && <aside className="cardbox" key={sel.id}><Info /></aside>}
        </>
      )}
      <Status />
    </>
  )
}

function PosterButton({ scheme, short }) {
  const on = useStore(s => s.poster), n = posterNumber(scheme), full = n ? `Плакат ${n}` : 'Плакат'
  return <button type="button" className="btn" aria-pressed={on} aria-label={full} onClick={() => set({ poster: !on })}><Photo size={16} strokeWidth={1.5} aria-hidden="true" />{short ? n ?? 'Фото' : full}</button>
}

function Phone({ onSheet }) {
  const mode = useStore(s => s.mode), scheme = schemeOf(useStore(s => s.scheme)), sel = useStore(s => s.sel), poster = useStore(s => s.poster), flow = useStore(s => s.flow), view = useStore(s => s.view), busy = useStore(s => s.busy) && mode === 'practice'
  const [tab, setTab] = useState('legend'), [pop, setPop] = useState(null), [snap, setSnap] = useState('peek')
  useEffect(() => { if (sel) { setSnap(s => (s === 'peek' ? 'half' : s)); setPop(null) } }, [sel])
  useEffect(() => { if (mode === 'practice') setSnap('tall') }, [mode])
  const pick = t => { t === 'practice' ? setMode('practice') : setMode('atlas'); setTab(t); if (sel) clear(); setSnap(t === 'legend' ? 'half' : 'tall'); setPop(null) }
  const at = mode === 'practice' ? 'practice' : tab === 'practice' ? 'legend' : tab
  const open = id => ({ on: pop === id, go: () => setPop(pop === id ? null : id) })
  return (
    <>
      <header className="mtop">
        <h1>{mode === 'practice' ? 'Практика' : scheme.title}</h1>
        {mode === 'atlas' && scheme.poster && <PosterButton scheme={scheme} short />}
        <span className="grow" />
        <IconButton icon={Find} label="Поиск" onClick={() => set({ search: true })} />
        <ThemeButton />
        <IconButton icon={InfoIcon} label="Об атласе" onClick={() => set({ about: true })} />
      </header>
      <Status />
      <Sheet snap={snap} setSnap={setSnap} onHeight={onSheet} above={mode === 'atlas' && (
        <div className="mtools">
          {pop && (
            <div className="pop">
              {pop === 'layers' && <><LayerToggles /><LabelsButton compact /></>}
              {pop === 'explode' && <Explode />}
              {pop === 'views' && <div className="views">{scheme.views.map((v, i) => <button key={v.name} type="button" aria-pressed={i === view} onClick={() => setView(i)}>{v.name}</button>)}</div>}
            </div>
          )}
          <div className="tools" role="toolbar" aria-label="Инструменты">
            <Tool icon={Layers} name="Слои" {...open('layers')} /><Tool icon={Unplug} name="Разобрать" {...open('explode')} /><Tool icon={HeartPulse} name="Кровоток" on={flow} go={() => setFlow(!flow)} />
            {scheme.views.length > 1 && <Tool icon={Compass} name="Вид" {...open('views')} />}
          </div>
        </div>
      )}>
        {sel && mode === 'atlas' ? <Info mobile /> : (
          <>
            {!busy && <Segmented label="Раздел" value={at} onChange={pick} options={[['legend', 'Подписи'], ['schemes', 'Схемы'], ['practice', 'Практика']]} />}
            {at === 'legend' && <Legend scheme={scheme} />}
            {at === 'schemes' && <SchemeList withLegend={false} onOpen={() => { setTab('legend'); setSnap('peek') }} />}
            {at === 'practice' && <Practice />}
          </>
        )}
      </Sheet>
      {poster && mode === 'atlas' && <div className="posterfull"><Poster mobile /></div>}
    </>
  )
}
const Tool = ({ icon: Icon, name, on, go }) => <button type="button" aria-pressed={!!on} onClick={go}><Icon size={18} strokeWidth={1.5} aria-hidden="true" />{name}</button>

/** Нижняя шторка с тремя положениями. Тянется за верхний край. */
function Sheet({ snap, setSnap, onHeight, above, children }) {
  const el = useRef(null), body = useRef(null), drag = useRef(null), [live, setLive] = useState(null), [vh, setVh] = useState(innerHeight)
  useEffect(() => { const f = () => setVh(innerHeight); addEventListener('resize', f); return () => removeEventListener('resize', f) }, [])
  const pos = { peek: 148, half: Math.round(vh * 0.44), tall: Math.round(Math.max(vh * 0.6, Math.min(vh * 0.72, 450))), full: vh - 64 }, h = live ?? pos[snap]
  useEffect(() => { const x = Math.min(pos[snap], Math.max(vh * 0.62, pos.tall)); onHeight(x); document.documentElement.style.setProperty('--sheet', x + 'px') }, [snap, vh]) // eslint-disable-line
  useEffect(() => { body.current?.scrollTo(0, 0) }, [children?.type])
  const start = e => { drag.current = { y: e.clientY, h: pos[snap], t: performance.now() }; e.currentTarget.setPointerCapture(e.pointerId) }
  const move = e => { if (drag.current) setLive(Math.max(110, Math.min(pos.full, drag.current.h + drag.current.y - e.clientY))) }
  const end = e => {
    const d = drag.current
    if (!d) return
    drag.current = null
    const dy = d.y - e.clientY, v = dy / Math.max(1, performance.now() - d.t), to = d.h + dy + v * 160, order = ['peek', 'half', 'tall', 'full']
    if (Math.abs(dy) < 5) setSnap({ peek: 'half', half: 'full', tall: 'full', full: 'peek' }[snap])
    else setSnap(order.reduce((a, b) => (Math.abs(pos[b] - to) < Math.abs(pos[a] - to) ? b : a)))
    setLive(null)
  }
  return (
    <div ref={el} className={'sheet' + (live != null ? ' live' : '')} style={{ height: pos.full, transform: `translateY(${pos.full - h}px)` }}>
      {above}
      <button type="button" className="grab" aria-label={snap === 'full' ? 'Свернуть панель' : 'Развернуть панель'} onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSnap({ peek: 'half', half: 'full', tall: 'full', full: 'peek' }[snap]) } }}><i /></button>
      <div className="sheetbody" ref={body} style={{ height: h - 24 }}>{children}</div>
    </div>
  )
}

function Tip() {
  const h = useStore(s => s.hover)
  return h ? <div className="tip" style={{ transform: `translate(${h.x + 14}px, ${h.y + 16}px)` }}>{h.name}</div> : null
}

const MB = n => (n / 1048576).toFixed(1).replace('.', ',')
function Status() {
  const load = useStore(s => s.load), ready = useStore(s => s.ready), hint = useStore(s => s.hint), mode = useStore(s => s.mode), failed = useStore(s => s.failed), poster = useStore(s => s.poster)
  const busy = !ready || (load.all > 0 && load.got < load.all * 0.98)
  useEffect(() => { if (!ready || !hint) return; const k = setTimeout(() => set({ hint: false }), 9000); return () => clearTimeout(k) }, [ready, hint])
  const t = !ready ? 'Загружаю сосуды…' : busy ? `Загружаю модель, ${MB(load.got)} из ${MB(load.all)} МБ` : hint && mode === 'atlas' && !poster ? 'Поверните модель и нажмите на любой сосуд' : ''
  return t && !failed ? <p className="status" role="status">{t}</p> : null
}

function Failure({ why }) {
  return (
    <div className="failure" role="alert">
      <h2>{why === 'webgl' ? 'Браузер не показывает 3D' : 'Модель не загрузилась'}</h2>
      <p>{why === 'webgl' ? 'Включите аппаратное ускорение в настройках браузера или откройте атлас в другом браузере.' : 'Проверьте интернет и обновите страницу.'}</p>
      <button type="button" className="btn main" onClick={() => location.reload()}>Обновить страницу</button>
    </div>
  )
}
