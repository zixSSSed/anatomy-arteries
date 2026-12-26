import { useEffect, useRef, useState } from 'react'

export function useMedia(q) {
  const [on, setOn] = useState(() => matchMedia(q).matches)
  useEffect(() => {
    const m = matchMedia(q), f = () => setOn(m.matches)
    f()
    m.addEventListener('change', f)
    return () => m.removeEventListener('change', f)
  }, [q])
  return on
}

export function IconButton({ icon: Icon, label, on, ...p }) {
  return (
    <button type="button" className="icon" aria-label={label} title={label} aria-pressed={on} {...p}>
      <Icon size={18} strokeWidth={1.5} aria-hidden="true" />
    </button>
  )
}

export function Segmented({ value, onChange, options, label }) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map(([v, name]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)}>{name}</button>
      ))}
    </div>
  )
}

/** Окно поверх сцены на встроенном <dialog>: Esc и возврат фокуса работают сами. */
export function Dialog({ open, onClose, label, className, children }) {
  const el = useRef(null)
  useEffect(() => {
    const d = el.current
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog ref={el} className={className} aria-label={label} onClose={onClose} onClick={e => e.target === el.current && onClose()}>
      {open && children}
    </dialog>
  )
}

/** Точка в конце только у текста из нескольких предложений. */
export const sentence = t => (/[.!?]\s/.test(t) && !/[.!?]$/.test(t) ? t + '.' : t)
export const norm = s => s.toLowerCase().replace(/ё/g, 'е')
export function plural(n, one, few, many) {
  const a = n % 10, b = n % 100
  return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many
}
