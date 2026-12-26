import { Check, ChevronLeft, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ARTERIES, artery, baseId } from '../data/arteries.js'
import { TOPICS } from '../data/questions.js'
import { SCHEMES } from '../data/schemes.js'
import * as P from '../practice.js'
import { get, nameOf, openScheme, ref, set, slotsOf } from '../store.js'
import { plural, Segmented, sentence } from './bits.jsx'

const topicOf = id => TOPICS.find(t => t.id === id)

/** Поставить на сцену нужную схему, при желании выделить артерию. */
async function stageTo(schemeId, id, side) {
  const st = ref.stage
  if (!st?.ready) return
  if (get().scheme !== schemeId) openScheme(schemeId)
  const slots = id ? slotsOf(id, side) : []
  st.select(slots)
  if (slots.length) st.focus(slots, 900, 175); else st.fly(SCHEMES.find(s => s.id === schemeId).views[0], 900)
}
const placeFor = (id, topic) => { const has = s => s.vessels.some(v => baseId(v) === baseId(id)), list = topicOf(topic).schemes.map(k => SCHEMES.find(s => s.id === k)); return (list.find(s => s.labels.some(l => baseId(l.id) === baseId(id))) ?? list.find(has) ?? SCHEMES.find(has)).id }

export default function Practice() {
  const [topics, setT] = useState(P.memory().topics), [run, setRun] = useState(null)
  const setTopics = t => { setT(t); P.setTopics(t) }
  const quit = useCallback(() => { ref.onPick = null; ref.stage?.select([]); setRun(null) }, [])
  useEffect(() => () => { ref.onPick = null; set({ busy: false }) }, [])
  useEffect(() => { set({ busy: !!run }) }, [run])
  if (run?.type === 'cards') return <Cards key={run.n} items={run.items} quit={quit} />
  if (run) return <Quiz key={run.n} {...run} quit={quit} again={items => setRun({ ...run, type: 'quiz', title: 'Ошибки', exam: false, items, n: Date.now() })} />
  return <Home topics={topics} setTopics={setTopics} start={r => setRun({ ...r, n: Date.now() })} />
}

function Home({ topics, setTopics, start }) {
  const [kind, setKind] = useState('a'), none = !topics.length, st = P.deckStats(topics, kind), miss = P.missCount(topics)
  const flip = id => setTopics(topics.includes(id) ? topics.filter(t => t !== id) : [...topics, id])
  return (
    <div className="practice">
      <fieldset>
        <legend>Темы</legend>
        {TOPICS.map(t => <label key={t.id} className="check"><input type="checkbox" name="topic" checked={topics.includes(t.id)} onChange={() => flip(t.id)} /><span>{t.name}</span></label>)}
      </fieldset>
      <ul className="modes">
        <Mode name="Тест" text="10 вопросов, ответ и пояснение сразу" off={none} go={() => start({ type: 'quiz', title: 'Тест', items: P.makeQuiz(topics) })} />
        <Mode name="Назови и покажи" text="10 заданий на модели, как у плаката" off={none} go={() => start({ type: 'quiz', title: 'На модели', items: P.makeModel(topics) })} />
        <Mode name="Пробный зачёт" text="30 заданий вперемешку, ответы в конце" off={none} go={() => start({ type: 'quiz', title: 'Пробный зачёт', exam: true, items: P.makeExam(topics) })} />
        {miss > 0 && <Mode name="Работа над ошибками" text={`${miss} ${plural(miss, 'задание', 'задания', 'заданий')}, где вы ошиблись`} go={() => start({ type: 'quiz', title: 'Ошибки', items: P.makeMistakes(topics) })} />}
      </ul>
      <section className="deck">
        <h3>Карточки</h3>
        <Segmented label="Колода" value={kind} onChange={setKind} options={[['a', 'Артерии'], ['q', 'Вопросы']]} />
        <p className="quiet">{none ? 'Выберите хотя бы одну тему' : `Всего ${st.all}, знаете ${st.known}, повторить сегодня ${st.due}, новых ${st.fresh}`}</p>
        <div className="bar" aria-hidden="true"><i style={{ transform: `scaleX(${st.all ? st.known / st.all : 0})` }} /></div>
        <button type="button" className="btn main" disabled={none} onClick={() => start({ type: 'cards', items: P.session(topics, kind) })}>Открыть карточки</button>
      </section>
      {none && <p className="quiet">Выберите тему, чтобы начать</p>}
    </div>
  )
}
const Mode = ({ name, text, go, off }) => <li><button type="button" disabled={off} onClick={go}><strong>{name}</strong><span>{text}</span></button></li>

