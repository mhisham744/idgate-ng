import { CONCEPT_17_ENABLED } from '@/lib/concept17'
import { useMemo, useState } from 'react'
import { ChevronRight, Send, Info, Plus, X as XIcon, Bell, WalletCards, ShieldCheck, FilePlus2, MessageCircle, ArrowUpRight, BarChart3, Vote, Users, Briefcase, Search, FileBadge, FileText, Megaphone, Camera, MapPin, Video, Calculator, ArrowLeftRight, CalendarDays } from 'lucide-react'
import './classic-workspace.css'
import { useNavigate } from 'react-router-dom'
import { useStore } from '@/store'
import { useLang, bl } from '@/i18n'
import { actorKey } from '@/lib/identity'
import { useResolveActor } from '@/components/identity'
import { useRecipientSources } from '@/lib/userScope'
import { RecipientPicker } from '@/components/RecipientPicker'
import type { PickerGroup } from '@/components/RecipientPicker'
import { CreateNotificationSheet } from '@/components/CreateNotificationSheet'
import { IssueCredentialSheet } from '@/components/IssueCredentialSheet'
import {
  Button,
  Card,
  Field,
  Input,
  Select,
  Row,
  Sheet,
  SectionHeader,
  cx,
} from '@/ui/primitives'
import { CONCEPT_16_ENABLED } from '@/lib/concept16'
import { IDGateCodeCard } from '@/screens/IDGateCode'
import {
  TRANSACTIONS,
  INTERACTIVE_TOOLS,
  ASSESSMENT_TOOL_KIND,
  ASSESSMENT_TYPE_OPTIONS,
  assessmentTypeLabel,
} from '@/data/reference'
import type { EvalType } from '@/data/reference'
import type { ActorRef, TransactionKey } from '@/types'

const TOOL_ICONS: Partial<Record<TransactionKey, typeof Info>> = {
  'tool.announcement': Megaphone, 'tool.valuation': BarChart3, 'tool.voting': Vote, 'tool.election': Users,
  'tool.createVacancy': Briefcase, 'tool.displayVacancy': Search, 'tool.talentAcquisition': Users,
  'tool.idgatePass': FileBadge, 'tool.idgateNote': FileText, 'tool.complaint': MessageCircle,
  'tool.meeting': CalendarDays, 'tool.conference': Users, 'tool.advertising': Megaphone,
  'tool.publishing': FileText, 'tool.location': MapPin, 'tool.camera': Camera,
  'tool.videos': Video, 'tool.calculator': Calculator, 'tool.converter': ArrowLeftRight,
}
const WORKFLOW_TOOLS: TransactionKey[] = ['tool.announcement', 'tool.createVacancy', 'tool.displayVacancy', 'tool.talentAcquisition', ...(CONCEPT_16_ENABLED ? ['tool.idgatePass', 'tool.idgateNote', 'tool.advertising'] as TransactionKey[] : [])]
const HIDDEN_TOOLS: TransactionKey[] = ['tool.complaint', 'tool.meeting', 'tool.conference', 'tool.location', 'tool.camera', 'tool.videos', 'tool.calculator', 'tool.converter']

