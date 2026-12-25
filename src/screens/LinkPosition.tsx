import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, Link2, Search, Check, X } from 'lucide-react'
import { useStore } from '@/store'
import { useLang, bl } from '@/i18n'
import { Button, Card, Field, Select, Input, EmptyState, Badge, cx } from '@/ui/primitives'
import type { Validity } from '@/types'
import { CONCEPT_18_ENABLED } from '@/lib/concept18'
import { CONCEPT_19_ENABLED } from '@/lib/concept19'
import { canManageEntity } from '@/lib/authorization'
import { LINK_STRUCTURE_KINDS, emptyVirtualCodes, normalizeLinkAccountData, defaultCodeTitle } from '@/lib/linkAccountData'
import type { LinkStructure } from '@/lib/linkAccountData'
import { STRUCTURE_LABELS } from '@/data/reference'

/** A small Open | Limited(from/to) validity control. */
function ValidityPicker({ value, onChange, L }: { value: Validity; onChange: (v: Validity) => void; L: (en: string, ar: string) => string }) {
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => onChange({ open: true })}
          className={cx('inline-flex min-h-[40px] items-center rounded-full px-3 py-2 text-xs font-medium', value.open ? 'bg-gate-600 text-light' : 'bg-slate-100 text-slate-600')}
        >
          {L('Open', 'مفتوح')}
        </button>
        <button
          type="button"
          onClick={() => onChange({ open: false, from: value.from, to: value.to })}
          className={cx('inline-flex min-h-[40px] items-center rounded-full px-3 py-2 text-xs font-medium', !value.open ? 'bg-gate-600 text-light' : 'bg-slate-100 text-slate-600')}
        >
          {L('Limited', 'محدود')}
        </button>
      </div>
      {!value.open && (
        <div className="grid grid-cols-2 gap-2">
          <Field label={L('From', 'من')}>
            <Input type="date" value={value.from ?? ''} onChange={(e) => onChange({ ...value, open: false, from: e.target.value })} />
          </Field>
          <Field label={L('To', 'إلى')}>
            <Input type="date" value={value.to ?? ''} onChange={(e) => onChange({ ...value, open: false, to: e.target.value })} />
          </Field>
        </div>
      )}
    </div>
  )
}

/**
 * Link Request — link one or more natural persons to a virtual entity, with a
 * validity window and an optional delegation grant. Persons are searched by name,
 * internal code, or mobile. Sending creates a 'waiting' link on the entity.
 */