function Quiz({ items, title, exam, quit, again }) {
  const [i, setI] = useState(0), [log, setLog] = useState([]), [picked, setPicked] = useState(null), box = useRef(null)
  const it = items[i], done = i >= items.length, seen = picked != null && !exam

  // сцена под задание
  useEffect(() => {
    if (done) { ref.onPick = null; ref.stage?.select([]); return }
    if (it.kind === 'mc') { const s = topicOf(it.topic).schemes; stageTo(s.includes(get().scheme) ? get().scheme : s[0]) }
    else stageTo(it.scheme, it.kind === 'name' ? it.raw : null, it.side)
    box.current?.scrollTo?.(0, 0)
  }, [i, done]) // eslint-disable-line

  const answer = useCallback((ok, value) => {
    P.record(it.key, ok)
    setLog(l => [...l, { it, ok, value }])
    if (exam) { setPicked(null); setI(k => k + 1); return }
    setPicked({ ok, value })
    stageTo(it.kind === 'mc' ? placeFor(it.id, it.topic) : it.scheme, it.kind === 'mc' ? it.id : it.raw, it.side)
  }, [it, exam])

  useEffect(() => {
    if (done || it.kind !== 'find' || seen) { ref.onPick = () => {}; return () => { ref.onPick = null } }
    ref.onPick = s => {
      if (s?.slot == null) return
      const p = ref.stage.parts[s.slot]
      if (p.kind !== 'vessel') return
      const id = baseId(p.id)
      answer(id === it.id || !!ARTERIES[it.id].group?.includes(id), nameOf(id))
    }
    return () => { ref.onPick = null }
  }, [i, seen, done]) // eslint-disable-line

  const next = () => { setPicked(null); setI(k => k + 1) }
  useEffect(() => {
    const f = e => {
      if (done || e.target.closest?.('input, dialog')) return
      if (seen && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); next() }
      const n = +e.key - 1
      if (!seen && it.options?.[n]) answer(it.options[n].ok, it.options[n].t)
    }
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  })

  if (done) return <Result log={log} exam={exam} quit={quit} again={again} />
  return (
    <div className="practice" ref={box}>
      <Head title={title} i={i} n={items.length} quit={quit} />
      {it.kind === 'find' ? <h2 className="ask"><small>Найдите и нажмите на модели</small>{it.q}</h2> : <h2 className="ask">{it.q}</h2>}
      {it.options && (
        <ul className="opts">
          {it.options.map((o, k) => {
            const state = !seen ? '' : o.ok ? 'right' : o.t === picked.value ? 'wrong' : 'rest'
            return <li key={o.t}><button type="button" className={state} disabled={seen} onClick={() => answer(o.ok, o.t)}><kbd aria-hidden="true">{k + 1}</kbd><span>{o.t}</span>{state === 'right' && <Check size={18} strokeWidth={2} aria-label="верно" />}{state === 'wrong' && <X size={18} strokeWidth={2} aria-label="неверно" />}</button></li>
          })}
        </ul>
      )}
      {it.kind === 'find' && !seen && <><p className="quiet">Модель можно вращать и приближать</p><button type="button" className="btn" onClick={() => answer(false, null)}>Не знаю</button></>}
      <div aria-live="polite">
        {seen && (
          <div className="verdict" data-ok={picked.ok}>
            <strong>{picked.ok ? 'Верно' : it.kind === 'find' ? (picked.value ? `Это ${low(picked.value)}` : 'Вот она') : 'Неверно'}</strong>
            <p>{it.why ?? about(it.id)}</p>
          </div>
        )}
      </div>
      {seen && <button type="button" className="btn main next" onClick={next} ref={b => b?.focus({ preventScroll: true })}>{i + 1 < items.length ? 'Дальше' : 'Посмотреть результат'}</button>}
    </div>
  )
}
const low = t => t[0].toLowerCase() + t.slice(1)
const about = id => { const a = artery(id); return sentence(`${a.la}. Начало: ${low(a.from).replace(/\.$/, '')}`) }

