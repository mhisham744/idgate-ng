import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  Layers,
  Link2,
  Pencil,
  Plus,
  Shield,
  Trash2,
  Users,
  Briefcase,
  UsersRound,
} from 'lucide-react'
import { useStore } from '@/store'
import { CONCEPT_16_ENABLED } from '@/lib/concept16'
import { CONCEPT_19_ENABLED } from '@/lib/concept19'
import { canUseOrganizationArea } from '@/lib/organizationAreas'
import { canManageEntity } from '@/lib/authorization'
import { grantedAuthorizationCount } from '@/data/authorization'
import { useLang, bl } from '@/i18n'
import {
  ORG_TYPE_LABELS,
  LEGAL_TYPE_LABELS,
  ORG_LEVEL_LABELS,
  INDUSTRY_LABELS,
  STRUCTURE_LABELS,
  PROFILE_GRANTABLE,
  parseInternalCode,
} from '@/data/reference'
import { STRUCTURE_ROOT_CODE } from '@/types'
import type {
  Industry,
  LegalEntity,
  LegalEntityType,
  DelegationItem,
  OrgLevel,
  OrgType,
  PermissionSet,
  StructureKind,
  TransactionKey,
} from '@/types'
import { colorFor, unlinkedAddress, virtualAddress } from '@/lib/identity'
import { StructureEditor } from '@/components/StructureEditor'
import { ProfileEditor } from '@/components/ProfileEditor'
import { VirtualEntityForm, VirtualEntityDetail } from '@/components/VirtualEntityForm'
import { Badge, Button, Card, Field, Input, Select, SectionHeader, Sheet } from '@/ui/primitives'

type Country = LegalEntity['countryOfRegistration']

const ORG_TYPES = Object.keys(ORG_TYPE_LABELS) as OrgType[]
const LEGAL_TYPES = Object.keys(LEGAL_TYPE_LABELS) as LegalEntityType[]
const ORG_LEVELS = Object.keys(ORG_LEVEL_LABELS) as OrgLevel[]
const INDUSTRIES = Object.keys(INDUSTRY_LABELS) as Industry[]
const STRUCTURE_KINDS = Object.keys(STRUCTURE_LABELS) as StructureKind[]
const COUNTRIES: Country[] = ['Egypt', 'USA', 'France', 'Germany', 'India']

const FULL: PermissionSet = { create: true, change: true, display: true, delete: true }
const DISPLAY_ONLY: PermissionSet = { create: false, change: false, display: true, delete: false }

const TOTAL_STEPS = 8