export function Tools() {
  const { lang, t, isRtl } = useLang()
  const L = (en: string, ar: string) => (isRtl ? ar : en)
  const resolve = useResolveActor()
  const navigate = useNavigate()

  const active = useStore((s) => s.active)
  const can = useStore((s) => s.can)
  const isVerifiedIssuer = useStore((s) => s.isVerifiedIssuer)
  const normals = useStore((s) => s.normals)
  const virtuals = useStore((s) => s.virtuals)
  const groups = useStore((s) => s.groups)
  const virtual = useStore((s) => s.virtual)
  const groupRecipients = useStore((s) => s.groupRecipients)
  const canCommunicate = useStore((s) => s.canCommunicate)

  const [assessKey, setAssessKey] = useState<TransactionKey | null>(null)
  const [demoKey, setDemoKey] = useState<TransactionKey | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [issueOpen, setIssueOpen] = useState(false)

  const meKey = active ? actorKey(active) : ''

  const toolTx = TRANSACTIONS.filter((tx) => tx.area === 'tools')
  // Credential/trust tools get their own section; keep them out of the generic list.
  const CRED_KEYS: TransactionKey[] = ['tool.wallet', 'tool.verifyCredential', 'tool.issueCredential', 'tool.requestToPay']
  const genericToolTx = toolTx.filter((tx) => !CRED_KEYS.includes(tx.key) && !HIDDEN_TOOLS.includes(tx.key) && !(CONCEPT_16_ENABLED && tx.key === 'tool.publishing'))
  const canIssue = !!active && can('tool.issueCredential') && isVerifiedIssuer(active)

  // Recipients + groups are scoped to the acting account's Directory.
  const { options: recipientOptions, pickerGroups, expandGroup } = useRecipientSources()

  function openTool(key: TransactionKey) {
    if (CONCEPT_17_ENABLED && key === 'tool.announcement') return navigate('/tools/announcement')
    if (CONCEPT_16_ENABLED) {
      if (key === 'tool.idgatePass') return navigate('/tools/idgate-pass')
      if (key === 'tool.idgateNote') return navigate('/tools/idgate-note')
      if (key === 'tool.advertising') return navigate('/tools/advertising')
    }
    if (key === 'tool.createVacancy') return navigate('/tools/vacancies/create')
    if (key === 'tool.displayVacancy') return navigate('/tools/vacancies/find')
    if (key === 'tool.talentAcquisition') return navigate('/tools/talent')
    if (INTERACTIVE_TOOLS.includes(key)) setAssessKey(key)
    else setDemoKey(key)
  }

  const demoDef = demoKey ? toolTx.find((d) => d.key === demoKey) : undefined

  return (
    <div className="cw-page cw-tools">
      <header className="cw-page-heading">
        <div><p className="cw-eyebrow">{L('YOUR WORKSPACE', 'مساحة عملك')}</p><h1>{L('Tools for every role', 'أدوات لكل دور')}</h1><p>{L('Put your identity to work.', 'استفد من هويتك في أعمالك.')}</p></div>
      </header>

      <div className="cw-tools-layout">
        <section className="cw-tools-primary">
          <div className="cw-section-heading"><h2>{t('supportingTools')}</h2><span className="cw-section-caption">{L('Choose an action', 'اختر إجراءً')}</span></div>
          <div className="cw-tool-catalog">
            <button type="button" className="cw-tool-item" onClick={() => setCreateOpen(true)}>
              <span className="cw-tool-icon"><Bell size={20} /></span><span><strong>{t('notificationTool')}</strong><small>{L('Create an official communication', 'أنشئ تواصلًا رسميًا')}</small></span><ChevronRight size={16} />
            </button>
            {genericToolTx.map((def) => {
              const allowed = can(def.key)
              const interactive = INTERACTIVE_TOOLS.includes(def.key)
              const clickable = interactive ? allowed : true
              const isWorkflow = interactive || WORKFLOW_TOOLS.includes(def.key)
              const Icon = TOOL_ICONS[def.key] ?? Info
              return <button type="button" key={def.key} className="cw-tool-item" disabled={!clickable} onClick={() => openTool(def.key)}>
                <span className="cw-tool-icon"><Icon size={20} /></span>
                <span><strong>{bl(def.label, lang)}</strong><small>{!clickable ? L('Not available for this role', 'غير متاح لهذا الدور') : isWorkflow ? L('Open tool', 'فتح الأداة') : L('Preview', 'معاينة')}</small></span>
                <ChevronRight size={16} />
              </button>
            })}
          </div>
        </section>

        {!CONCEPT_17_ENABLED && <><section className="cw-tool-trust">
          <div className="cw-section-heading"><h2>{t('credentialsTrust')}</h2></div>
          <div className="cw-tool-feature-grid">
            <button type="button" className="cw-tool-feature cw-tool-wallet" onClick={() => navigate('/tools/wallet')}>
              <WalletCards size={25} /><span><strong>{t('wallet')}</strong><small>{t('walletDesc')}</small></span><ArrowUpRight size={19} />
            </button>
            <button type="button" className="cw-tool-feature" onClick={() => navigate('/tools/verify')}>
              <ShieldCheck size={25} /><span><strong>{t('verifyWithIdgate')}</strong><small>{t('verifyDesc')}</small></span><ArrowUpRight size={19} />
            </button>
            {canIssue && <button type="button" className="cw-tool-feature" onClick={() => setIssueOpen(true)}>
              <FilePlus2 size={25} /><span><strong>{t('issueCredential')}</strong><small>{t('issueCredentialDesc')}</small></span><ArrowUpRight size={19} />
            </button>}
          </div>
          {!CONCEPT_16_ENABLED && active?.kind === 'virtual' && <div className="cw-tools-identity"><IDGateCodeCard /></div>}
        </section>

        <section className="cw-tools-secondary">
          <section>
            <div className="cw-section-heading"><h2>{L('Connected services', 'الخدمات المتصلة')}</h2></div>
            <button type="button" className="cw-service-card" onClick={() => navigate('/tools/whatsapp')}>
              <span className="cw-tool-icon"><MessageCircle size={20} /></span><span><strong>{L('WhatsApp test', 'اختبار واتساب')}</strong><small>{L('Exchange messages with your test agent.', 'تبادل الرسائل مع وكيلك التجريبي.')}</small></span><ArrowUpRight size={17} />
            </button>
          </section>
        </section></>}
      </div>

      {/* Demo-only info sheet */}
      <Sheet
        open={!!demoKey}        onClose={() => setDemoKey(null)}
        title={demoDef ? bl(demoDef.label, lang) : undefined}
        footer={
          <Button full variant="secondary" onClick={() => setDemoKey(null)}>
            {t('close')}
          </Button>
        }
      >
        <p className="text-sm text-slate-600">{t('demoNote')}</p>
      </Sheet>

      {/* Interactive assessment compose sheet */}
      <AssessmentComposeSheet
        toolKey={assessKey}
        onClose={() => setAssessKey(null)}
        options={recipientOptions}
        groups={pickerGroups}
        expandGroup={expandGroup}
        resolveName={(r) => resolve(r).displayName}
        resolveLabel={(r) => {
          const info = resolve(r)
          return info.address ? `${info.displayName} — ${info.address}` : info.displayName
        }}
        isRtl={isRtl}
        lang={lang}
        t={t}
        L={L}
      />

      {/* Create Notification composer (moved here from the Statements page) */}
      <CreateNotificationSheet open={createOpen} onClose={() => setCreateOpen(false)} />

      {/* Issue a verifiable credential */}
      <IssueCredentialSheet open={issueOpen} onClose={() => setIssueOpen(false)} />
    </div>
  )
}

