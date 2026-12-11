import { useEffect, useId, useRef, useState } from 'react'
import { Check, ChevronDown, X } from 'lucide-react'
import type { HTMLAttributes } from 'react'
import { useLang } from '@/i18n'
import { Input } from '@/ui/primitives'

type Option = { value: string; label: string }
type Shared = { label: string; hint?: string; value: string[]; onChange: (value: string[]) => void }

export function MultiChoice({ label, hint, options, value, onChange }: Shared & { options: Option[] }) {
  const { isRtl } = useLang()
  const [open, setOpen] = useState(false)
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const outside = (event: MouseEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false) }
    // Let the target finish its click before collapsing this in-flow list.
    document.addEventListener('click', outside)
    return () => document.removeEventListener('click', outside)
  }, [open])
  const toggle = (item: string) => onChange(value.includes(item) ? value.filter(current => current !== item) : [...value, item])
  const selected = value.map(item => options.find(option => option.value === item)?.label ?? item)
  return <div className="min-w-0 space-y-1.5" ref={root}>
    <div className="flex flex-wrap items-baseline gap-x-1.5"><span id={id + '-label'} className="text-xs font-semibold text-slate-700">{label}</span>{hint && <small className="text-[10px] text-slate-500">{hint}</small>}</div>
    <button type="button" aria-labelledby={id + '-label'} aria-expanded={open} aria-controls={id + '-options'}
      className="ui-input flex min-h-11 w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-start text-sm text-slate-800"
      onClick={() => setOpen(current => !current)} onKeyDown={event => { if (event.key === 'Escape') setOpen(false) }}>
      <span className="min-w-0 truncate">{selected.length ? selected.join(isRtl ? '، ' : ', ') : isRtl ? 'اختر…' : 'Select…'}</span><ChevronDown size={16} className="shrink-0" />
    </button>
    {open && <div id={id + '-options'} role="group" aria-labelledby={id + '-label'} className="max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm">
      {options.map(option => <label key={option.value} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-slate-700 hover:bg-slate-50">
        <input type="checkbox" checked={value.includes(option.value)} onChange={() => toggle(option.value)} className="h-4 w-4 shrink-0 accent-gate-600" />
        <span className="min-w-0 break-words">{option.label}</span>{value.includes(option.value) && <Check size={14} className="ms-auto shrink-0 text-gate-600" />}
      </label>)}
      {!options.length && <p className="p-3 text-xs text-slate-500">{isRtl ? 'لا توجد خيارات متاحة.' : 'No options available.'}</p>}
    </div>}
    {value.length > 0 && <div className="flex min-w-0 flex-wrap gap-1.5">
      {value.map((item, index) => <span key={item} className="inline-flex max-w-full items-center gap-1 rounded-md bg-gate-50 py-1 ps-2 pe-1 text-xs text-gate-800">
        <span className="min-w-0 break-words">{selected[index]}</span><button type="button" className="flex h-6 w-6 shrink-0 items-center justify-center rounded hover:bg-gate-100" aria-label={(isRtl ? 'إزالة ' : 'Remove ') + selected[index]} onClick={() => toggle(item)}><X size={12} /></button>
      </span>)}
    </div>}
  </div>
}

export function MultiEntry({ label, hint, value, onChange, inputMode }: Shared & { inputMode?: HTMLAttributes<HTMLInputElement>['inputMode'] }) {
  const { isRtl } = useLang()
  const [draft, setDraft] = useState('')
  const id = useId()
  const add = (raw: string) => {
    const next = [...value]
    for (const token of raw.split(/[,;\n]+/).map(item => item.trim()).filter(Boolean)) {
      if (!next.some(item => item.toLocaleLowerCase() === token.toLocaleLowerCase())) next.push(token)
    }
    if (next.length !== value.length) onChange(next)
  }
  const commit = () => { add(draft); setDraft('') }
  return <div className="min-w-0 space-y-1.5">
    <label htmlFor={id} className="flex flex-wrap items-baseline gap-x-1.5"><span className="text-xs font-semibold text-slate-700">{label}</span>{hint && <small className="text-[10px] text-slate-500">{hint}</small>}</label>
    {value.length > 0 && <div className="flex min-w-0 flex-wrap gap-1.5">
      {value.map(item => <span key={item} className="inline-flex max-w-full items-center gap-1 rounded-md bg-gate-50 py-1 ps-2 pe-1 text-xs text-gate-800">
        <span className="min-w-0 break-all">{item}</span><button type="button" className="flex h-6 w-6 shrink-0 items-center justify-center rounded hover:bg-gate-100" aria-label={(isRtl ? 'إزالة ' : 'Remove ') + item} onClick={() => onChange(value.filter(current => current !== item))}><X size={12} /></button>
      </span>)}
    </div>}
    <Input id={id} value={draft} inputMode={inputMode} aria-describedby={id + '-help'}
      onChange={event => {
        const raw = event.target.value
        if (/[,;\n]/.test(raw)) {
          const parts = raw.split(/[,;\n]+/)
          const remainder = parts.pop() ?? ''
          add(parts.join(',')); setDraft(remainder)
        } else setDraft(raw)
      }}
      onBlur={commit}
      onKeyDown={event => {
        if (['Enter', ',', ';'].includes(event.key)) { event.preventDefault(); commit() }
        if (event.key === 'Backspace' && !draft && value.length) onChange(value.slice(0, -1))
      }}
      placeholder={isRtl ? 'أضف قيمة…' : 'Add a value…'} />
    <p id={id + '-help'} className="text-[10px] text-slate-500">{isRtl ? 'أضف عدة قيم باستخدام Enter أو الفواصل.' : 'Add multiple values with Enter or commas.'}</p>
  </div>
}