export function EntityWizard() {
  const navigate = useNavigate()
  const { t, lang, isRtl } = useLang()
  const L = (en: string, ar: string) => (isRtl ? ar : en)

  const normalId = useStore((s) => s.normalId)
  const active = useStore((s) => s.active)
  const registerEntity = useStore((s) => s.registerEntity)

  // Only a personal account may create an organization (Final Test General).
  useEffect(() => {
    if (active && active.kind !== 'normal') navigate('/settings/entities', { replace: true })
  }, [active, navigate])
  const addStructureNode = useStore((s) => s.addStructureNode)
  const addProfile = useStore((s) => s.addProfile)
  const addDelegation = useStore((s) => s.addDelegation)
  const updateDelegation = useStore((s) => s.updateDelegation)
  const removeDelegation = useStore((s) => s.removeDelegation)
  const addPosition = useStore((s) => s.addPosition)
  const updatePosition = useStore((s) => s.updatePosition)
  const removePosition = useStore((s) => s.removePosition)
  const addVirtual = useStore((s) => s.addVirtual)
  const removeVirtual = useStore((s) => s.removeVirtual)
  const activateEntity = useStore((s) => s.activateEntity)
  const updateEntity = useStore((s) => s.updateEntity)
  const sendSystemMessage = useStore((s) => s.sendSystemMessage)
  const communicationAreas = useStore((s) => s.communicationAreas)
  const addCommunicationArea = useStore((s) => s.addCommunicationArea)

  // reactive lists
  const structures = useStore((s) => s.structures)
  const profiles = useStore((s) => s.profiles)
  const positions = useStore((s) => s.positions)
  const virtuals = useStore((s) => s.virtuals)
  const delegations = useStore((s) => s.delegations)
  const entities = useStore((s) => s.entities)
  const normals = useStore((s) => s.normals)

  // Resume support: the draft id + current step live in the URL
  // (?draft=<id>&step=<n>) so a reload — or "Continue setup" from
  // Settings › Organizations — reopens the same draft instead of orphaning it.
  const [params, setParams] = useSearchParams()
  const resumeId = params.get('draft')
  const resumeEnt = resumeId
    ? entities.find((e) => e.id === resumeId && e.status === 'draft' && e.adminNormalId === normalId)
    : undefined
  const resumeStep = Math.min(TOTAL_STEPS, Math.max(1, Number(params.get('step')) || 1))

  const [step, setStep] = useState(resumeEnt ? resumeStep : 1)
  const [entityId, setEntityId] = useState<string | null>(resumeEnt?.id ?? null)

  // step 1 / 2 draft form
  const [communicationCode] = useState(() => resumeEnt?.communicationCode ?? 'CA-' + Math.random().toString(36).slice(2, 8).toUpperCase())
  const [entityCode] = useState(() => resumeEnt?.entityCode ?? 'ENT-' + Math.random().toString(36).slice(2, 8).toUpperCase())
  const [areaId, setAreaId] = useState(resumeEnt?.communicationAreaId ?? '')
  const [setupError, setSetupError] = useState(false)
  const [formalName, setFormalName] = useState(resumeEnt?.formalName ?? '')
  const [commercialName, setCommercialName] = useState(resumeEnt?.commercialName ?? '')
  const [searchName, setSearchName] = useState(resumeEnt?.searchName ?? '')
  const [domain, setDomain] = useState(resumeEnt?.domain ?? '')
  const [orgLevel, setOrgLevel] = useState<OrgLevel | ''>(resumeEnt?.orgLevel ?? '')
  const [orgType, setOrgType] = useState<OrgType | ''>(resumeEnt?.orgType ?? '')
  const [legalType, setLegalType] = useState<LegalEntityType | ''>(resumeEnt?.legalEntityType ?? '')
  const [industry, setIndustry] = useState<Industry | ''>(resumeEnt?.mainIndustry ?? '')
  const [country, setCountry] = useState<Country | ''>(resumeEnt?.countryOfRegistration ?? '')
  const [marketingServices, setMarketingServices] = useState(resumeEnt?.marketingServices === true)
  // The chosen Administrator is mirrored in the URL (?admin=) so resuming at step 7/8 keeps it;
  // the three lookup fields are re-filled from that person so the match still holds.
  const resumeAdmin = resumeEnt ? normals.find((n) => n.id === params.get('admin')) : undefined
  const [adminNId, setAdminNId] = useState(resumeAdmin?.id ?? '')
  // Administrator lookup fields live here (not in AdminStep) so Back/Next keeps them.
  const [adminFullName, setAdminFullName] = useState(resumeAdmin?.fullName ?? '')
  const [adminCode, setAdminCode] = useState(resumeAdmin?.internalCode ?? '')
  const [adminMobile, setAdminMobile] = useState(resumeAdmin?.contacts?.mobile ?? '')

  // Mirror the draft id + step into the URL (replace, so Back still leaves the wizard).
  useEffect(() => {
    if (!entityId) return
    if (params.get('draft') === entityId && params.get('step') === String(step) && (params.get('admin') ?? '') === adminNId) return
    setParams(adminNId ? { draft: entityId, step: String(step), admin: adminNId } : { draft: entityId, step: String(step) }, { replace: true })
  }, [entityId, step, adminNId, params, setParams])

  const ent = entityId ? entities.find((e) => e.id === entityId) : undefined
  const ownsOpenDraft = active?.kind === 'normal' && active.normalId === normalId && (!entityId || ent?.status === 'draft' && ent.adminNormalId === normalId)
  useEffect(() => {
    if (CONCEPT_19_ENABLED && !ownsOpenDraft) navigate('/settings/entities', { replace: true })
  }, [ownsOpenDraft, navigate])

  // derived scoped lists
  const allMyStructures = useMemo(
    () => (entityId ? structures.filter((n) => n.entityId === entityId) : []),
    [structures, entityId],
  )
  const myStructures = allMyStructures.filter((n) => n.level > 0)
  const myProfiles = entityId ? profiles.filter((p) => p.entityId === entityId) : []
  const myPositions = entityId ? positions.filter((p) => p.entityId === entityId) : []
  const myVirtuals = entityId ? virtuals.filter((v) => v.entityId === entityId) : []
  const myDelegations = entityId ? delegations.filter((d) => d.entityId === entityId) : []

  // Requirement 19 uses administrator-owned personal identity; rollback keeps the prior membership rules.
  const visibleAreas = useMemo(() => {
    if (CONCEPT_19_ENABLED) return communicationAreas.filter(area => canUseOrganizationArea({ normalId, active, communicationAreas, entities }, area.id, entityId ?? undefined))
    const myEntityIds = new Set(
      virtuals
        .filter((v) => v.linkedNormalId === normalId || (v.links ?? []).some((l) => l.normalId === normalId && l.status === 'active'))
        .map((v) => v.entityId),
    )
    const myAreaIds = new Set(
      entities.filter((e) => myEntityIds.has(e.id)).map((e) => e.communicationAreaId).filter(Boolean) as string[],
    )
    return communicationAreas.filter((a) => a.createdByNormalId === normalId || myAreaIds.has(a.id))
  }, [communicationAreas, entities, virtuals, normalId, active, entityId])

  // ── entity registration (once) + master-data sync on every later pass ────────
  function masterData() {
    const cName = commercialName.trim() || L('New Organization', 'مؤسسة جديدة')
    return {
      communicationAreaId: areaId || undefined,
      formalName: formalName.trim() || cName,
      commercialName: cName,
      searchName: searchName.trim() || cName,
      orgLevel: (orgLevel || 'Individual') as OrgLevel,
      orgType: (orgType || 'Com') as OrgType,
      legalEntityType: (legalType || 'JSC') as LegalEntityType,
      mainIndustry: (industry || 'Manufacturing') as Industry,
      countryOfRegistration: (country || 'Egypt') as Country,
      domain: domain.trim().slice(0, 20),
      logoColor: colorFor(cName),
      ...(CONCEPT_16_ENABLED ? { marketingServices } : {}),
    }
  }
  function ensureEntity(): string {
    if (CONCEPT_19_ENABLED && !canUseOrganizationArea(useStore.getState(), areaId, entityId ?? undefined)) return ''
    if (entityId) {
      // Edits made after returning to step 1 must reach the saved draft.
      updateEntity(entityId, masterData())
      return entityId
    }
    const id = registerEntity({
      ...masterData(),
      communicationCode,
      entityCode,
      status: 'draft',
      documents: {},
      adminNormalId: normalId ?? '',
      managingDirectorNormalId: normalId ?? undefined,
    })
    if (id) setEntityId(id)
    return id
  }

  const step2Valid =
    !!commercialName.trim() &&
    !!searchName.trim() &&
    !!areaId && (!CONCEPT_19_ENABLED || visibleAreas.some(area => area.id === areaId)) &&
    !!orgLevel &&
    !!orgType &&
    !!legalType &&
    !!industry &&
    !!country &&
    !!domain.trim()

  function goNext() {
    if (step === 1) {
      try {
        if (!ensureEntity()) { setSetupError(true); return }
      } catch { setSetupError(true); return }
      setSetupError(false)
    }
    setStep((s) => Math.min(TOTAL_STEPS, s + 1))
  }
  function goBack() {
    if (step === 1) {
      navigate('/settings/entities')
      return
    }
    setStep((s) => Math.max(1, s - 1))
  }

  if (CONCEPT_19_ENABLED && !ownsOpenDraft) return null
  return (
    <div className="p-4 space-y-4 pb-8">
      {/* progress */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-800">{t('orgSetup')}</h2>
          <Badge tone="gate">
            {L('Step', 'خطوة')} {step}/{TOTAL_STEPS}
          </Badge>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-gate-600 transition-all" style={{ width: `${(step / TOTAL_STEPS) * 100}%` }} />
        </div>
      </div>

      {step === 1 && (
        <Card className="p-4 space-y-3">
          <SectionHeader title={L('Corporate Master Data', 'البيانات الأساسية للمؤسسة')} />
          <Field label={L('Communication Area', 'منطقة التواصل')} required>
            <Select value={areaId} onChange={(e) => setAreaId(e.target.value)}>
              <option value="">{L('Select area…', 'اختر المنطقة…')}</option>
              {visibleAreas.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </Select>
          </Field>
          {CONCEPT_19_ENABLED && <p className="text-xs leading-relaxed text-slate-500">{L('An existing area is available only to its organization administrators using their personal account. You can also use a new area you created.', 'تتاح منطقة التواصل المستخدمة لمسؤولي المؤسسات فيها من حساباتهم الشخصية فقط. ويمكنك أيضًا استخدام منطقة جديدة أنشأتها.')}</p>}
          {CONCEPT_19_ENABLED && visibleAreas.length === 0 && <Button size="sm" variant="secondary" onClick={() => navigate('/settings/communication-areas')}>{L('Create a communication area', 'إنشاء منطقة تواصل')}</Button>}
          {setupError && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{L('The organization could not be saved. Check your communication area access and try again.', 'تعذّر حفظ المؤسسة. تحقق من صلاحيتك لمنطقة التواصل ثم حاول مرة أخرى.')}</p>}
          <Field label={L('Entity code', 'كود المؤسسة')} hint={L('auto-generated', 'يُنشأ تلقائيًا')}>
            <Input value={entityCode} readOnly dir="ltr" className="font-address" />
          </Field>
          <Field label={L('Formal name', 'الاسم الرسمي')} required>
            <Input value={formalName} onChange={(e) => setFormalName(e.target.value)} placeholder="Acme Holding S.A.E." />
          </Field>
          <Field label={L('Commercial name', 'الاسم التجاري')} required>
            <Input value={commercialName} onChange={(e) => setCommercialName(e.target.value)} placeholder="Acme" />
          </Field>
          <Field label={L('Search name', 'اسم البحث')} required>
            <Input value={searchName} onChange={(e) => setSearchName(e.target.value)} placeholder="acme" />
          </Field>
          <Field label={L('Domain', 'النطاق')} hint={L('used in the address', 'يظهر في العنوان')} required>
            <Input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="Acme" dir="ltr" className="font-mono" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={L('Org. level', 'مستوى المؤسسة')} required>
              <Select value={orgLevel} onChange={(e) => setOrgLevel(e.target.value as OrgLevel)}>
                <option value="">—</option>
                {ORG_LEVELS.map((k) => (
                  <option key={k} value={k}>{bl(ORG_LEVEL_LABELS[k], lang)}</option>
                ))}
              </Select>
            </Field>
            <Field label={L('Org. type', 'نوع المؤسسة')} required>
              <Select value={orgType} onChange={(e) => setOrgType(e.target.value as OrgType)}>
                <option value="">—</option>
                {ORG_TYPES.map((k) => (
                  <option key={k} value={k}>{bl(ORG_TYPE_LABELS[k], lang)}</option>
                ))}
              </Select>
            </Field>
            <Field label={L('Legal type', 'الكيان القانوني')} required>
              <Select value={legalType} onChange={(e) => setLegalType(e.target.value as LegalEntityType)}>
                <option value="">—</option>
                {LEGAL_TYPES.map((k) => (
                  <option key={k} value={k}>{bl(LEGAL_TYPE_LABELS[k], lang)}</option>
                ))}
              </Select>
            </Field>
            <Field label={L('Main industry', 'النشاط الرئيسي')} required>
              <Select value={industry} onChange={(e) => setIndustry(e.target.value as Industry)}>
                <option value="">—</option>
                {INDUSTRIES.map((k) => (
                  <option key={k} value={k}>{bl(INDUSTRY_LABELS[k], lang)}</option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label={L('Country of registration', 'بلد التسجيل')} required>
            <Select value={country} onChange={(e) => setCountry(e.target.value as Country)}>
              <option value="">—</option>
              {COUNTRIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </Select>
          </Field>
          {CONCEPT_16_ENABLED && <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
            <div className="min-w-0"><div className="text-sm font-semibold text-slate-800">{L('Marketing Services', 'الخدمات التسويقية')}</div><p className="mt-1 text-xs leading-relaxed text-slate-500">{L('Allow authorized accounts to send advertising and publishing posts.', 'السماح للحسابات المصرح لها بإرسال منشورات إعلانية ونشر المحتوى.')}</p></div>
            <button type="button" role="switch" aria-label={L('Marketing Services', 'الخدمات التسويقية')} aria-checked={marketingServices} onClick={() => setMarketingServices(value => !value)} className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-2 text-xs font-semibold text-gate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gate-500">
              <span aria-hidden className={marketingServices ? 'relative h-6 w-10 rounded-full bg-gate-600' : 'relative h-6 w-10 rounded-full bg-slate-300'}><span className={'absolute top-0.5 start-0.5 h-5 w-5 rounded-full bg-light shadow transition-transform ' + (marketingServices ? 'translate-x-4 rtl:-translate-x-4' : '')} /></span>
              {marketingServices ? L('Active', 'نشط') : L('Inactive', 'غير نشط')}
            </button>
          </div>}
          {ent && (
            <div className="rounded-2xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
              {L('Draft saved. Continue to build the structure.', 'تم حفظ المسودة. تابع لبناء الهيكل.')}
            </div>
          )}
        </Card>
      )}

      {step === 2 && <Step3 L={L} lang={lang} entityId={entityId} myStructures={allMyStructures} />}

      {step === 3 && <ProfilesStep L={L} entityId={entityId} profiles={myProfiles} />}

      {step === 4 && (
        <DelegationStep L={L} entityId={entityId} delegations={myDelegations} addDelegation={addDelegation} updateDelegation={updateDelegation} removeDelegation={removeDelegation} />
      )}

      {step === 5 && (
        <Step5 L={L} entityId={entityId} positions={myPositions} addPosition={addPosition} updatePosition={updatePosition} removePosition={removePosition} />
      )}

      {step === 6 && (
        <Step6
          L={L}
          entity={ent}
          virtuals={myVirtuals}
          removeVirtual={removeVirtual}
        />
      )}

      {step === 7 && (
        <AdminStep
          L={L}
          normals={normals}
          setAdminNId={setAdminNId}
          fullName={adminFullName}
          setFullName={setAdminFullName}
          internalCode={adminCode}
          setInternalCode={setAdminCode}
          mobile={adminMobile}
          setMobile={setAdminMobile}
        />
      )}

      {step === 8 && (
        <Card className="p-4 space-y-3">
          <div className="flex items-center gap-2 text-slate-800">
            <CheckCircle2 size={20} className="text-emerald-600" />
            <h3 className="text-sm font-bold">{L('Review & activate', 'مراجعة وتفعيل')}</h3>
          </div>
          <Summary
            L={L}
            label={ent?.commercialName ?? '—'}
            counts={[
              { icon: <Layers size={14} />, n: myStructures.length, text: L('structure nodes', 'عقد الهيكل') },
              { icon: <Shield size={14} />, n: myProfiles.length, text: t('authorization') },
              { icon: <Briefcase size={14} />, n: myPositions.length, text: t('positions') },
              { icon: <Users size={14} />, n: myVirtuals.length, text: L('Virtual Entity', 'الكيان الافتراضي') },
            ]}
          />
          <div className="rounded-2xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
            {L('On activation, an Administrator virtual entity is created for ', 'عند التفعيل، يُنشأ كيان افتراضي "مدير" لـ ')}
            <span className="font-semibold text-slate-800">{normals.find((n) => n.id === adminNId)?.fullName ?? '—'}</span>
            {L(' with full authority, and control is handed over to them.', ' بصلاحية كاملة، وتُسلَّم الإدارة إليه.')}
          </div>
          <Button
            full
            disabled={!entityId || !adminNId}
            onClick={() => {
              if (!entityId || !adminNId) return
              // Auto-create the Administrator position (reusing one the creator already
              // added in step 5) + a full-authority virtual, and link the chosen person.
              const posId = myPositions.find((p) => p.name.trim().toLowerCase() === 'administrator')?.id ?? addPosition(entityId, 'Administrator')
              const permissions: Partial<Record<TransactionKey, PermissionSet>> = {}
              PROFILE_GRANTABLE.forEach((k) => (permissions[k] = { ...FULL }))
              const profId = addProfile({ entityId, name: L('Administrator', 'مدير'), permissions })
              const adminVId = addVirtual({
                entityId,
                positionId: posId,
                positionName: 'Administrator',
                ...(CONCEPT_16_ENABLED ? { entityClass: 'org-admin' as const } : {}),
                structure: {},
                profileIds: [profId],
                delegationSubjects: [],
                delegationLimits: [],
                delegationDisplay: true,
                delegateOthers: true,
                duration: { open: true },
                displayHistory: true,
                location: 'contacts',
                linkedNormalId: adminNId,
              })
              // System message to the new admin with the org internal code.
              sendSystemMessage(
                { kind: 'virtual', virtualId: adminVId },
                [{ kind: 'normal', normalId: adminNId }],
                L('Your administrator account is ready', 'حساب المدير الخاص بك جاهز'),
                L(
                  `You are now the administrator of ${ent?.commercialName ?? ''}. Organization internal code: ${entityCode}.`,
                  `أنت الآن مدير ${ent?.commercialName ?? ''}. كود المؤسسة الداخلي: ${entityCode}.`,
                ),
              )
              // Hand authority to the admin — the creator no longer administers it.
              updateEntity(entityId, { adminNormalId: adminNId, managingDirectorNormalId: adminNId })
              activateEntity(entityId)
              // If I am the administrator, land on the org page (it offers the switch to
              // the new Administrator account); otherwise control has moved to someone else.
              navigate(adminNId === normalId ? `/settings/entity/${entityId}` : '/settings/entities', { replace: true })
            }}
          >
            <CheckCircle2 size={16} /> {t('activate')}
          </Button>
        </Card>
      )}

      {/* nav */}
      <div className="flex items-center gap-3">
        <Button variant="subtle" onClick={goBack} className="flex-1">
          <ArrowLeft size={16} className="rtl:rotate-180" /> {t('back')}
        </Button>
        {step < TOTAL_STEPS && (
          <Button onClick={goNext} className="flex-1" disabled={(step === 1 && !step2Valid) || (step === 7 && !adminNId)}>
            {t('next')} <ArrowRight size={16} className="rtl:rotate-180" />
          </Button>
        )}
      </div>
    </div>
  )
}

// ── Step 1 ────────────────────────────────────────────────────────────────────
/** Internal codes match exactly, or by nationality + sequence (accepts the legacy `20-CAI-…` format too). */
function sameInternalCode(stored: string | undefined, typed: string): boolean {
  const a = (stored ?? '').trim().toLowerCase().replace(/\s+/g, '')
  const b = typed.trim().toLowerCase().replace(/\s+/g, '')
  if (a && a === b) return true
  const pa = parseInternalCode(stored)
  const pb = parseInternalCode(typed.trim())
  return !!pa && !!pb && pa.dial === pb.dial && pa.seq === pb.seq
}

// ── Administrator step ────────────────────────────────────────────────────────
function AdminStep({
  L,
  normals,
  setAdminNId,
  fullName,
  setFullName,
  internalCode,
  setInternalCode,
  mobile,
  setMobile,
}: {
  L: (en: string, ar: string) => string
  normals: import('@/types').NormalCharacter[]
  setAdminNId: (id: string) => void
  fullName: string
  setFullName: (v: string) => void
  internalCode: string
  setInternalCode: (v: string) => void
  mobile: string
  setMobile: (v: string) => void
}) {

  const norm = (s: string) => s.trim().toLowerCase()
  const digits = (s: string) => s.replace(/\D/g, '')
  // The admin is only resolved when ALL THREE fields match the SAME person.
  const matched =
    fullName.trim() && internalCode.trim() && mobile.trim()
      ? normals.find(
          (n) =>
            norm(n.fullName) === norm(fullName) &&
            sameInternalCode(n.internalCode, internalCode) &&
            digits(n.contacts?.mobile ?? '') === digits(mobile),
        )
      : undefined

  useEffect(() => {
    setAdminNId(matched?.id ?? '')
  }, [matched?.id, setAdminNId])

  return (
    <Card className="p-4 space-y-3">
      <div className="flex items-center gap-2 text-slate-800">
        <Shield size={18} className="text-gate-600" />
        <h3 className="text-sm font-bold">{L('Administrator', 'المدير')}</h3>
      </div>
      <p className="text-xs leading-relaxed text-slate-500">
        {L(
          'Identify the natural person who will administer this organization by Full name, Internal code and Mobile — all three must match the same person. On activation they receive a full-authority Administrator account.',
          'حدِّد الشخص الطبيعي الذي سيدير هذه المؤسسة بالاسم الكامل والكود الداخلي والجوال — يجب أن تطابق الثلاثة الشخص نفسه. عند التفعيل يحصل على حساب "مدير" بصلاحية كاملة.',
        )}
      </p>
      <Field label={L('Full name', 'الاسم الكامل')} required>
        <Input value={fullName} onChange={(e) => setFullName(e.target.value)} />
      </Field>
      <Field label={L('Internal code', 'الكود الداخلي')} required>
        <Input dir="ltr" value={internalCode} onChange={(e) => setInternalCode(e.target.value)} />
      </Field>
      <Field label={L('Mobile', 'الجوال')} required>
        <Input dir="ltr" inputMode="tel" value={mobile} onChange={(e) => setMobile(e.target.value)} />
      </Field>
      {fullName.trim() && internalCode.trim() && mobile.trim() && (
        matched ? (
          <div className="rounded-2xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
            {L('Matched', 'تطابق')}: {matched.fullName}
          </div>
        ) : (
          <div className="rounded-2xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">
            {L('No person matches all three fields.', 'لا يوجد شخص يطابق الحقول الثلاثة.')}
          </div>
        )
      )}
    </Card>
  )
}

// ── Step 3 ────────────────────────────────────────────────────────────────────
function Step3({
  L,
  lang,
  entityId,
  myStructures,
}: {
  L: (en: string, ar: string) => string
  lang: 'en' | 'ar'
  entityId: string | null
  myStructures: import('@/types').StructureNode[]
}) {
  if (!entityId) return <NeedDraft L={L} />
  return (
    <div className="space-y-3">
      {STRUCTURE_KINDS.map((kind) => (
        <StructureEditor
          key={kind}
          L={L}
          lang={lang}
          kind={kind}
          entityId={entityId}
          nodes={myStructures.filter((n) => n.kind === kind)}
        />
      ))}
    </div>
  )
}

// ── Profiles step ───────────────────────────────────────────────────────────
function ProfilesStep({
  L,
  entityId,
  profiles,
}: {
  L: (en: string, ar: string) => string
  entityId: string | null
  profiles: import('@/types').Profile[]
}) {
  const [profOpen, setProfOpen] = useState(false)
  const [profEdit, setProfEdit] = useState<import('@/types').Profile | null>(null)
  if (!entityId) return <NeedDraft L={L} />
  return (
    <>
    <Card className="p-4 space-y-3">
      <div className="flex items-center gap-2 text-slate-800">
        <Shield size={18} className="text-gate-600" />
        <h3 className="text-sm font-bold">{L('Authorization Profiles', 'بروفايلات الصلاحيات')}</h3>
      </div>
      <p className="text-xs text-slate-500">
        {L(
          'Create profiles for your virtual entities. Choose actions under Home, Messages, Tools, Settings and Administration.',
          'أنشئ ملفات صلاحيات كياناتك الافتراضية. اختر الإجراءات ضمن الرئيسية والرسائل والأدوات والإعدادات والإدارة.',
        )}
      </p>
      <Button full variant="secondary" onClick={() => { setProfEdit(null); setProfOpen(true) }}>
        <Plus size={14} /> {L('New profile', 'بروفايل جديد')}
      </Button>
      {profiles.length > 0 && (
        <div className="space-y-1.5">
          {profiles.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => { setProfEdit(p); setProfOpen(true) }}
              className="flex w-full items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-start transition hover:bg-slate-100"
            >
              <span className="text-sm font-medium text-slate-700">{p.name}</span>
              <Badge tone="gate">{grantedAuthorizationCount(p)} {L('tx', 'معاملة')}</Badge>
            </button>
          ))}
        </div>
      )}
      {profiles.length === 0 && (
        <p className="text-xs text-amber-600">{L('Add at least one profile — virtual entities need one.', 'أضف بروفايلًا واحدًا على الأقل — الكيانات الافتراضية تحتاجه.')}</p>
      )}
    </Card>
    {/* Rendered outside the Card: a dialog must never live inside a glass card. */}
    <ProfileEditor open={profOpen} onClose={() => setProfOpen(false)} entityId={entityId} profile={profEdit} />
    </>
  )
}

// ── Delegation Object step ────────────────────────────────────────────────────
function DelegationStep({
  L,
  entityId,
  delegations,
  addDelegation,
  updateDelegation,
  removeDelegation,
}: {
  L: (en: string, ar: string) => string
  entityId: string | null
  delegations: import('@/types').DelegationItem[]
  addDelegation: (d: Omit<import('@/types').DelegationItem, 'id'>) => void
  updateDelegation: (id: string, patch: Partial<DelegationItem>) => void
  removeDelegation: (id: string) => void
}) {
  const mayCreate = useStore(state => canManageEntity(state, entityId ?? undefined, 'admin.delegation.create'))
  const mayEdit = useStore(state => canManageEntity(state, entityId ?? undefined, 'admin.delegation.edit'))
  const [subject, setSubject] = useState('')
  const [limit, setLimit] = useState('')
  const [authReq, setAuthReq] = useState('')
  const [delegateOthers, setDelegateOthers] = useState<'no' | 'yes'>('no')
  const [dialog, setDialog] = useState<{ id: string; mode: 'display' | 'edit' | 'delete' } | null>(null)
  const [editSubject, setEditSubject] = useState('')
  const [editLimit, setEditLimit] = useState('')
  const [editCount, setEditCount] = useState('')
  const [editDelegate, setEditDelegate] = useState(false)
  const [editLimitDirty, setEditLimitDirty] = useState(false)
  const [failed, setFailed] = useState(false)
  const selected = delegations.find(item => item.id === dialog?.id)
  const validNumber = (value: string, minimum: number) => !value || /^[0-9]+$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value) >= minimum
  const valid = !CONCEPT_19_ENABLED || validNumber(limit, 0) && validNumber(authReq, 1)
  const editValid = !!editSubject.trim() && validNumber(editLimit, 0) && validNumber(editCount, 1)
  const open = (profile: DelegationItem, mode: 'display' | 'edit' | 'delete') => {
    setDialog({ id: profile.id, mode }); setFailed(false)
    setEditSubject(profile.subject); setEditLimit(profile.limitAmount != null ? String(profile.limitAmount) : '')
    setEditCount(profile.authorizationsRequired != null ? String(profile.authorizationsRequired) : '')
    setEditDelegate(!!profile.delegateOthers); setEditLimitDirty(false)
  }
  useEffect(() => { if (!mayEdit || !selected) setDialog(null) }, [mayEdit, selected?.id])
  if (!entityId) return <NeedDraft L={L} />
  return (
    <Card className="p-4 space-y-3">
      <div className="flex items-center gap-2 text-slate-800">
        <Shield size={18} className="text-gate-600" />
        <h3 className="text-sm font-bold">{L('Delegation Profile', 'ملف التفويض')}</h3>
      </div>
      <p className="text-xs text-slate-500">
        {L('Define delegation profiles (subject + limits) to grant to virtual accounts when linking.', 'عرّف ملفات التفويض (الموضوع + الحدود) لمنحها للحسابات الافتراضية عند الربط.')}
      </p>
      <fieldset disabled={CONCEPT_19_ENABLED && !mayCreate} className="space-y-3 disabled:opacity-60">
      <Field label={L('Subject', 'الموضوع')}>
        <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={L('Approve purchase orders', 'اعتماد أوامر الشراء')} />
      </Field>
      <Field label={L('Max. amount per subject', 'أقصى مبلغ لكل موضوع')} hint={L('numeric', 'رقمي')}>
        <Input inputMode="numeric" dir="ltr" value={limit} onChange={(e) => setLimit(e.target.value.replace(/[^\d]/g, ''))} placeholder="1000000" />
      </Field>
      <Field label={L('Number of authorization required', 'عدد التفويضات المطلوبة')} hint={L('numeric', 'رقمي')}>
        <Input inputMode="numeric" dir="ltr" value={authReq} onChange={(e) => setAuthReq(e.target.value.replace(/[^\d]/g, ''))} placeholder="1" />
      </Field>
      <Field label={L('Delegate others', 'تفويض الآخرين')}>
        <Select value={delegateOthers} onChange={(e) => setDelegateOthers(e.target.value as 'no' | 'yes')}>
          <option value="no">{L('No', 'لا')}</option>
          <option value="yes">{L('Yes', 'نعم')}</option>
        </Select>
      </Field>
      <Button
        size="sm"
        variant="secondary"
        disabled={!subject.trim() || !valid || (CONCEPT_19_ENABLED && !mayCreate)}
        onClick={() => {
          try { addDelegation({
            entityId,
            subject: subject.trim(),
            limit: limit.trim(),
            limitAmount: limit ? Number(limit) : undefined,
            authorizationsRequired: authReq ? Number(authReq) : undefined,
            delegateOthers: delegateOthers === 'yes',
          }) } catch { setFailed(true); return }
          setFailed(false)
          setSubject('')
          setLimit('')
          setAuthReq('')
          setDelegateOthers('no')
        }}
      >
        <Plus size={14} /> {L('Add delegation', 'إضافة تفويض')}
      </Button>
      {!valid && <p role="alert" className="text-xs text-red-600 dark:text-red-400">{L('Use a valid amount and a positive whole authorization count.', 'أدخل مبلغًا صحيحًا وعدد تفويضات صحيحًا موجبًا.')}</p>}
      </fieldset>
      {failed && !dialog && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{L('This profile could not be saved. Please try again.', 'تعذّر حفظ هذا الملف. يرجى المحاولة مرة أخرى.')}</p>}
      {delegations.length > 0 && (
        <div className="space-y-1 pt-1">
          {delegations.map((d) => (
            <div key={d.id} className="min-w-0 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600 [overflow-wrap:anywhere]" data-testid="wizard-delegation-profile">
              <span className="font-medium text-slate-700">{d.subject}</span>
              {(d.limitAmount != null || d.limit) && <span className="text-slate-400"> · {d.limitAmount != null ? d.limitAmount.toLocaleString() : d.limit}</span>}
              {d.authorizationsRequired != null && <span className="text-slate-400"> · {L('auth', 'تفويضات')}: {d.authorizationsRequired}</span>}
              {d.delegateOthers && <span className="text-slate-400"> · {L('delegable', 'قابل للتفويض')}</span>}
              {CONCEPT_19_ENABLED && <div className="mt-2 flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={() => open(d, 'display')}><Eye size={14} />{L('Display', 'عرض')}</Button>
                <Button size="sm" variant="secondary" disabled={!mayEdit} onClick={() => open(d, 'edit')}><Pencil size={14} />{L('Edit', 'تعديل')}</Button>
                <Button size="sm" variant="subtle" disabled={!mayEdit} onClick={() => open(d, 'delete')}><Trash2 size={14} />{L('Delete', 'حذف')}</Button>
              </div>}
            </div>
          ))}
        </div>
      )}
      {CONCEPT_19_ENABLED && selected && dialog && <Sheet open onClose={() => setDialog(null)} title={dialog.mode === 'edit' ? L('Edit delegation profile', 'تعديل ملف التفويض') : dialog.mode === 'delete' ? L('Delete delegation profile', 'حذف ملف التفويض') : L('Delegation profile details', 'تفاصيل ملف التفويض')} footer={dialog.mode !== 'display' ? <div className="flex flex-wrap gap-2">
        <Button variant={dialog.mode === 'delete' ? 'danger' : 'primary'} disabled={!mayEdit || dialog.mode === 'edit' && !editValid} onClick={() => {
          if (!mayEdit || dialog.mode === 'edit' && !editValid) return
          try {
            if (dialog.mode === 'delete') removeDelegation(selected.id)
            else updateDelegation(selected.id, { subject: editSubject.trim(),
              ...(editLimitDirty || selected.limitAmount != null ? { limit: editLimit, limitAmount: editLimit ? Number(editLimit) : undefined } : {}),
              authorizationsRequired: editCount ? Number(editCount) : undefined, delegateOthers: editDelegate })
            setDialog(null); setFailed(false)
          } catch { setFailed(true) }
        }}>{dialog.mode === 'delete' ? L('Delete profile', 'حذف الملف') : L('Save changes', 'حفظ التغييرات')}</Button>
        <Button variant="secondary" onClick={() => setDialog(null)}>{L('Cancel', 'إلغاء')}</Button>
      </div> : undefined}>
        {dialog.mode === 'edit' ? <div className="space-y-3">
          <Field label={L('Subject', 'الموضوع')} required><Input value={editSubject} onChange={event => setEditSubject(event.target.value)} /></Field>
          <Field label={L('Max. amount per subject', 'أقصى مبلغ لكل موضوع')}><Input inputMode="numeric" dir="ltr" value={editLimit} onChange={event => { setEditLimit(event.target.value.replace(/[^0-9]/g, '')); setEditLimitDirty(true) }} /></Field>
          {selected.limitAmount == null && selected.limit && !editLimitDirty && <p className="text-xs text-slate-500 [overflow-wrap:anywhere]">{L('Existing limit:', 'الحد الحالي:')} {selected.limit}</p>}
          <Field label={L('Number of authorization required', 'عدد التفويضات المطلوبة')}><Input inputMode="numeric" dir="ltr" value={editCount} onChange={event => setEditCount(event.target.value.replace(/[^0-9]/g, ''))} /></Field>
          <Field label={L('Delegate others', 'تفويض الآخرين')}><Select value={editDelegate ? 'yes' : 'no'} onChange={event => setEditDelegate(event.target.value === 'yes')}><option value="no">{L('No', 'لا')}</option><option value="yes">{L('Yes', 'نعم')}</option></Select></Field>
          {!editValid && <p className="text-xs text-red-600 dark:text-red-400">{L('Enter a subject, a valid amount and a positive whole authorization count.', 'أدخل موضوعًا ومبلغًا صحيحًا وعدد تفويضات صحيحًا موجبًا.')}</p>}
        </div> : <dl className="space-y-3 [overflow-wrap:anywhere]">
          {[[L('Subject', 'الموضوع'), selected.subject], [L('Max. amount per subject', 'أقصى مبلغ لكل موضوع'), selected.limitAmount != null ? selected.limitAmount.toLocaleString() : selected.limit || '—'], [L('Number of authorization required', 'عدد التفويضات المطلوبة'), selected.authorizationsRequired ?? '—'], [L('Delegate others', 'تفويض الآخرين'), selected.delegateOthers ? L('Yes', 'نعم') : L('No', 'لا')]].map(([label, value]) => <div key={label}><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-1 text-sm font-medium text-slate-800">{value}</dd></div>)}
        </dl>}
        {dialog.mode === 'delete' && <p className="mt-4 text-sm text-slate-600">{L('This removes the profile and its linked delegation assignments from this organization.', 'سيؤدي هذا إلى إزالة الملف وتعيينات التفويض المرتبطة به من هذه المؤسسة.')}</p>}
        {failed && <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">{L('This change could not be saved. Please try again.', 'تعذّر حفظ هذا التغيير. يرجى المحاولة مرة أخرى.')}</p>}
      </Sheet>}
    </Card>
  )
}

// ── Step 5 ────────────────────────────────────────────────────────────────────
function Step5({
  L,
  entityId,
  positions,
  addPosition,
  updatePosition,
  removePosition,
}: {
  L: (en: string, ar: string) => string
  entityId: string | null
  positions: import('@/types').Position[]
  addPosition: (entityId: string, name: string) => string
  updatePosition: (id: string, name: string) => void
  removePosition: (id: string) => void
}) {
  const [name, setName] = useState('')
  const [editId, setEditId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  if (!entityId) return <NeedDraft L={L} />
  return (
    <Card className="p-4 space-y-3">
      <div className="flex items-center gap-2 text-slate-800">
        <Briefcase size={18} className="text-gate-600" />
        <h3 className="text-sm font-bold">{L('Positions', 'الوظائف')}</h3>
      </div>
      <div className="flex items-center gap-2">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.nativeEvent.isComposing || !name.trim()) return
            e.preventDefault()
            if (positions.some((p) => p.name.trim().toLowerCase() === name.trim().toLowerCase())) return
            addPosition(entityId, name.trim())
            setName('')
          }}
          placeholder={L('e.g. CEO', 'مثال: مدير عام')}
        />
        <Button
          size="sm"
          variant="secondary"
          disabled={!name.trim() || positions.some((p) => p.name.trim().toLowerCase() === name.trim().toLowerCase())}
          aria-label={L('Add position', 'إضافة وظيفة')}
          onClick={() => {
            if (!name.trim()) return
            addPosition(entityId, name.trim())
            setName('')
          }}
        >
          <Plus size={14} />
        </Button>
      </div>
      {!!name.trim() && positions.some((p) => p.name.trim().toLowerCase() === name.trim().toLowerCase()) && (
        <p className="text-xs text-amber-600">{L('This position already exists.', 'هذه الوظيفة موجودة بالفعل.')}</p>
      )}
      {positions.length > 0 && (
        <div className="space-y-1.5">
          {positions.map((p) =>
            editId === p.id ? (
              <div key={p.id} className="flex items-center gap-2 rounded-xl bg-slate-50 px-2.5 py-1.5">
                <Input value={editName} onChange={(e) => setEditName(e.target.value)} className="h-8 flex-1 py-0" />
                <Button size="sm" disabled={!editName.trim()} onClick={() => { updatePosition(p.id, editName.trim()); setEditId(null) }}>
                  {L('Save', 'حفظ')}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setEditId(null)}>{L('Cancel', 'إلغاء')}</Button>
              </div>
            ) : (
              <div key={p.id} className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2">
                <Briefcase size={14} className="shrink-0 text-gate-600" />
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-700">{p.name}</span>
                <button onClick={() => { setEditId(p.id); setEditName(p.name) }} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-200 hover:text-gate-600" aria-label={L('Edit', 'تعديل')}>
                  <Pencil size={13} />
                </button>
                <button onClick={() => removePosition(p.id)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-rose-50 hover:text-rose-500" aria-label={L('Delete', 'حذف')}>
                  <Trash2 size={13} />
                </button>
              </div>
            ),
          )}
        </div>
      )}
    </Card>
  )
}

// ── Step 6 ────────────────────────────────────────────────────────────────────
function Step6({
  L,
  entity,
  virtuals,
  removeVirtual,
}: {
  L: (en: string, ar: string) => string
  entity: LegalEntity | undefined
  virtuals: import('@/types').VirtualCharacter[]
  removeVirtual: (id: string) => void
}) {
  const { t } = useLang()
  const [editId, setEditId] = useState<string | null>(null)
  const [displayId, setDisplayId] = useState<string | null>(null)
  if (!entity) return <NeedDraft L={L} />

  return (
    <>
    <Card className="p-4 space-y-3">
      <div className="flex items-center gap-2 text-slate-800">
        <Users size={18} className="text-gate-600" />
        <h3 className="text-sm font-bold">{t('virtualEntity')}</h3>
      </div>

      <VirtualEntityForm entityId={entity.id} />

      {virtuals.length > 0 && (
        <div className="space-y-1.5 border-t border-slate-100 pt-3">
          {virtuals.map((v) => (
            <div key={v.id} className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2">
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold text-slate-700">{v.positionName}</div>
                <div className="truncate font-address text-[10px] text-gate-700" dir="ltr">{unlinkedAddress(v, entity)}</div>
              </div>
              <button onClick={() => setDisplayId(v.id)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-200 hover:text-gate-600" aria-label={t('display')}>
                <Eye size={13} />
              </button>
              <button onClick={() => setEditId(v.id)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-200 hover:text-gate-600" aria-label={t('edit')}>
                <Pencil size={13} />
              </button>
              <button onClick={() => removeVirtual(v.id)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-rose-50 hover:text-rose-500" aria-label={t('delete')}>
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>
      )}
    </Card>

    <Sheet open={!!editId} onClose={() => setEditId(null)} title={t('editVirtualEntity')}>
      {editId && <VirtualEntityForm key={editId} entityId={entity.id} virtualId={editId} onDone={() => setEditId(null)} />}
    </Sheet>
    <Sheet open={!!displayId} onClose={() => setDisplayId(null)} title={t('displayVirtualEntity')}>
      {displayId && <VirtualEntityDetail virtualId={displayId} />}
    </Sheet>
    </>
  )
}

function Summary({
  L,
  label,
  counts,
}: {
  L: (en: string, ar: string) => string
  label: string
  counts: { icon: React.ReactNode; n: number; text: string }[]
}) {
  return (
    <div className="space-y-2">
      <div className="text-sm font-bold text-slate-800">{label}</div>
      <div className="grid grid-cols-2 gap-2">
        {counts.map((c, i) => (
          <div key={i} className="flex items-center gap-2 rounded-2xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
            <span className="text-gate-600">{c.icon}</span>
            <span className="font-bold text-slate-800">{c.n}</span>
            <span className="truncate">{c.text}</span>
          </div>
        ))}
      </div>
      <p className="text-[11px] text-slate-400">
        {L('Activating verifies the organization and grants the managing director full authority.', 'التفعيل يوثّق المؤسسة ويمنح المدير المسؤول صلاحية كاملة.')}
      </p>
    </div>
  )
}

function NeedDraft({ L }: { L: (en: string, ar: string) => string }) {
  return (
    <Card className="p-4">
      <p className="text-xs text-slate-500">
        {L('Complete the master-data step and continue to save a draft first.', 'أكمل خطوة البيانات الأساسية وتابع لحفظ مسودة أولًا.')}
      </p>
    </Card>
  )
}