// ── Valuation / Voting / Election compose sheet ────────────────────────────────
function AssessmentComposeSheet({
  toolKey,
  onClose,
  options,
  groups,
  expandGroup,
  resolveName,
  resolveLabel,
  isRtl,
  lang,
  t,
  L,
}: {
  toolKey: TransactionKey | null
  onClose: () => void
  options: ActorRef[]
  groups: PickerGroup[]
  expandGroup: (id: string) => ActorRef[]
  resolveName: (r: ActorRef) => string
  resolveLabel: (r: ActorRef) => string
  isRtl: boolean
  lang: 'en' | 'ar'
  t: (k: string) => string
  L: (en: string, ar: string) => string
}) {
  const createNotification = useStore((s) => s.createNotification)
  const can = useStore((s) => s.can)

  const [evalType, setEvalType] = useState<EvalType | ''>('')
  const [toRefs, setToRefs] = useState<ActorRef[]>([])
  const [toGroups, setToGroups] = useState<string[]>([])
  const [subject, setSubject] = useState('')
  const [ballot, setBallot] = useState<string[]>([''])
  const [sections, setSections] = useState<{ name: string; max: number; options: string[] }[]>([{ name: '', max: 1, options: [''] }])
  const [targetDate, setTargetDate] = useState('')
  const [targetTime, setTargetTime] = useState('')

  const kind = toolKey ? ASSESSMENT_TOOL_KIND[toolKey] : undefined
  const typeOptions = toolKey ? (ASSESSMENT_TYPE_OPTIONS[toolKey] ?? []).filter(type => can((toolKey + '.' + type) as TransactionKey)) : []
  const isElection = kind === 'election'
  const isBallot = kind === 'voting'

  const reset = () => {
    setEvalType('')
    setToRefs([])
    setToGroups([])
    setSubject('')
    setBallot([''])
    setSections([{ name: '', max: 1, options: [''] }])
    setTargetDate('')
    setTargetTime('')
  }

  const to = useMemo(() => {
    const seen = new Set<string>()
    const out: ActorRef[] = []
    for (const r of [...toRefs, ...toGroups.flatMap(expandGroup)]) {
      const k = actorKey(r)
      if (!seen.has(k)) {
        seen.add(k)
        out.push(r)
      }
    }
    return out
  }, [toRefs, toGroups, expandGroup])

  const cleanBallot = ballot.map((b) => b.trim()).filter(Boolean)
  const cleanSections = sections
    .map((s) => ({ name: s.name.trim(), max: Math.max(1, s.max || 1), options: [...new Set(s.options.map((o) => o.trim()).filter(Boolean))] }))
    .filter((s) => s.options.length > 0)
  const valid =
    !!evalType && typeOptions.includes(evalType) &&
    to.length > 0 &&
    subject.trim().length > 0 &&
    (isElection ? cleanSections.length === sections.length && cleanSections.every((s) => s.name && s.max <= s.options.length) : isBallot ? cleanBallot.length > 0 : true) &&
    targetDate.length > 0 &&
    targetTime.length > 0

  const close = () => {
    reset()
    onClose()
  }

  const title = toolKey ? t(kind === 'valuation' ? 'createValuation' : kind === 'voting' ? 'createVote' : 'createElection') : undefined

  return (
    <Sheet
      open={!!toolKey}
      onClose={close}
      title={title}
      footer={
        <Button
          full
          disabled={!valid}
          onClick={() => {
            if (!kind || !evalType || !valid) return
            createNotification({
              kind,
              to,
              subject: subject.trim(),
              body: '',
              evalType,
              ballot: isBallot ? cleanBallot : undefined,
              sections: isElection ? cleanSections : undefined,
              targetDate: targetDate || undefined,
              targetTime: targetTime || undefined,
            })
            close()
          }}
        >
          <Send size={16} className="me-1.5" />
          {t('send')}
        </Button>
      }
    >
      <div className="space-y-4 py-2">
        <Field label={t('type')} required>
          <Select value={evalType} onChange={(e) => setEvalType(e.target.value as EvalType)}>
            <option value="">{L('Select type…', 'اختر النوع…')}</option>
            {typeOptions.map((opt) => (
              <option key={opt} value={opt}>
                {bl(assessmentTypeLabel(kind ?? 'valuation', opt), lang)}
              </option>
            ))}
          </Select>
        </Field>

        {(isElection || isBallot) && <Field label={L('Description', 'الوصف')} required>
          <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
        </Field>}

        <RecipientPicker
          label={t('to')}
          required
          options={options}
          groups={groups}
          refs={toRefs}
          groupIds={toGroups}
          onChangeRefs={setToRefs}
          onChangeGroupIds={setToGroups}
          resolveName={resolveName}
          resolveLabel={resolveLabel}
          placeholder={t('searchRecipients')}
          isRtl={isRtl}
        />

        {isElection ? (
          <div className="space-y-3">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-700">{t('sections')}</span>
              <span className="text-rose-500">*</span>
            </div>
            {sections.map((sec, si) => (
              <div key={si} className="space-y-2 rounded-2xl border border-slate-200 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-500">#{si + 1}</span>
                  {sections.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setSections((prev) => prev.filter((_, i) => i !== si))}
                      className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-rose-500"
                      aria-label={L('Remove', 'إزالة')}
                    >
                      <XIcon size={14} />
                    </button>
                  )}
                </div>
                <Field label={L('Section Description', 'وصف القسم')} required>
                  <Input value={sec.name} onChange={(e) => setSections((prev) => prev.map((s, i) => i === si ? { ...s, name: e.target.value } : s))} />
                </Field>
                <Field label={t('numberOfSelections')}>
                  <Input
                    type="number"
                    min={1}
                    inputMode="numeric"
                    value={String(sec.max)}
                    onChange={(e) =>
                      setSections((prev) => prev.map((s, i) => (i === si ? { ...s, max: Math.max(1, Number(e.target.value) || 1) } : s)))
                    }
                  />
                </Field>
                <div className="space-y-1.5">
                  <span className="text-[11px] font-medium text-slate-500">{t('nameOfSelections')}</span>
                  {sec.options.map((opt, oi) => (
                    <div key={oi} className="flex items-center gap-2">
                      <Input
                        value={opt}
                        onChange={(e) =>
                          setSections((prev) =>
                            prev.map((s, i) => (i === si ? { ...s, options: s.options.map((o, j) => (j === oi ? e.target.value : o)) } : s)),
                          )
                        }
                        className="flex-1"
                      />
                      {sec.options.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setSections((prev) => prev.map((s, i) => (i === si ? { ...s, options: s.options.filter((_, j) => j !== oi) } : s)))
                          }
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-rose-500"
                          aria-label={L('Remove', 'إزالة')}
                        >
                          <XIcon size={15} />
                        </button>
                      )}
                    </div>
                  ))}
                  <Button
                    size="sm"
                    variant="subtle"
                    onClick={() => setSections((prev) => prev.map((s, i) => (i === si ? { ...s, options: [...s.options, ''] } : s)))}
                  >
                    <Plus size={14} className="me-1" />
                    {t('addSelection')}
                  </Button>
                </div>
              </div>
            ))}
            <Button size="sm" variant="secondary" onClick={() => setSections((prev) => [...prev, { name: '', max: 1, options: [''] }])}>
              <Plus size={14} className="me-1" />
              {t('addSection')}
            </Button>
          </div>
        ) : isBallot ? (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-700">
                {evalType ? bl(assessmentTypeLabel(kind ?? 'voting', evalType), lang) : t('subject')}
              </span>
              <span className="text-rose-500">*</span>
            </div>
            {ballot.map((line, i) => (
              <div key={i} className="flex items-center gap-2">
                <Input
                  value={line}
                  onChange={(e) => setBallot((prev) => prev.map((x, idx) => (idx === i ? e.target.value : x)))}
                  className="flex-1"
                />
                {ballot.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setBallot((prev) => prev.filter((_, idx) => idx !== i))}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-rose-500"
                    aria-label={L('Remove', 'إزالة')}
                  >
                    <XIcon size={15} />
                  </button>
                )}
              </div>
            ))}
            <Button size="sm" variant="secondary" onClick={() => setBallot((prev) => [...prev, ''])}>
              <Plus size={14} className="me-1" />
              {t('addSubject')}
            </Button>
          </div>
        ) : (
          <Field label={t('subject')} required>
            <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
          </Field>
        )}

        <Field label={t('targetDate')} required>
          <Input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
        </Field>
        <Field label={t('targetTime')} required>
          <Input type="time" value={targetTime} onChange={(e) => setTargetTime(e.target.value)} />
        </Field>
      </div>
    </Sheet>
  )
}