function Head({ title, i, n, quit }) {
  return (
    <header className="runhead">
      <button type="button" className="text back" onClick={quit}><ChevronLeft size={18} strokeWidth={1.5} aria-hidden="true" />Выйти</button>
      <span>{title}</span><span className="num-of">{i + 1} из {n}</span>
      <div className="bar" aria-hidden="true"><i style={{ transform: `scaleX(${(i + 1) / n})` }} /></div>
    </header>
  )
}

function Result({ log, exam, quit, again }) {
  const ok = log.filter(l => l.ok).length, bad = log.filter(l => !l.ok), share = Math.round((ok / log.length) * 100)
  return (
    <div className="practice">
      <h2 className="ask">Верно {ok} из {log.length}</h2>
      <p className="quiet">{exam ? (share >= 70 ? `${share}%. Порог 70% пройден` : `${share}%. До порога 70% не хватило ${Math.ceil(log.length * 0.7) - ok}`) : bad.length ? 'Ошибки сохранены, к ним можно вернуться в любой день' : 'Без ошибок'}</p>
      <div className="two">
        {bad.length > 0 && <button type="button" className="btn main" onClick={() => again(P.shuffle(bad.map(b => b.it)))}>Повторить ошибки</button>}
        <button type="button" className="btn" onClick={quit}>К темам</button>
      </div>
      {bad.length > 0 && (
        <ul className="review">
          {bad.map(({ it, value }) => (
            <li key={it.key}>
              <button type="button" onClick={() => stageTo(it.kind === 'mc' ? placeFor(it.id, it.topic) : it.scheme, it.kind === 'mc' ? it.id : it.raw, it.side)}>
                <span>{it.kind === 'find' ? `Показать: ${low(it.q)}` : it.q}</span>
                <strong>{it.answer}</strong>
                {value && <span className="quiet">Ваш ответ: {low(value)}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Cards({ items, quit }) {
  const [queue, setQueue] = useState(items), [n, setN] = useState(0), [open, setOpen] = useState(false), total = items.length
  const c = queue[0], a = c && c.a == null ? artery(c.id) : null
  useEffect(() => {
    ref.onPick = () => {}
    if (!c) { ref.stage?.select([]); return }
    const sid = c.scheme ?? (topicOf(c.topic).schemes.includes(get().scheme) ? get().scheme : topicOf(c.topic).schemes[0])
    open ? stageTo(c.scheme ?? placeFor(c.id, c.topic), c.raw ?? c.id, c.side) : stageTo(sid)
  }, [c, open])
  const rate = know => { P.rate(c.key, know); const [x, ...rest] = queue; if (know) { setQueue(rest); setN(n + 1) } else { const k = Math.min(3, rest.length); setQueue([...rest.slice(0, k), x, ...rest.slice(k)]) } setOpen(false) }
  useEffect(() => {
    const f = e => { if (!c || e.target.closest?.('input, dialog')) return; if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); open ? rate(true) : setOpen(true) } if (open && e.key === '1') rate(false); if (open && e.key === '2') rate(true) }
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  })
  if (!c) return <div className="practice"><h2 className="ask">Карточки закончились</h2><p className="quiet">Разобрано {total}. Те, что вы знаете, вернутся через день, три дня, неделю и дальше реже</p><button type="button" className="btn main" onClick={quit}>К темам</button></div>
  return (
    <div className="practice">
      <Head title="Карточки" i={Math.min(n, total - 1)} n={total} quit={quit} />
      <div className="card" key={c.key + open}>
        <h2 className="ask">{a ? a.ru : c.q}</h2>
        {!open && a && <p className="quiet">Вспомните латинское название, откуда отходит и что питает</p>}
        {open && (a
          ? <><p className="latin" lang="la" translate="no">{a.la}</p><h3>Начало</h3><p>{sentence(a.from)}</p><h3>Питает</h3><p>{sentence(a.to)}</p>{a.note && <><h3>Запомнить</h3><p>{sentence(a.note)}</p></>}</>
          : <><p><strong>{c.a}</strong></p><p>{c.why}</p></>)}
      </div>
      {open
        ? <div className="two"><button type="button" className="btn" onClick={() => rate(false)}>Повторить<kbd aria-hidden="true">1</kbd></button><button type="button" className="btn main" onClick={() => rate(true)}>Знаю<kbd aria-hidden="true">2</kbd></button></div>
        : <button type="button" className="btn main" onClick={() => setOpen(true)}>Показать ответ</button>}
    </div>
  )
}
