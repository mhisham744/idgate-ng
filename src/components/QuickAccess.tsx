import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowDown, ArrowUp, Check, LockKeyhole, Pin, Plus, RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react'
import { useStore } from '@/store'
import { useLang } from '@/i18n'
import { SUGGESTED_QUICK_ACCESS_IDS, QUICK_ACCESS_ITEMS } from '@/data/quickAccess'
import { quickAccessAvailable } from '@/lib/quickAccess'
import { Button, Input, Sheet, cx } from '@/ui/primitives'
import './quick-access.css'

const BY_ID = new Map(QUICK_ACCESS_ITEMS.map(item => [item.id, item]))
const sameIds = (left: string[], right: string[]) => left.length === right.length && left.every((id, index) => id === right[index])
const GROUPS = [
  { id: 'communication', en: 'Communication', ar: 'التواصل' },
  { id: 'tools', en: 'Tools & opportunities', ar: 'الأدوات والفرص' },
  { id: 'identity', en: 'Identity & credentials', ar: 'الهوية والبطاقات' },
  { id: 'organization', en: 'Workspace & organizations', ar: 'مساحة العمل والجهات' },
]

function useAvailability() {
  // A primitive snapshot avoids rerendering navigation for unrelated messages.
  const ids = useStore(state => QUICK_ACCESS_ITEMS.filter(item => quickAccessAvailable(item, state)).map(item => item.id).join('|'))
  return new Set(ids.split('|'))
}

export function QuickAccessNav({ onCustomize, onNavigate }: { onCustomize: () => void; onNavigate: () => void }) {
  const { isRtl } = useLang()
  const L = (en: string, ar: string) => isRtl ? ar : en
  const ids = useStore(state => state.selectedQuickAccess())
  const available = useAvailability()
  const location = useLocation()
  const selected = ids.flatMap(id => { const item = BY_ID.get(id); return item ? [item] : [] })
  return <section className="qa-nav" aria-label={L('Quick access section', 'قسم الوصول السريع')}>
    <div className="qa-nav-heading">
      <h2><Pin size={12} />{L('Quick access', 'الوصول السريع')}</h2>
      <button type="button" className="qa-customize" onClick={onCustomize} aria-label={L('Customize quick access', 'تخصيص الوصول السريع')} title={L('Customize quick access', 'تخصيص الوصول السريع')}><SlidersHorizontal size={15} /></button>
    </div>
    {selected.length ? <nav aria-label={L('Quick access', 'الوصول السريع')}>
      {selected.map(item => {
        const label = L(item.en, item.ar)
        const content = <><item.icon size={17} strokeWidth={1.7} /><span>{label}</span></>
        return available.has(item.id) ? <Link key={item.id} to={item.to} onClick={onNavigate} aria-current={location.pathname === item.to ? 'page' : undefined} className={cx('qa-nav-link', location.pathname === item.to && 'active')}>{content}</Link> :
          <button key={item.id} type="button" disabled className="qa-nav-link qa-unavailable" title={L('Not available in this workspace', 'غير متاح في مساحة العمل الحالية')} aria-label={label + ' — ' + L('Not available in this workspace', 'غير متاح في مساحة العمل الحالية')}>{content}<LockKeyhole size={12} /></button>
      })}
    </nav> : <button type="button" className="qa-empty-add" onClick={onCustomize}><Plus size={17} /><span><strong>{L('Add your shortcuts', 'أضف اختصاراتك')}</strong><small>{L('Keep your go-to pages here.', 'صفحاتك المفضلة في مكان واحد.')}</small></span></button>}
  </section>
}