export function LinkPosition() {
  const nav = useNavigate()
  const { t, lang, isRtl } = useLang()
  const L = (en: string, ar: string) => (isRtl ? ar : en)

  const normalId = useStore((s) => s.normalId)
  const active = useStore((s) => s.active)
  const can = useStore((s) => s.can)
  const entities = useStore((s) => s.entities)
  const virtuals = useStore((s) => s.virtuals)
  const normals = useStore((s) => s.normals)
  const delegations = useStore((s) => s.delegations)
  const requestLink = useStore((s) => s.requestLink)
  const structures = useStore((s) => s.structures)
  const actingRole = active?.kind === 'virtual' ? virtuals.find(role => role.id === active.virtualId) : undefined
  const mayManage = useStore(s => canManageEntity(s, actingRole?.entityId, 'admin.createLinkRequest'))

  // Only an authorized virtual account may send link requests (not a personal account).
  const authorized = active?.kind === 'virtual' && can('admin.createLinkRequest') && (!CONCEPT_19_ENABLED || mayManage)

  const myEntities = useMemo(
    () => entities.filter((e) => CONCEPT_19_ENABLED ? e.id === actingRole?.entityId : e.adminNormalId === normalId || e.managingDirectorNormalId === normalId),
    [entities, normalId, actingRole?.entityId],
  )

  const [entId, setEntId] = useState('')
  const [vId, setVId] = useState('')
  const [nId, setNId] = useState('')
  const [query, setQuery] = useState('')
  const [linkValidity, setLinkValidity] = useState<Validity>({ open: true })
  // Multi-select grant delegation: delegationId → its own validity window.
  const [sel, setSel] = useState<Record<string, Validity>>({})
  const [msg, setMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null)
  const [nodes, setNodes] = useState<LinkStructure>({})
  const [vCodes, setVCodes] = useState(emptyVirtualCodes)
  useEffect(() => {
    if (!CONCEPT_19_ENABLED) return
    setEntId(''); setVId(''); setNId(''); setQuery(''); setSel({}); setMsg(null); setLinkValidity({ open: true })
  }, [normalId, active?.kind, active?.kind === 'virtual' ? active.virtualId : ''])
  useEffect(() => { if (CONCEPT_19_ENABLED) { setNodes({}); setVCodes(emptyVirtualCodes()) } }, [entId, vId, nId])

  const entVirtuals = entId ? virtuals.filter((v) => v.entityId === entId) : []
  const entDelegations = entId ? delegations.filter((d) => d.entityId === entId) : []

  const toggleDel = (id: string) =>
    setSel((s) => {
      if (id in s) {
        const next = { ...s }
        delete next[id]
        return next
      }
      return { ...s, [id]: { open: true } }
    })
  const setDelValidity = (id: string, v: Validity) => setSel((s) => ({ ...s, [id]: v }))

  const q = query.trim().toLowerCase()
  const people = useMemo(
    () =>
      CONCEPT_18_ENABLED && !q ? [] : normals.filter(
        (n) =>
          !q ||
          n.fullName.toLowerCase().includes(q) ||
          (CONCEPT_18_ENABLED && (n.searchName ?? '').toLowerCase().includes(q)) ||
          (n.internalCode ?? '').toLowerCase().includes(q) ||
          n.contacts.mobile.replace(/\s+/g, '').includes(q.replace(/\s+/g, '')),
      ),
    [normals, q],
  )
  const selectedPerson = normals.find(n => n.id === nId)
  const accountDataValid = !CONCEPT_19_ENABLED || !!normalizeLinkAccountData(entId, structures, { structure: nodes, vCodes })

  const send = () => {
    if (!authorized || !entId || !vId || !nId) return
    const delegations = Object.keys(sel)
      .map((id) => {
        const d = entDelegations.find((x) => x.id === id)
        return d ? { subject: d.subject, limit: d.limit, limitAmount: d.limitAmount, validity: sel[id], ...(CONCEPT_19_ENABLED ? { delegationId: d.id, authorizationsRequired: d.authorizationsRequired } : {}) } : null
      })
      .filter((x): x is NonNullable<typeof x> => !!x)
    let ok = false
    try { ok = requestLink(entId, vId, nId, {
      validity: linkValidity,
      delegations: delegations.length ? delegations : undefined,
      ...(CONCEPT_19_ENABLED ? { structure: nodes, vCodes } : {}),
    }) } catch {
      setMsg({ tone: 'err', text: L('We couldn’t save the link request. Your entries are kept so you can try again.', 'تعذّر حفظ طلب الربط. تم الاحتفاظ بمدخلاتك لتتمكن من المحاولة مجددًا.') })
      return
    }
    if (ok) {
      setMsg({ tone: 'ok', text: L('Link request sent — waiting for the person to accept (from their Directory).', 'تم إرسال طلب الربط — بانتظار قبول الشخص (من الدليل).') })
      setNId('')
    } else {
      setMsg({ tone: 'err', text: L('The request could not be sent. Check the selected organization, person and account fields; this person may already be linked or have a pending request.', 'تعذّر إرسال الطلب. تحقق من المؤسسة والشخص وحقول الحساب؛ فقد يكون الشخص مرتبطًا بالفعل أو لديه طلب معلّق.') })
    }
  }

  return (
    <div className="p-4 space-y-4 pb-8">
      <button onClick={() => nav('/settings')} className="flex items-center gap-1 text-sm font-medium text-slate-500">
        <ChevronLeft size={18} className={isRtl ? 'rotate-180' : ''} />
        {t('settings')}
      </button>

      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <Link2 size={18} className="text-gate-600" />
          <h1 className="text-xl font-bold text-slate-800">{L('Link Request', 'طلب ربط')}</h1>
        </div>
        <p className="text-sm text-slate-500">
          {L(
            'Link one or more natural persons to a virtual entity. The person must accept from their Directory.',
            'اربط شخصًا أو أكثر بكيان افتراضي. يجب أن يقبل الشخص من الدليل.',
          )}
        </p>
      </div>

      {!authorized ? (
        <EmptyState
          icon={<Link2 size={28} />}
          title={L('Switch to an authorized virtual account to send link requests.', 'بدّل إلى حساب افتراضي مُصرَّح له لإرسال طلبات الربط.')}
        />
      ) : myEntities.length === 0 ? (
        <EmptyState icon={<Link2 size={28} />} title={L('You do not administer any organization.', 'لا تدير أي مؤسسة.')} />
      ) : (
        <Card className="p-4 space-y-3">
          <Field label={L('Organization', 'المؤسسة')} required>
            <Select value={entId} onChange={(e) => { setEntId(e.target.value); setVId(''); setSel({}); setMsg(null) }}>
              <option value="">—</option>
              {myEntities.map((e) => (
                <option key={e.id} value={e.id}>{e.commercialName}</option>
              ))}
            </Select>
          </Field>
          <Field label={L('Virtual entity', 'الكيان الافتراضي')} required>
            <Select value={vId} onChange={(e) => { setVId(e.target.value); setMsg(null) }} disabled={!entId}>
              <option value="">—</option>
              {entVirtuals.map((v) => (
                <option key={v.id} value={v.id}>{v.positionName}</option>
              ))}
            </Select>
          </Field>

          <Field label={L('Find person (name / internal code / mobile)', 'ابحث عن شخص (اسم / كود داخلي / جوال)')}>
            <div className="relative">
              <Search size={16} className="pointer-events-none absolute inset-y-0 start-3 my-auto text-slate-400" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={L('Search…', 'بحث…')} className="ps-9" />
            </div>
          </Field>
          {CONCEPT_18_ENABLED && selectedPerson && !people.some(person => person.id === nId) && (
            <div className="flex min-w-0 items-center gap-2 rounded-xl border border-gate-200 bg-gate-50 p-2.5">
              <span className="min-w-0 flex-1 break-words text-sm text-slate-800">{L('Selected:', 'تم اختيار:')} {selectedPerson.fullName}</span>
              <button type="button" onClick={() => setNId('')} aria-label={L('Remove selected person', 'إزالة الشخص المحدد')} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500"><X size={16} /></button>
            </div>
          )}
          <div className="max-h-52 space-y-1.5 overflow-y-auto thin-scroll pe-0.5" data-testid="link-person-results">
            {CONCEPT_18_ENABLED && people.length === 0 && <p className="py-2 text-sm text-slate-500">{q ? L('No matching people.', 'لا يوجد أشخاص مطابقون.') : L('Type a name, internal code or mobile number to find a person.', 'اكتب اسمًا أو كودًا داخليًا أو رقم جوال للبحث عن شخص.')}</p>}
            {people.map((n) => {
              const sel = nId === n.id
              return (
                <button
                  key={n.id}
                  type="button"
                  aria-pressed={sel}
                  onClick={() => { setNId(n.id); setMsg(null) }}
                  className={cx(
                    'flex w-full items-center gap-2.5 rounded-2xl border p-2.5 text-start transition',
                    sel ? 'border-gate-400 bg-gate-50' : 'border-slate-100 bg-white hover:bg-slate-50',
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-slate-800">{n.fullName}</div>
                    <div className="truncate font-address text-[10px] text-slate-400" dir="ltr">
                      {n.internalCode ?? '—'} · {n.contacts.mobile}
                    </div>
                  </div>
                  {sel && <Check size={16} className="shrink-0 text-gate-600" />}
                </button>
              )
            })}
          </div>

          <Field label={L('Link validity', 'صلاحية الربط')}>
            <div />
          </Field>
          <ValidityPicker value={linkValidity} onChange={setLinkValidity} L={L} />

          <div className="border-t border-slate-100 pt-3 space-y-2">
            <Field label={L('Grant delegation (optional, multiple)', 'منح تفويض (اختياري، متعدد)')}>
              <div />
            </Field>
            {entDelegations.length === 0 ? (
              <p className="text-[11px] text-slate-400">{L('This organization has no delegations to grant.', 'لا توجد تفويضات لهذه المؤسسة لمنحها.')}</p>
            ) : (
              <div className="space-y-2">
                {entDelegations.map((d) => {
                  const on = d.id in sel
                  const v = sel[d.id] ?? { open: true }
                  return (
                    <div key={d.id} className={cx('rounded-2xl border p-3', on ? 'border-gate-300 bg-gate-50/50' : 'border-slate-100')}>
                      <button type="button" onClick={() => toggleDel(d.id)} className="flex w-full items-center gap-2 text-start">
                        <span className={cx('flex h-5 w-5 shrink-0 items-center justify-center rounded-md border', on ? 'border-gate-500 bg-gate-600 text-light' : 'border-slate-300')}>
                          {on && <Check size={13} />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-slate-800">{d.subject}</span>
                          <span className="block text-[11px] text-slate-400">
                            {d.limitAmount != null ? `${L('Max', 'أقصى')} ${d.limitAmount.toLocaleString()}` : d.limit || '—'}
                            {d.authorizationsRequired != null ? ` · ${L('auth', 'تفويضات')} ${d.authorizationsRequired}` : ''}
                          </span>
                        </span>
                      </button>
                      {on && (
                        <div className="mt-2 border-t border-slate-200/60 pt-2">
                          <div className="mb-1 text-[11px] font-medium text-slate-500">{L('Delegation validity', 'صلاحية التفويض')}</div>
                          <ValidityPicker value={v} onChange={(nv) => setDelValidity(d.id, nv)} L={L} />
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {CONCEPT_19_ENABLED && <section className="min-w-0 space-y-4 border-t border-slate-100 pt-4" aria-label={L('Virtual account master data', 'البيانات الأساسية للحساب الافتراضي')}>
            <div>
              <h2 className="text-sm font-semibold text-slate-800">{L('Virtual account master data', 'البيانات الأساسية للحساب الافتراضي')}</h2>
              <p className="mt-1 text-xs text-slate-500">{L('These details belong to the person you are linking. All fields are optional.', 'تخص هذه التفاصيل الشخص الذي تربطه. جميع الحقول اختيارية.')}</p>
            </div>
            <div className="grid min-w-0 gap-3 sm:grid-cols-2">
              {LINK_STRUCTURE_KINDS.map(kind => <Field key={kind} label={bl(STRUCTURE_LABELS[kind], lang)}>
                <Select value={nodes[kind] ?? ''} disabled={!entId} onChange={event => setNodes(current => ({ ...current, [kind]: event.target.value || undefined }))}>
                  <option value="">{L('Not assigned', 'غير معيّن')}</option>
                  {structures.filter(node => node.entityId === entId && node.kind === kind && node.level > 0).map(node => <option key={node.id} value={node.id}>{node.name}</option>)}
                </Select>
              </Field>)}
            </div>
            <div className="space-y-3" data-testid="virtual-account-codes">
              {vCodes.map(code => <div key={code.slot} className="grid min-w-0 gap-2 rounded-xl border border-slate-100 p-3 sm:grid-cols-2" data-testid={'virtual-code-' + code.slot}>
                <Field label={L(defaultCodeTitle(code.slot) + ' title', 'عنوان كود افتراضي ' + code.slot)}>
                  <Input value={code.title} maxLength={80} onChange={event => setVCodes(current => current.map(item => item.slot === code.slot ? { ...item, title: event.target.value } : item))} />
                </Field>
                <Field label={L(defaultCodeTitle(code.slot) + ' value', 'قيمة كود افتراضي ' + code.slot)}>
                  <Input value={code.value} maxLength={500} placeholder={L('Text or number', 'نص أو رقم')} onChange={event => setVCodes(current => current.map(item => item.slot === code.slot ? { ...item, value: event.target.value } : item))} />
                </Field>
              </div>)}
            </div>
          </section>}

          <Button full disabled={!entId || !vId || !nId || !accountDataValid} onClick={send}>
            <Link2 size={16} className="me-1.5" /> {L('Send link request', 'إرسال طلب الربط')}
          </Button>

          {msg && (
            <div role={msg.tone === 'err' ? 'alert' : 'status'} className={cx('rounded-2xl px-3 py-2 text-xs font-medium', msg.tone === 'ok' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-600')}>
              {msg.text}
            </div>
          )}
          <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <Badge tone="slate">{L('Tip', 'تلميح')}</Badge>
            {L('Multiple people can be linked to the same virtual entity.', 'يمكن ربط عدة أشخاص بنفس الكيان الافتراضي.')}
          </p>
        </Card>
      )}
    </div>
  )
}
