import { useEffect, useMemo, useState } from 'react'
import { Search, ChevronDown } from 'lucide-react'
import { useStore } from '@/store'
import { useLang, bl } from '@/i18n'
import { AUTHORIZATION_SECTIONS, authorizationKeys, profilePermission } from '@/data/authorization'
import type { AuthorizationItem } from '@/data/authorization'
import type { PermissionSet, Profile, TransactionKey } from '@/types'
import { Button, Field, Input, Sheet, Toggle, cx } from '@/ui/primitives'

const FULL: PermissionSet = { create: true, change: true, display: true, delete: true }
const EMPTY: PermissionSet = { create: false, change: false, display: false, delete: false }
const granted = (permission: PermissionSet) => Object.values(permission).some(Boolean)

/** The creation wizard and organization editor share the same ordered action tree. */
export function ProfileEditor({ open, onClose, entityId, profile, readOnly = false }: {
 open: boolean; onClose: () => void; entityId: string; profile?: Profile | null; readOnly?: boolean
}) {
 const { lang, t, isRtl } = useLang()
 const L = (en: string, ar: string) => isRtl ? ar : en
 const addProfile = useStore(s => s.addProfile)
 const updateProfile = useStore(s => s.updateProfile)
 const [name, setName] = useState('')
 const [permissions, setPermissions] = useState<Profile['permissions']>({})
 const [query, setQuery] = useState('')
 const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
 useEffect(() => {
  if (!open) return
  setName(profile?.name ?? '')
  setPermissions(structuredClone(profile?.permissions ?? {}))
  setQuery(''); setCollapsed(new Set())
 }, [open, profile])
 const on = (key: TransactionKey) => granted(profilePermission({ permissions }, key))
 const setKeys = (keys: TransactionKey[], enabled: boolean) => setPermissions(previous => {
  const next = { ...previous }
  for (const key of keys) {
   const prior = profilePermission({ permissions: previous }, key)
   // Keep existing CRUD levels; only a newly enabled action receives full access.
   next[key] = enabled ? granted(prior) ? { ...prior } : { ...FULL } : { ...EMPTY }
  }
  return next
 })
 const filtered = useMemo(() => {
  const q = query.trim().toLocaleLowerCase()
  const filter = (items: AuthorizationItem[], parentMatches = false): AuthorizationItem[] => items.flatMap(item => {
   const match = parentMatches || !q || bl(item.label, lang).toLocaleLowerCase().includes(q)
   const children = filter(item.children ?? [], match)
   return match || children.length ? [{ ...item, key: match ? item.key : undefined, children: item.children ? children : undefined }] : []
  })
  return AUTHORIZATION_SECTIONS.map(section => ({ ...section, items: filter(section.items, !!q && bl(section.label, lang).toLocaleLowerCase().includes(q)) })).filter(section => section.items.length)
 }, [lang, query])
 const allKeys = AUTHORIZATION_SECTIONS.flatMap(section => authorizationKeys(section.items))
 const renderItems = (items: AuthorizationItem[], path: string): React.ReactNode => items.map(item => {
  const label = bl(item.label, lang)
  const children = item.children ?? []
  const keys = authorizationKeys([item])
  const count = keys.filter(on).length
  return <div key={item.id} className={children.length ? 'min-w-0 border-t border-slate-100 first:border-t-0' : cx('flex min-h-12 min-w-0 items-center justify-between gap-3 border-t border-slate-100 px-3 py-2.5 first:border-t-0', item.key && on(item.key) && 'bg-gate-50/50')} data-permission={item.key}>
   {children.length ? <>
    <div className="flex min-h-12 min-w-0 flex-wrap items-center gap-x-3 gap-y-1 bg-slate-50/70 px-3 py-2.5">
     <span className="min-w-0 flex-1 break-words text-sm font-semibold text-slate-700">{label}</span>
     {item.key && (readOnly ? <span className="text-xs text-slate-500">{on(item.key) ? L('Enabled', 'مفعّل') : L('Off', 'غير مفعّل')}</span> : <span className="shrink-0"><Toggle label={path + ' / ' + label} checked={on(item.key)} onChange={enabled => setKeys([item.key!], enabled)} /></span>)}
     {!readOnly && <div className={cx('text-end', item.key && 'w-full')}><button type="button" className="shrink-0 rounded-md px-1 py-2 text-xs font-semibold text-gate-700" aria-label={L('Select all ', 'تحديد كل ') + path + ' / ' + label} onClick={() => setKeys(keys, count !== keys.length)}>{count === keys.length ? L('Clear', 'مسح') : L('Select all', 'تحديد الكل')}</button></div>}
    </div>
    <div className="ms-3 min-w-0 border-s border-slate-200">{renderItems(children, path + ' / ' + label)}</div>
   </> : <>
    <span className="min-w-0 flex-1 break-words text-sm text-slate-700">{label}</span>
    {item.key && (readOnly ? <span className="text-xs text-slate-500">{on(item.key) ? L('Enabled', 'مفعّل') : L('Off', 'غير مفعّل')}</span> : <span className="shrink-0"><Toggle label={path + ' / ' + label} checked={on(item.key)} onChange={enabled => setKeys([item.key!], enabled)} /></span>)}
   </>}
  </div>
 })
 const save = () => {
  if (!name.trim() || readOnly) return
  if (profile) updateProfile(profile.id, { name: name.trim(), permissions })
  else addProfile({ entityId, name: name.trim(), permissions })
  onClose()
 }
 return <Sheet open={open} onClose={onClose} title={readOnly ? L('Authorization Profile', 'ملف الصلاحيات') : profile ? L('Edit profile', 'تعديل البروفايل') : L('New profile', 'بروفايل جديد')} footer={!readOnly && <Button full onClick={save} disabled={!name.trim()}>{profile ? L('Save changes', 'حفظ التغييرات') : t('create')}</Button>}>
  <div className="min-w-0 space-y-4">
   <Field label={L('Profile name', 'اسم البروفايل')} required><Input value={name} readOnly={readOnly} onChange={event => setName(event.target.value)} placeholder={L('e.g. Manager', 'مثال: مدير')} /></Field>
   <div className="relative"><Search size={16} className="pointer-events-none absolute inset-y-0 start-3 my-auto text-slate-400" /><Input aria-label={L('Search authorizations', 'البحث في الصلاحيات')} value={query} onChange={event => setQuery(event.target.value)} placeholder={L('Search authorizations…', 'ابحث في الصلاحيات…')} className="ps-9" /></div>
   <p className="text-xs text-slate-500">{allKeys.filter(on).length} {L('enabled', 'مفعّلة')}</p>
   {filtered.map(section => {
    const label = bl(section.label, lang)
    const keys = authorizationKeys(section.items)
    const count = keys.filter(on).length
    const closed = !query.trim() && collapsed.has(section.id)
    return <section key={section.id} className="min-w-0 overflow-hidden rounded-xl border border-slate-200" aria-label={label}>
     <div className="flex flex-wrap items-center gap-x-2 bg-slate-50 px-3 py-2">
      <button type="button" aria-expanded={!closed} onClick={() => setCollapsed(previous => {const next = new Set(previous); next.has(section.id) ? next.delete(section.id) : next.add(section.id); return next})} className="flex min-h-10 min-w-0 flex-1 items-center gap-2 text-start text-sm font-bold text-slate-800"><ChevronDown size={15} className={cx('shrink-0', closed && '-rotate-90')} /><span>{label}</span><span className="ms-auto rounded-md bg-white px-1.5 py-1 text-xs font-medium text-slate-500">{count}/{keys.length}</span></button>
      {!readOnly && <button type="button" aria-label={L('Select all ', 'تحديد كل ') + label} className="min-h-10 shrink-0 px-1 text-xs font-semibold text-gate-700" onClick={() => setKeys(keys, count !== keys.length)}>{count === keys.length ? L('Clear', 'مسح') : L('Select all', 'تحديد الكل')}</button>}
     </div>
     {!closed && renderItems(section.items, label)}
    </section>
   })}
   {!filtered.length && <p className="py-4 text-sm text-slate-500">{L('No matching authorizations.', 'لا توجد صلاحيات مطابقة.')}</p>}
  </div>
 </Sheet>
}