/** Mounted only while open: Cancel never mutates the saved selection. */
export function QuickAccessManager({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { isRtl } = useLang()
  const L = (en: string, ar: string) => isRtl ? ar : en
  const normalId = useStore(state => state.normalId)
  const [ownerId] = useState(normalId)
  const initial = useStore(state => state.selectedQuickAccess())
  const available = useAvailability()
  const [baseline, setBaseline] = useState<string[]>(() => [...initial])
  const [draft, setDraft] = useState<string[]>(() => [...initial])
  const [query, setQuery] = useState('')
  const [announcement, setAnnouncement] = useState('')
  const [error, setError] = useState('')
  const changed = !sameIds(draft, initial)
  const stale = !sameIds(initial, baseline)
  const conflict = stale && !sameIds(draft, baseline) && changed
  useEffect(() => {
    if (stale && (sameIds(draft, baseline) || !changed)) {
      setBaseline([...initial]); setDraft([...initial]); setError('')
    }
  }, [initial, baseline, draft, stale, changed])
  const resolveChange = (keepDraft: boolean) => {
    const latest = useStore.getState().selectedQuickAccess()
    setBaseline([...latest])
    if (!keepDraft) setDraft([...latest])
    setError('')
  }
  const selected = draft.flatMap(id => { const item = BY_ID.get(id); return item ? [item] : [] })
  const search = query.trim().toLocaleLowerCase()
  const matches = QUICK_ACCESS_ITEMS.filter(item => [item.en, item.ar, item.descriptionEn, item.descriptionAr].join(' ').toLocaleLowerCase().includes(search))
  const remove = (id: string) => {
    setDraft(items => items.filter(item => item !== id))
    const item = BY_ID.get(id)
    if (item) setAnnouncement(L(item.en + ' removed', 'تمت إزالة ' + item.ar))
  }
  const move = (id: string, direction: number) => {
    const index = draft.indexOf(id), target = index + direction
    if (target < 0 || target >= draft.length) return
    setDraft(items => { const next = [...items]; [next[index], next[target]] = [next[target], next[index]]; return next })
    const item = BY_ID.get(id)
    if (item) setAnnouncement(L(`${item.en} moved to position ${target + 1}`, `تم نقل ${item.ar} إلى الموضع ${target + 1}`))
  }
  const save = () => {
    const state = useStore.getState()
    if (state.normalId !== ownerId) { onClose(); return }
    // Recheck at click time as a remote update may arrive before this render.
    if (!sameIds(state.selectedQuickAccess(), baseline) && !sameIds(state.selectedQuickAccess(), draft)) return
    try { state.setQuickAccess(draft); onSaved() }
    catch { setError(L('Your browser could not save these shortcuts. Free some device storage and try again.', 'تعذر حفظ الاختصارات. وفر مساحة تخزين على الجهاز ثم حاول مجددًا.')) }
  }
  return <Sheet open onClose={onClose} title={L('Customize quick access', 'تخصيص الوصول السريع')} className="qa-manager" footer={
    <div>
      {conflict && <div className="qa-conflict" role="alert"><p>{L('Your shortcuts changed on another device while you were editing. Load the latest shortcuts or keep your selection before saving.', 'تغيرت اختصاراتك على جهاز آخر أثناء التعديل. حمّل أحدث الاختصارات أو احتفظ باختياراتك قبل الحفظ.')}</p><div><Button variant="secondary" onClick={() => resolveChange(false)}>{L('Load latest shortcuts', 'تحميل أحدث الاختصارات')}</Button><Button variant="secondary" onClick={() => resolveChange(true)}>{L('Keep my selection', 'الاحتفاظ باختياراتي')}</Button></div></div>}
      {error && <p role="alert" className="qa-save-error">{error}</p>}<div className="qa-footer"><span>{changed ? L('Unsaved changes', 'تغييرات غير محفوظة') : L('Saved to your account', 'محفوظة لحسابك')}</span><div><Button variant="secondary" onClick={onClose}>{L('Cancel', 'إلغاء')}</Button><Button disabled={!changed || stale} onClick={save}><Check size={16} />{L('Save shortcuts', 'حفظ الاختصارات')}</Button></div></div>
    </div>
  }>
    <div className="qa-intro"><span className="qa-intro-icon"><Pin size={22} /></span><div><h3>{L('Your everyday shortcuts', 'اختصاراتك اليومية')}</h3><p>{L('Choose the pages you use most. Your selection stays with your account when you switch workspaces.', 'اختر الصفحات التي تستخدمها أكثر. تظل اختياراتك مرتبطة بحسابك عند تبديل مساحة العمل.')}</p></div></div>
    <section className="qa-selected-section" aria-label={L('Your shortcuts', 'اختصاراتك')}>
      <div className="qa-section-heading"><h3>{L('Your shortcuts', 'اختصاراتك')}<span>{selected.length}</span></h3><button type="button" disabled={!draft.length} className="qa-text-button" onClick={() => { setDraft([]); setAnnouncement(L('All shortcuts removed', 'تمت إزالة جميع الاختصارات')) }}>{L('Clear all', 'إزالة الكل')}</button></div>
      {selected.length ? <ol className="qa-selected-list thin-scroll">{selected.map((item, index) => {
        const label = L(item.en, item.ar)
        return <li key={item.id} data-shortcut-id={item.id}>
          <span className="qa-order" aria-hidden>{index + 1}</span><span className="qa-selected-icon"><item.icon size={17} /></span><span className="qa-selected-label"><strong>{label}</strong>{!available.has(item.id) && <small><LockKeyhole size={11} />{L('Not available in this workspace', 'غير متاح في مساحة العمل الحالية')}</small>}</span>
          <div className="qa-order-actions"><button type="button" disabled={index === 0} aria-label={L(`Move ${item.en} up`, `نقل ${item.ar} لأعلى`)} onClick={() => move(item.id, -1)}><ArrowUp size={15} /></button><button type="button" disabled={index === selected.length - 1} aria-label={L(`Move ${item.en} down`, `نقل ${item.ar} لأسفل`)} onClick={() => move(item.id, 1)}><ArrowDown size={15} /></button><button type="button" aria-label={L(`Remove ${item.en}`, `إزالة ${item.ar}`)} onClick={() => remove(item.id)}><X size={15} /></button></div>
        </li>
      })}</ol> : <div className="qa-empty-selection"><Pin size={20} /><p>{L('A clean slate. Choose your first shortcut below.', 'بداية جديدة. اختر أول اختصار من القائمة أدناه.')}</p></div>}
      <button type="button" className="qa-text-button qa-reset" onClick={() => { setDraft([...SUGGESTED_QUICK_ACCESS_IDS]); setAnnouncement(L('Suggested shortcuts restored', 'تمت استعادة الاختصارات المقترحة')) }}><RotateCcw size={13} />{L('Reset suggestions', 'استعادة المقترحات')}</button>
    </section>
    <section className="qa-catalog" aria-label={L('Shortcut catalog', 'قائمة الاختصارات')}>
      <div className="qa-section-heading"><h3>{L('Explore shortcuts', 'استكشف الاختصارات')}</h3></div>
      <div className="qa-search"><Search size={16} /><Input value={query} onChange={event => setQuery(event.target.value)} aria-label={L('Search shortcuts', 'البحث عن الاختصارات')} placeholder={L('Find a page or feature…', 'ابحث عن صفحة أو ميزة…')} />{query && <button type="button" aria-label={L('Clear search', 'مسح البحث')} onClick={() => setQuery('')}><X size={15} /></button>}</div>
      {GROUPS.map(group => {
        const items = matches.filter(item => item.group === group.id)
        if (!items.length) return null
        return <div className="qa-catalog-group" key={group.id}><h4>{L(group.en, group.ar)}</h4><div className="qa-catalog-grid">{items.map(item => {
          const added = draft.includes(item.id), allowed = available.has(item.id)
          return <button type="button" key={item.id} className={cx('qa-catalog-item', added && 'is-added')} aria-label={L(item.en, item.ar)} aria-pressed={added} disabled={!allowed && !added} onClick={() => { if (added) remove(item.id); else { setDraft(items => [...items, item.id]); setAnnouncement(L(item.en + ' added', 'تمت إضافة ' + item.ar)) } }}>
            <span className="qa-catalog-icon"><item.icon size={19} /></span><span className="qa-catalog-text"><strong>{L(item.en, item.ar)}</strong><small>{allowed ? L(item.descriptionEn, item.descriptionAr) : L('Not available in this workspace', 'غير متاح في مساحة العمل الحالية')}</small></span><span className="qa-catalog-toggle" aria-hidden>{added ? <Check size={15} /> : allowed ? <Plus size={16} /> : <LockKeyhole size={14} />}</span>
          </button>
        })}</div></div>
      })}
      {!matches.length && <p className="qa-search-empty">{L('No shortcuts match. Try another name.', 'لا توجد اختصارات مطابقة. جرّب اسمًا آخر.')}</p>}
    </section>
    <p role="status" aria-live="polite" className="sr-only">{announcement}</p>
  </Sheet>
}
