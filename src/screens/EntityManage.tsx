import { useState } from 'react'
import { CONCEPT_19_ENABLED } from '@/lib/concept19'
import { activeLinkStructures } from '@/lib/linkAccountData'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Ban,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  Eye,
  Layers,
  Link2,
  List,
  Network,
  Pencil,
  Plus,
  Search,
  Shield,
  Trash2,
  Unlink,
  Users,
  UsersRound,
} from 'lucide-react'
import { useStore } from '@/store'
import { CONCEPT_16_ENABLED } from '@/lib/concept16'
import { CONCEPT_17_ENABLED } from '@/lib/concept17'
import { communicationAreaCode } from '@/lib/internalCodes'
import { useLang, bl } from '@/i18n'
import {
  ORG_TYPE_LABELS,
  LEGAL_TYPE_LABELS,
  STRUCTURE_LABELS,
  INDUSTRY_LABELS,
  txLabel,
} from '@/data/reference'
import { STRUCTURE_ROOT_CODE } from '@/types'
import type { Ability } from '@/store'
import type { ActorRef, Profile, StructureKind, StructureNode, TransactionKey, VirtualCharacter } from '@/types'
import { useResolveActor } from '@/components/identity'
import { EntityVerificationBadge } from '@/components/VerificationBadge'
import { mergedPermission, personalAddress } from '@/lib/identity'
import { canManageEntity } from '@/lib/authorization'
import { assignedDelegations } from '@/lib/delegationShares'
import { grantedAuthorizationCount } from '@/data/authorization'
import { OrgChart } from '@/components/OrgChart'
import { StructureEditor } from '@/components/StructureEditor'
import { ProfileEditor } from '@/components/ProfileEditor'
import { VirtualEntityForm, VirtualEntityDetail } from '@/components/VirtualEntityForm'
import { GroupFormSheet } from '@/components/GroupForm'
import {
  Avatar,
  Badge,
  Button,
  Card,
  Chip,
  cx,
  EmptyState,
  Field,
  Input,
  Modal,
  Row,
  Select,
  Sheet,
} from '@/ui/primitives'
import type { Group } from '@/types'

type Tab = 'structures' | 'profiles' | 'positions' | 'virtuals' | 'delegations' | 'marketing' | 'identity'
const STRUCTURE_KINDS = Object.keys(STRUCTURE_LABELS) as StructureKind[]
const ABILITIES: Ability[] = ['create', 'change', 'display', 'delete']
const TAB_PERMISSIONS: Record<Tab, TransactionKey[]> = {
  structures: ['admin.structure.create', 'admin.structure.display', 'admin.structure.edit'],
  profiles: ['admin.profile.create', 'admin.profile.display', 'admin.profile.edit'],
  positions: ['admin.position.create', 'admin.position.display', 'admin.position.edit'],
  virtuals: ['admin.createVirtualAccount', 'admin.virtual.display', 'admin.virtual.edit', 'admin.virtual.block', 'admin.account.unlink', 'admin.account.block', 'admin.account.delegation.edit', 'admin.account.delegation.delete'],
  delegations: ['admin.delegation.create', 'admin.delegation.edit'],
  marketing: ['admin.marketingServices.edit'],
  identity: ['admin.organization.display'],
}
const MANAGEMENT_PERMISSIONS: TransactionKey[] = ['admin.organization.display', ...Object.entries(TAB_PERMISSIONS).filter(([key]) => key !== 'marketing' || CONCEPT_16_ENABLED).flatMap(([, keys]) => keys)]

export function EntityManage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { t, lang, isRtl } = useLang()
  const L = (en: string, ar: string) => (isRtl ? ar : en)

  const entity = useStore((s) => s.entity)
  const active = useStore((s) => s.active)
  const virtual = useStore((s) => s.virtual)
  const can = useStore((s) => s.can)
  const activateEntity = useStore((s) => s.activateEntity)
  const verifyEntity = useStore((s) => s.verifyEntity)
  const [checking, setChecking] = useState(false)
  const structures = useStore((s) => s.structures)
  const profiles = useStore((s) => s.profiles)
  const positions = useStore((s) => s.positions)
  const virtuals = useStore((s) => s.virtuals)
  const delegations = useStore((s) => s.delegations)
  const groups = useStore((s) => s.groups)
  const normals = useStore((s) => s.normals)
  const communicationAreas = useStore((s) => s.communicationAreas)
  const normalId = useStore((s) => s.normalId)
  const setActive = useStore((s) => s.setActive)

  const addStructureNode = useStore((s) => s.addStructureNode)
  const removeStructureNode = useStore((s) => s.removeStructureNode)
  const addPosition = useStore((s) => s.addPosition)
  const updatePosition = useStore((s) => s.updatePosition)
  const addDelegation = useStore((s) => s.addDelegation)
  const updateDelegation = useStore((s) => s.updateDelegation)
  const createLinkRequest = useStore((s) => s.createLinkRequest)
  const linkVirtual = useStore((s) => s.linkVirtual)
  const unlinkVirtual = useStore((s) => s.unlinkVirtual)
  const blockVirtual = useStore((s) => s.blockVirtual)
  const removeGroup = useStore((s) => s.removeGroup)
  const sendSystemMessage = useStore((s) => s.sendSystemMessage)

  const [tab, setTab] = useState<Tab>('structures')
  const [profOpen, setProfOpen] = useState(false)
  const [profEdit, setProfEdit] = useState<Profile | null>(null)
  const [profileQuery, setProfileQuery] = useState('')
  const [positionQuery, setPositionQuery] = useState('')
  const [virtualQuery, setVirtualQuery] = useState('')
  const [linkTarget, setLinkTarget] = useState<VirtualCharacter | null>(null)
  const [virtualAddOpen, setVirtualAddOpen] = useState(false)
  const [virtualEditId, setVirtualEditId] = useState<string | null>(null)
  const [virtualDisplayId, setVirtualDisplayId] = useState<string | null>(null)
  const [structView, setStructView] = useState<'list' | 'chart' | 'childnode'>('list')
  const [chartKind, setChartKind] = useState<StructureKind>('corporate')

  const ent = id ? entity(id) : undefined

  if (!ent || !id) {
    return (
      <div className="p-4 space-y-4 pb-8">
        <EmptyState icon={<Building2 size={40} />} title={L('Organization not found', 'المؤسسة غير موجودة')} />
        <Button full variant="subtle" onClick={() => navigate('/settings/entities')}>
          <ArrowLeft size={16} className="rtl:rotate-180" /> {t('myEntities')}
        </Button>
      </div>
    )
  }

  const entStructures = structures.filter((n) => n.entityId === id)
  const entProfiles = profiles.filter((p) => p.entityId === id)
  const entPositions = positions.filter((p) => p.entityId === id)
  const entVirtuals = virtuals.filter((v) => v.entityId === id)
  const entDelegations = delegations.filter((d) => d.entityId === id)

  // Org master data is managed by an authorized VIRTUAL account only — the
  // Administrator virtual, or any virtual of this entity whose profile grants
  // admin rights. The personal account (even the admin person) must switch.
  const activeVirtual = active?.kind === 'virtual' ? virtual(active.virtualId) : undefined
  const canManage = !!activeVirtual && MANAGEMENT_PERMISSIONS.some(key => canManageEntity(useStore.getState(), id, key))

  // The signed-in person's own accounts that CAN manage this org — offered as a
  // one-tap switch instead of a dead end (e.g. right after activating a new org).
  const managerAccounts = !canManage && normalId
    ? entVirtuals.filter((v) => {
        if (v.status !== 'active') return false
        const link = v.links?.find(l => l.normalId === normalId)
        const mine = link ? link.status === 'active' : v.linkedNormalId === normalId
        if (!mine) return false
        const grants = profiles.filter(p => v.profileIds.includes(p.id))
        return MANAGEMENT_PERMISSIONS.some(key => mergedPermission(grants, key).create)
      })
    : []

  if (!canManage) {
    return (
      <div className="p-4 space-y-4 pb-8">
        <button onClick={() => navigate('/settings/entities')} className="inline-flex items-center gap-1 text-xs font-medium text-gate-600">
          <ArrowLeft size={14} className="rtl:rotate-180" /> {t('myEntities')}
        </button>
        <EmptyState
          icon={<Shield size={40} />}
          title={L('Switch to this organization’s account', 'بدّل إلى حساب هذه المؤسسة')}
        />
        <p className="text-center text-sm text-slate-500">
          {L(
            `To view or manage ${ent.commercialName}, switch to its Administrator account (or an authorized virtual account). A personal account can’t manage an organization’s master data.`,
            `لعرض أو إدارة ${ent.commercialName}، بدّل إلى حساب المدير (أو حساب افتراضي مُصرَّح له). لا يمكن للحساب الشخصي إدارة البيانات الأساسية للمؤسسة.`,
          )}
        </p>
        {managerAccounts.length > 0 && (
          <div className="mx-auto flex max-w-sm flex-col gap-2">
            {managerAccounts.map((v) => (
              <Button key={v.id} full onClick={() => setActive({ kind: 'virtual', virtualId: v.id })}>
                <Shield size={16} /> {L(`Switch to ${v.positionName}`, `التبديل إلى ${v.positionName === 'Administrator' ? 'المدير' : v.positionName}`)}
              </Button>
            ))}
          </div>
        )}
      </div>
    )
  }

  // Entity-level block/unblock → notify every active-linked person (no-reply).
  const handleBlockEntity = (v: VirtualCharacter) => {
    if (!canManageEntity(useStore.getState(), v.entityId, 'admin.virtual.block')) return
    const willBlock = v.status !== 'blocked'
    const recipients = (v.links ?? [])
      .filter((l) => l.status === 'active')
      .map((l) => ({ kind: 'normal', normalId: l.normalId }) as ActorRef)
    if (active && recipients.length) {
      sendSystemMessage(
        active as ActorRef,
        recipients,
        willBlock ? L('Virtual entity blocked', 'تم حظر الكيان الافتراضي') : L('Virtual entity unblocked', 'تم إلغاء حظر الكيان الافتراضي'),
        willBlock
          ? L(`The position "${v.positionName}" at ${ent.commercialName} has been blocked. This is an automated no-reply notice.`, `تم حظر المنصب "${v.positionName}" في ${ent.commercialName}. هذا إشعار آلي بلا رد.`)
          : L(`The position "${v.positionName}" at ${ent.commercialName} has been unblocked.`, `تم إلغاء حظر المنصب "${v.positionName}" في ${ent.commercialName}.`),
      )
    }
    blockVirtual(v.id, willBlock)
  }

  const tabs = ([
    { key: 'structures', label: t('communicationStructure'), n: entStructures.filter((n) => n.level > 0).length },
    { key: 'profiles', label: t('authorization'), n: entProfiles.length },
    { key: 'positions', label: t('positions'), n: entPositions.length },
    { key: 'virtuals', label: L('Virtual Entity', 'الكيان الافتراضي'), n: entVirtuals.length },
    { key: 'delegations', label: L('Delegations', 'التفويضات'), n: entDelegations.length },
    ...(CONCEPT_16_ENABLED ? [{ key: 'marketing', label: L('Marketing Services', 'الخدمات التسويقية') }] : []),
    ...(CONCEPT_17_ENABLED ? [{ key: 'identity', label: L('Organization identity', 'هوية المؤسسة') }] : []),
  ] as { key: Tab; label: string; n?: number }[]).filter(item => item.key === 'marketing' || item.key === 'identity' || TAB_PERMISSIONS[item.key].some(key => can(key)))
  const visibleTab = tabs.some(item => item.key === tab) ? tab : tabs[0]?.key

  return (
    <div className="p-4 space-y-4 pb-8">
      <button onClick={() => navigate('/settings/entities')} className="inline-flex items-center gap-1 text-xs font-medium text-gate-600">
        <ArrowLeft size={14} className="rtl:rotate-180" /> {t('myEntities')}
      </button>

      {/* header */}
      <Card className="p-4">
        <div className="flex items-center gap-3">
          <Avatar name={ent.commercialName} color={ent.logoColor} size={48} square icon={<Building2 size={22} />} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-base font-bold text-slate-800">{ent.commercialName}</div>
            <div className="truncate font-mono text-[11px] text-gate-700" dir="ltr">
              {ent.domain}.{ent.orgType}.{ent.legalEntityType}
            </div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <Badge tone={ent.status === 'active' ? 'green' : 'amber'}>
            {ent.status === 'active' ? t('entityStatusActive') : ent.status === 'pending' ? t('entityStatusPending') : t('entityStatusDraft')}
          </Badge>
          <EntityVerificationBadge entity={ent} />
          <Badge tone="gate">{bl(ORG_TYPE_LABELS[ent.orgType], lang)}</Badge>
          <Badge tone="slate">{bl(LEGAL_TYPE_LABELS[ent.legalEntityType], lang)}</Badge>
          <Badge tone="teal">{bl(INDUSTRY_LABELS[ent.mainIndustry], lang)}</Badge>
        </div>
        {ent.verification?.status !== 'verified' && (
          <Button
            full
            className="mt-3"
            disabled={checking}
            onClick={() => {
              setChecking(true)
              const authority = ent.orgType === 'Gov' ? 'ETA' : 'GAFI'
              setTimeout(() => {
                verifyEntity(id, authority)
                setChecking(false)
              }, 1400)
            }}
          >
            <CheckCircle2 size={16} /> {checking ? t('registryChecking') : t('runRegistryCheck')}
          </Button>
        )}
        {ent.status !== 'active' && ent.verification?.status !== 'verified' && (
          <Button full variant="secondary" className="mt-2" onClick={() => activateEntity(id)}>
            {t('activate')}
          </Button>
        )}
      </Card>

      {/* tab bar */}
      <div className="classic-entity-tabs">
        {tabs.map((tb) => (
          <Chip key={tb.key} active={visibleTab === tb.key} onClick={() => setTab(tb.key)}>
            {tb.label}{tb.n != null && <> · {tb.n}</>}
          </Chip>
        ))}
      </div>

      {visibleTab === 'identity' && CONCEPT_17_ENABLED && <Card className="p-4 sm:p-5" >
        <section aria-label={L('Organization identity', 'هوية المؤسسة')} className="space-y-5">
          <div><h2 className="text-base font-semibold text-slate-800">{L('Organization identity', 'هوية المؤسسة')}</h2><p className="mt-1 text-xs leading-relaxed text-slate-500">{L('Permanent reference information. These identifiers cannot be changed or deleted.', 'بيانات مرجعية ثابتة. لا يمكن تغيير هذه المعرّفات أو حذفها.')}</p></div>
          <dl className="grid min-w-0 gap-4 sm:grid-cols-2">
            <div className="min-w-0"><dt className="text-xs text-slate-500">{L('Organization description', 'وصف المؤسسة')}</dt><dd className="mt-1 break-words text-sm font-medium text-slate-800">{ent.formalName || ent.commercialName}</dd>{ent.formalName && ent.formalName !== ent.commercialName && <dd className="mt-1 break-words text-xs text-slate-500">{ent.commercialName}</dd>}</div>
            <div className="min-w-0"><dt className="text-xs text-slate-500">{L('Organization internal code', 'الكود الداخلي للمؤسسة')}</dt><dd dir="ltr" className="mt-1 break-all font-mono text-sm font-semibold text-slate-800" data-testid="organization-internal-code">{ent.entityCode || '—'}</dd></div>
            <div className="min-w-0"><dt className="text-xs text-slate-500">{L('Communication area description', 'وصف منطقة التواصل')}</dt><dd className="mt-1 break-words text-sm font-medium text-slate-800">{communicationAreas.find(area => area.id === ent.communicationAreaId)?.name || L('No communication area assigned', 'لم يتم تعيين منطقة تواصل')}</dd></div>
            <div className="min-w-0"><dt className="text-xs text-slate-500">{L('Communication area internal code', 'الكود الداخلي لمنطقة التواصل')}</dt><dd dir="ltr" className="mt-1 break-all font-mono text-sm font-semibold text-slate-800" data-testid="organization-area-code">{(() => { const area = communicationAreas.find(item => item.id === ent.communicationAreaId); return area ? communicationAreaCode(area, communicationAreas) : '—' })()}</dd></div>
          </dl>
        </section>
      </Card>}

      {visibleTab === 'structures' && (
        <div className="space-y-3">
          {/* view toggle */}
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-2xl bg-slate-100 p-1">
              <button
                onClick={() => setStructView('list')}
                className={cx(
                  'inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gate-400',
                  structView === 'list' ? 'bg-white text-gate-700 shadow-sm' : 'text-slate-500 hover:text-slate-700',
                )}
              >
                <List size={14} /> {L('List', 'قائمة')}
              </button>
              <button
                onClick={() => setStructView('chart')}
                className={cx(
                  'inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gate-400',
                  structView === 'chart' ? 'bg-white text-gate-700 shadow-sm' : 'text-slate-500 hover:text-slate-700',
                )}
              >
                <Network size={14} /> {L('Org chart', 'مخطط تنظيمي')}
              </button>
              <button
                onClick={() => setStructView('childnode')}
                className={cx(
                  'inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gate-400',
                  structView === 'childnode' ? 'bg-white text-gate-700 shadow-sm' : 'text-slate-500 hover:text-slate-700',
                )}
              >
                <Network size={14} /> {L('Child node', 'العقدة الفرعية')}
              </button>
            </div>
          </div>

          {structView === 'list' && (
            <div className="grid grid-cols-1 gap-3 xl:grid-cols-2 [&>*]:self-start">
              {STRUCTURE_KINDS.map((kind) => (
                <StructureEditor
                  key={kind}
                  L={L}
                  lang={lang}
                  kind={kind}
                  entityId={id}
                  nodes={entStructures.filter((n) => n.kind === kind)}
                  canDelete={false}
                />
              ))}
            </div>
          )}

          {structView === 'chart' && (
            <div className="space-y-3">
              {/* kind selector */}
              <div className="classic-entity-tabs">
                {STRUCTURE_KINDS.map((kind) => (
                  <Chip key={kind} active={chartKind === kind} onClick={() => setChartKind(kind)}>
                    {bl(STRUCTURE_LABELS[kind], lang)}
                  </Chip>
                ))}
              </div>
              <OrgChart
                key={chartKind}
                entityId={id}
                kind={chartKind}
                nodes={entStructures.filter((n) => n.kind === chartKind)}
                L={L}
                rootLabel={bl(STRUCTURE_LABELS[chartKind], lang)}
                canDelete={false}
              />
            </div>
          )}

          {structView === 'childnode' && (
            <div className="space-y-3">
              {STRUCTURE_KINDS.map((kind) => {
                const nodes = entStructures.filter((n) => n.kind === kind)
                if (!nodes.length) return null
                return (
                  <Card key={kind} className="space-y-2 p-3">
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">{bl(STRUCTURE_LABELS[kind], lang)}</div>
                    {nodes.map((node) => {
                      const inNode = entVirtuals.filter((v) => CONCEPT_19_ENABLED
                        ? activeLinkStructures(v).some(link => link.structure[kind] === node.id)
                        : v.structure?.[kind] === node.id)
                      return (
                        <div key={node.id} className="rounded-xl bg-slate-50 px-3 py-2">
                          <div className="text-sm font-medium text-slate-700">{node.name}</div>
                          {inNode.length === 0 ? (
                            <div className="text-[11px] text-slate-400">{L('No virtual entities', 'لا توجد كيانات افتراضية')}</div>
                          ) : (
                            <ul className="mt-1 space-y-0.5">
                              {inNode.map((v) => (
                                <li key={v.id} className="text-[12px] text-slate-600">
                                  · {v.positionName}
                                  {!v.linkedNormalId && <span className="text-slate-400"> ({L('unlinked', 'غير مرتبط')})</span>}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )
                    })}
                  </Card>
                )
              })}
            </div>
          )}
        </div>
      )}

      {visibleTab === 'profiles' && (
        <div className="space-y-2">
          <Button full disabled={!can('admin.profile.create')} variant={entProfiles.length === 0 ? 'primary' : 'secondary'} onClick={() => { setProfEdit(null); setProfOpen(true) }}>
            <Plus size={16} /> {L('New profile', 'بروفايل جديد')}
          </Button>
          <SearchBox value={profileQuery} onChange={setProfileQuery} placeholder={L('Search profiles…', 'ابحث في البروفايلات…')} />
          {entProfiles.filter((p) => p.name.toLowerCase().includes(profileQuery.trim().toLowerCase())).length === 0 ? (
            <EmptyState icon={<Shield size={36} />} title={t('empty')} />
          ) : (
            <div className="space-y-2">
              {entProfiles
                .filter((p) => p.name.toLowerCase().includes(profileQuery.trim().toLowerCase()))
                .map((p) => (
                  <Card key={p.id} onClick={() => { setProfEdit(p); setProfOpen(true) }} className="px-1">
                    <Row
                      leading={<Avatar name={p.name} color="#4f46e5" size={38} square icon={<Shield size={16} />} />}
                      title={p.name}
                      subtitle={`${grantedAuthorizationCount(p)} ${L('transactions granted', 'معاملة ممنوحة')}`}
                      trailing={<Badge tone="gate">{grantedAuthorizationCount(p)}</Badge>}
                    />
                  </Card>
                ))}
            </div>
          )}
        </div>
      )}

      {visibleTab === 'positions' && (
        <PositionsTab L={L} entityId={id} positions={entPositions} addPosition={addPosition} updatePosition={updatePosition} query={positionQuery} setQuery={setPositionQuery} />
      )}

      {visibleTab === 'virtuals' && (
        <div className="space-y-2">
          <Button full disabled={!can('admin.createVirtualAccount')} variant={entVirtuals.length === 0 ? 'primary' : 'secondary'} onClick={() => setVirtualAddOpen(true)}>
            <Plus size={16} /> {t('addVirtualEntity')}
          </Button>
          <SearchBox value={virtualQuery} onChange={setVirtualQuery} placeholder={L('Search virtual entities…', 'ابحث في الكيانات…')} />
          {entVirtuals.filter((v) => v.positionName.toLowerCase().includes(virtualQuery.trim().toLowerCase())).length === 0 ? (
            <EmptyState icon={<Users size={36} />} title={t('empty')} />
          ) : (
            <div className="space-y-2">
              {(() => {
                // Admin entity lock: the Administrator virtual linked to the MD/admin
                // person is not subject to display/edit/block — UNLESS another admin
                // is still active, in which case it becomes manageable.
                const isAdminV = (x: VirtualCharacter) =>
                  x.positionName === 'Administrator' && !!x.linkedNormalId &&
                  (x.linkedNormalId === ent.managingDirectorNormalId || x.linkedNormalId === ent.adminNormalId)
                const otherActiveAdmin = (v: VirtualCharacter) =>
                  entVirtuals.some((x) => x.id !== v.id && isAdminV(x) && x.status === 'active')
                return entVirtuals
                  .filter((v) => v.positionName.toLowerCase().includes(virtualQuery.trim().toLowerCase()))
                  .map((v) => (
                    <VirtualRow
                      key={v.id}
                      L={L}
                      t={t}
                      v={v}
                      normals={normals}
                      onBlock={() => handleBlockEntity(v)}
                      onEdit={() => setVirtualEditId(v.id)}
                      onDisplay={() => setVirtualDisplayId(v.id)}
                      locked={isAdminV(v) && !otherActiveAdmin(v)}
                      adminVirtual={isAdminV(v)}
                    />
                  ))
              })()}
            </div>
          )}
        </div>
      )}

      {visibleTab === 'delegations' && (
        <DelegationsTab L={L} entityId={id} delegations={entDelegations} addDelegation={addDelegation} updateDelegation={updateDelegation} />
      )}

      {CONCEPT_16_ENABLED && visibleTab === 'marketing' && <MarketingServicesTab entityId={id} />}

      {/* profile create / edit */}
      <ProfileEditor open={profOpen} onClose={() => setProfOpen(false)} entityId={id} profile={profEdit} readOnly={!!profEdit && !can('admin.profile.edit')} />

      {/* virtual entity add / edit / display */}
      <Sheet open={virtualAddOpen} onClose={() => setVirtualAddOpen(false)} title={t('addVirtualEntity')}>
        <VirtualEntityForm entityId={id} onDone={() => setVirtualAddOpen(false)} />
      </Sheet>
      <Sheet open={!!virtualEditId} onClose={() => setVirtualEditId(null)} title={t('editVirtualEntity')}>
        {virtualEditId && <VirtualEntityForm entityId={id} virtualId={virtualEditId} onDone={() => setVirtualEditId(null)} />}
      </Sheet>
      <Sheet open={!!virtualDisplayId} onClose={() => setVirtualDisplayId(null)} title={t('displayVirtualEntity')}>
        {virtualDisplayId && <VirtualEntityDetail virtualId={virtualDisplayId} />}
      </Sheet>

      {/* link sheet */}
      <Sheet open={!!linkTarget} onClose={() => setLinkTarget(null)} title={L('Link position', 'ربط الوظيفة')}>
        {linkTarget && (
          <div className="space-y-2 pt-1">
            <p className="text-xs text-slate-500">
              {L('Choose a person to host', 'اختر شخصًا ليستضيف')} <span className="font-semibold">{linkTarget.positionName}</span>.
            </p>
            {normals.map((n) => (
              <Card key={n.id} className="px-1">
                <Row
                  leading={<Avatar name={n.fullName} color={n.avatarColor} size={38} />}
                  title={n.fullName}
                  subtitle={n.city}
                  trailing={
                    <div className="flex gap-1.5">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          createLinkRequest(id, linkTarget.id, n.id)
                          setLinkTarget(null)
                        }}
                      >
                        {t('linkRequest')}
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => {
                          linkVirtual(linkTarget.id, n.id)
                          setLinkTarget(null)
                        }}
                      >
                        {t('link')}
                      </Button>
                    </div>
                  }
                />
              </Card>
            ))}
          </div>
        )}
      </Sheet>
    </div>
  )
}

// ── Structure card with add/remove ──────────────────────────────────────────────
function MarketingServicesTab({ entityId }: { entityId: string }) {
  const { isRtl } = useLang()
  const L = (en: string, ar: string) => isRtl ? ar : en
  const enabled = useStore(state => state.entity(entityId)?.marketingServices === true)
  const canEdit = useStore(state => CONCEPT_16_ENABLED && canManageEntity(state, entityId, 'admin.marketingServices.edit'))
  const [error, setError] = useState('')
  const toggle = () => {
    const state = useStore.getState()
    if (!CONCEPT_16_ENABLED || !canManageEntity(state, entityId, 'admin.marketingServices.edit')) return
    try {
      state.updateEntity(entityId, { marketingServices: state.entity(entityId)?.marketingServices !== true })
      setError('')
    } catch { setError(L('This setting could not be saved. Please try again.', 'تعذر حفظ هذا الإعداد. يرجى المحاولة مرة أخرى.')) }
  }
  return <Card className="space-y-4 p-4">
    <div><h3 className="text-sm font-bold text-slate-800">{L('Marketing Services', 'الخدمات التسويقية')}</h3><p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-500">{L('Allow authorized virtual accounts to send advertising and publishing posts for this organization.', 'السماح للحسابات الافتراضية المصرح لها بإرسال منشورات إعلانية ونشر المحتوى لهذه المؤسسة.')}</p></div>
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
      <span className="text-sm font-semibold text-slate-700">{enabled ? L('Active', 'نشط') : L('Inactive', 'غير نشط')}</span>
      <button type="button" role="switch" aria-label={L('Marketing Services', 'الخدمات التسويقية')} aria-checked={enabled} disabled={!canEdit} onClick={toggle} className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg px-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gate-500 disabled:cursor-not-allowed disabled:opacity-50">
        <span aria-hidden className={enabled ? 'relative h-6 w-10 rounded-full bg-gate-600' : 'relative h-6 w-10 rounded-full bg-slate-300'}><span className={'absolute top-0.5 start-0.5 h-5 w-5 rounded-full bg-light shadow transition-transform ' + (enabled ? 'translate-x-4 rtl:-translate-x-4' : '')} /></span>
      </button>
    </div>
    {!canEdit && <p className="text-xs leading-relaxed text-slate-500">{L('Only an authorized organization administrator can change this setting.', 'يمكن لمسؤول المؤسسة المصرح له فقط تغيير هذا الإعداد.')}</p>}
    {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
  </Card>
}

function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative">
      <Search size={16} className="pointer-events-none absolute inset-y-0 start-3 my-auto text-slate-400" />
      <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="ps-9" />
    </div>
  )
}

function PositionsTab({
  L,
  entityId,
  positions,
  addPosition,
  updatePosition,
  query,
  setQuery,
}: {
  L: (en: string, ar: string) => string
  entityId: string
  positions: import('@/types').Position[]
  addPosition: (entityId: string, name: string) => string
  updatePosition: (id: string, name: string) => void
  query: string
  setQuery: (v: string) => void
}) {
  const mayCreate = useStore(s => canManageEntity(s, entityId, 'admin.position.create'))
  const mayEdit = useStore(s => canManageEntity(s, entityId, 'admin.position.edit'))
  const [name, setName] = useState('')
  const [editId, setEditId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const shown = positions.filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()))
  return (
    <Card className="p-4 space-y-3">
      <div className="flex items-center gap-2">
        <Input disabled={!mayCreate} value={name} onChange={(e) => setName(e.target.value)} placeholder={L('New position…', 'وظيفة جديدة…')} />
        <Button
          size="sm"
          variant="secondary"
          disabled={!mayCreate}
          onClick={() => {
            if (!name.trim()) return
            addPosition(entityId, name.trim())
            setName('')
          }}
        >
          <Plus size={14} />
        </Button>
      </div>
      <SearchBox value={query} onChange={setQuery} placeholder={L('Search positions…', 'ابحث في الوظائف…')} />
      {shown.length === 0 ? (
        <EmptyState icon={<Briefcase size={32} />} title={L('No positions', 'لا توجد وظائف')} />
      ) : (
        <div className="space-y-1.5">
          {shown.map((p) =>
            editId === p.id ? (
              <div key={p.id} className="flex items-center gap-2 rounded-xl bg-slate-50 px-2.5 py-2">
                <Input value={editName} onChange={(e) => setEditName(e.target.value)} className="flex-1" />
                <Button
                  size="sm"
                  disabled={!editName.trim()}
                  onClick={() => {
                    updatePosition(p.id, editName.trim())
                    setEditId(null)
                  }}
                >
                  {L('Save', 'حفظ')}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setEditId(null)}>{L('Cancel', 'إلغاء')}</Button>
              </div>
            ) : (
              <div key={p.id} className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2">
                <Briefcase size={14} className="text-gate-600" />
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-700">{p.name}</span>
                <button
                  disabled={!mayEdit}
                  onClick={() => { setEditId(p.id); setEditName(p.name) }}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-200 hover:text-gate-600"
                  aria-label={L('Edit', 'تعديل')}
                >
                  <Pencil size={13} />
                </button>
              </div>
            ),
          )}
        </div>
      )}
    </Card>
  )
}

function DelegationsTab({
  L,
  entityId,
  delegations,
  addDelegation,
  updateDelegation,
}: {
  L: (en: string, ar: string) => string
  entityId: string
  delegations: import('@/types').DelegationItem[]
  addDelegation: (d: Omit<import('@/types').DelegationItem, 'id'>) => void
  updateDelegation: (id: string, patch: Partial<import('@/types').DelegationItem>) => void
}) {
  const mayCreate = useStore(s => canManageEntity(s, entityId, 'admin.delegation.create'))
  const mayEdit = useStore(s => canManageEntity(s, entityId, 'admin.delegation.edit'))
  const [subject, setSubject] = useState('')
  const [limit, setLimit] = useState('')
  const [authReq, setAuthReq] = useState('')
  const [delegateOthers, setDelegateOthers] = useState<'no' | 'yes'>('no')
  const [editId, setEditId] = useState<string | null>(null)
  const [editSubject, setEditSubject] = useState('')
  const [editLimit, setEditLimit] = useState('')
  const [editAuthReq, setEditAuthReq] = useState('')
  const [editDelegateOthers, setEditDelegateOthers] = useState<'no' | 'yes'>('no')
  return (
    <Card className="p-4 space-y-3">
      <fieldset disabled={!mayCreate} className="space-y-3 disabled:opacity-60">
      <Field label={L('Subject', 'الموضوع')}>
        <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
      </Field>
      <Field label={L('Max. amount per subject', 'أقصى مبلغ لكل موضوع')} hint={L('numeric', 'رقمي')}>
        <Input inputMode="numeric" dir="ltr" value={limit} onChange={(e) => setLimit(e.target.value.replace(/[^\d]/g, ''))} />
      </Field>
      <Field label={L('Number of authorization required', 'عدد التفويضات المطلوبة')} hint={L('numeric', 'رقمي')}>
        <Input inputMode="numeric" dir="ltr" value={authReq} onChange={(e) => setAuthReq(e.target.value.replace(/[^\d]/g, ''))} />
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
        disabled={!mayCreate || !subject.trim()}
        onClick={() => {
          if (!mayCreate || !subject.trim()) return
          addDelegation({
            entityId,
            subject: subject.trim(),
            limit: limit.trim(),
            limitAmount: limit ? Number(limit) : undefined,
            authorizationsRequired: authReq ? Number(authReq) : undefined,
            delegateOthers: delegateOthers === 'yes',
          })
          setSubject('')
          setLimit('')
          setAuthReq('')
          setDelegateOthers('no')
        }}
      >
        <Plus size={14} /> {L('Add', 'إضافة')}
      </Button>
      </fieldset>
      {delegations.length > 0 && (
        <div className="space-y-1.5">
          {delegations.map((d) =>
            editId === d.id ? (
              <fieldset key={d.id} disabled={!mayEdit} className="space-y-2 rounded-xl bg-slate-50 p-2.5 disabled:opacity-60">
                <Input value={editSubject} onChange={(e) => setEditSubject(e.target.value)} placeholder={L('Subject', 'الموضوع')} />
                <Input inputMode="numeric" dir="ltr" value={editLimit} onChange={(e) => setEditLimit(e.target.value.replace(/[^\d]/g, ''))} placeholder={L('Max. amount', 'أقصى مبلغ')} />
                <Input inputMode="numeric" dir="ltr" value={editAuthReq} onChange={(e) => setEditAuthReq(e.target.value.replace(/[^\d]/g, ''))} placeholder={L('Number of authorization required', 'عدد التفويضات المطلوبة')} />
                <Select value={editDelegateOthers} onChange={(e) => setEditDelegateOthers(e.target.value as 'no' | 'yes')}>
                  <option value="no">{L('Delegate others: No', 'تفويض الآخرين: لا')}</option>
                  <option value="yes">{L('Delegate others: Yes', 'تفويض الآخرين: نعم')}</option>
                </Select>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    disabled={!mayEdit || !editSubject.trim()}
                    onClick={() => {
                      if (!mayEdit || !editSubject.trim()) return
                      // Only overwrite the limit when a new numeric value is entered,
                      // so editing just the subject doesn't wipe a legacy text limit.
                      updateDelegation(d.id, {
                        subject: editSubject.trim(),
                        ...(editLimit ? { limit: editLimit, limitAmount: Number(editLimit) } : {}),
                        authorizationsRequired: editAuthReq ? Number(editAuthReq) : undefined,
                        delegateOthers: editDelegateOthers === 'yes',
                      })
                      setEditId(null)
                    }}
                  >
                    {L('Save', 'حفظ')}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditId(null)}>{L('Cancel', 'إلغاء')}</Button>
                </div>
              </fieldset>
            ) : (
              <div key={d.id} className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-1.5 text-xs text-slate-600">
                <span className="min-w-0 flex-1 truncate">
                  <span className="font-medium text-slate-700">{d.subject}</span>
                  {(d.limitAmount != null || d.limit) && <span className="text-slate-400"> · {d.limitAmount != null ? d.limitAmount.toLocaleString() : d.limit}</span>}
                  {d.authorizationsRequired != null && <span className="text-slate-400"> · {L('auth', 'تفويضات')}: {d.authorizationsRequired}</span>}
                  {d.delegateOthers && <span className="text-slate-400"> · {L('delegable', 'قابل للتفويض')}</span>}
                </span>
                <button
                  disabled={!mayEdit}
                  onClick={() => {
                    if (!mayEdit) return
                    setEditId(d.id)
                    setEditSubject(d.subject)
                    setEditLimit(d.limitAmount != null ? String(d.limitAmount) : '')
                    setEditAuthReq(d.authorizationsRequired != null ? String(d.authorizationsRequired) : '')
                    setEditDelegateOthers(d.delegateOthers ? 'yes' : 'no')
                  }}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-200 hover:text-gate-600 disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label={L('Edit', 'تعديل')}
                >
                  <Pencil size={13} />
                </button>
              </div>
            ),
          )}
        </div>
      )}
    </Card>
  )
}

function VirtualRow({
  L,
  t,
  v,
  normals,
  onBlock,
  onEdit,
  onDisplay,
  locked,
  adminVirtual,
}: {
  L: (en: string, ar: string) => string
  t: (k: string) => string
  v: VirtualCharacter
  normals: import('@/types').NormalCharacter[]
  onBlock: () => void
  onEdit: () => void
  onDisplay: () => void
  locked?: boolean
  adminVirtual?: boolean
}) {
  const can = useStore(s => s.can)
  const navigate = useNavigate()
  const resolve = useResolveActor()
  const r = resolve({ kind: 'virtual', virtualId: v.id })
  const entTone = v.status === 'active' ? 'green' : v.status === 'blocked' ? 'red' : 'slate'
  const entStatus = v.status === 'active' ? t('active') : v.status === 'blocked' ? t('blocked') : t('unlinked')
  const links = v.links ?? []
  return (
    <Card className="p-3.5 space-y-2">
      <div className="flex items-center gap-2.5">
        <Avatar name={v.positionName} color={r.color} size={38} square />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-slate-800">{v.positionName}</div>
          <div className="truncate font-address text-[10px] text-gate-700" dir="ltr">{r.address}</div>
        </div>
        <Badge tone={entTone}>{entStatus}</Badge>
      </div>
      {!CONCEPT_19_ENABLED && (v.positionCode || (v.additionalCodes && v.additionalCodes.length > 0)) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-400">
          {v.positionCode && (
            <span className="inline-flex items-center gap-1">
              {L('Position code', 'كود المنصب')}
              <span dir="ltr" className="font-mono text-slate-600">{v.positionCode}</span>
            </span>
          )}
          {v.additionalCodes && v.additionalCodes.length > 0 && (
            <span className="inline-flex items-center gap-1">
              {L('Additional', 'إضافية')}
              <span dir="ltr" className="font-mono text-slate-600">{v.additionalCodes.join(', ')}</span>
            </span>
          )}
        </div>
      )}

      {/* Per-person links */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-semibold text-slate-500">{L('Linked persons', 'الأشخاص المرتبطون')}</div>
        {links.length === 0 ? (
          <p className="text-[11px] text-slate-400">
            {L('No linked persons yet — use ', 'لا يوجد أشخاص مرتبطون — استخدم ')}
            <button type="button" onClick={() => navigate('/settings/link-position')} className="font-semibold text-gate-600 hover:underline">
              {L('Link Request', 'طلب الربط')}
            </button>
            .
          </p>
        ) : (
          links.map((l) => <LinkBox key={l.normalId} v={v} link={l} person={normals.find((n) => n.id === l.normalId)} L={L} t={t} adminVirtual={adminVirtual} />)
        )}
      </div>

      {/* Entity-level control */}
      {locked ? (
        <div className="flex items-center gap-1.5 border-t border-slate-100 pt-2 text-[11px] font-medium text-slate-400">
          <Shield size={12} /> {L('Administrator entity — not subject to display, edit or block.', 'كيان المدير — غير قابل للعرض أو التعديل أو الحظر.')}
        </div>
      ) : (
        <div className="flex flex-wrap gap-1.5 border-t border-slate-100 pt-2">
          <Button size="sm" variant="subtle" disabled={!can('admin.virtual.display')} onClick={onDisplay}>
            <Eye size={13} /> {t('display')}
          </Button>
          <Button size="sm" variant="secondary" disabled={!can('admin.virtual.edit')} onClick={onEdit}>
            <Pencil size={13} /> {t('edit')}
          </Button>
          <Button size="sm" disabled={!can('admin.virtual.block')} variant={v.status === 'blocked' ? 'secondary' : 'danger'} onClick={onBlock}>
            <Ban size={13} /> {v.status === 'blocked' ? L('Unblock entity', 'إلغاء حظر الكيان') : L('Block entity', 'حظر الكيان')}
          </Button>
        </div>
      )}
    </Card>
  )
}

const LINK_TONE: Record<string, 'amber' | 'green' | 'red' | 'slate'> = {
  waiting: 'amber',
  active: 'green',
  rejected: 'red',
  unlinked: 'slate',
  blocked: 'red',
}

function LinkBox({
  v,
  link,
  person,
  L,
  t,
  adminVirtual,
}: {
  v: VirtualCharacter
  link: import('@/types').VirtualLink
  person?: import('@/types').NormalCharacter
  L: (en: string, ar: string) => string
  t: (k: string) => string
  adminVirtual?: boolean
}) {
  const setLinkStatus = useStore((s) => s.setLinkStatus)
  const setLinkDelegations = useStore((s) => s.setLinkDelegations)
  const setLinkValidity = useStore((s) => s.setLinkValidity)
  const mayEditGrants = useStore(s => canManageEntity(s, v.entityId, 'admin.account.delegation.edit'))
  const mayDeleteGrants = useStore(s => canManageEntity(s, v.entityId, 'admin.account.delegation.delete'))
  const mayUnlink = useStore(s => canManageEntity(s, v.entityId, 'admin.account.unlink'))
  const mayBlock = useStore(s => canManageEntity(s, v.entityId, 'admin.account.block'))
  const entDelegations = useStore((s) => s.delegations).filter((d) => d.entityId === v.entityId)
  const active = useStore((s) => s.active)
  const sendSystemMessage = useStore((s) => s.sendSystemMessage)
  // Change this person's link status, auto-notifying them with a no-reply message.
  const notifyLink = (next: 'unlinked' | 'blocked' | 'active', subjEn: string, subjAr: string, bodyEn: string, bodyAr: string) => {
    if (next === 'unlinked' ? !mayUnlink : !mayBlock) return
    if (active) sendSystemMessage(active as ActorRef, [{ kind: 'normal', normalId: link.normalId }], L(subjEn, subjAr), L(bodyEn, bodyAr))
    setLinkStatus(v.id, link.normalId, next)
  }
  // The admin virtual's sole linked person can't be unlinked/blocked — the org
  // would be left with no administrator. Allowed once a second person is linked.
  const soleActiveLink = (v.links ?? []).filter((l) => l.status === 'active').length <= 1
  const lockLink = !!adminVirtual && soleActiveLink && link.status === 'active'
  const [editVal, setEditVal] = useState(false)
  const [lfrom, setLfrom] = useState(link.validity?.from ?? '')
  const [lto, setLto] = useState(link.validity?.to ?? '')
  const curDels = assignedDelegations(v, link, entDelegations)
  const [grantEdit, setGrantEdit] = useState<number | null>(null)
  const [grantAmount, setGrantAmount] = useState('')
  const [grantCount, setGrantCount] = useState('')
  const [grantFrom, setGrantFrom] = useState('')
  const [grantTo, setGrantTo] = useState('')
  const [grantOpen, setGrantOpen] = useState(true)
  const grantNumbersValid = (!grantAmount || Number.isFinite(Number(grantAmount)) && Number(grantAmount) >= 0) &&
    (!grantCount || Number.isInteger(Number(grantCount)) && Number(grantCount) > 0)
  const grantDatesValid = grantOpen || !!grantFrom && !!grantTo && grantFrom <= grantTo

  const statusLabel: Record<string, string> = {
    waiting: L('Waiting response', 'بانتظار الرد'),
    active: t('active'),
    rejected: L('Rejected', 'مرفوض'),
    unlinked: t('unlinked'),
    blocked: t('blocked'),
  }
  const fmtVal = (val?: import('@/types').Validity) =>
    !val || val.open ? L('Open', 'مفتوح') : `${val.from || '—'} → ${val.to || '—'}`

  return (
    <div className="space-y-1.5 rounded-xl bg-slate-50 px-2.5 py-2">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-xs font-medium text-slate-700">{person?.fullName ?? link.normalId}</div>
          <div className="truncate font-address text-[10px] text-slate-400" dir="ltr">{person?.internalCode ?? '—'}</div>
        </div>
        <Badge tone={LINK_TONE[link.status] ?? 'slate'}>{statusLabel[link.status] ?? link.status}</Badge>
      </div>
      <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
        <span>{L('Validity', 'الصلاحية')}: <span dir="ltr">{fmtVal(link.validity)}</span></span>
        {link.status === 'active' && mayEditGrants && (
          <button onClick={() => setEditVal((x) => !x)} className="font-medium text-gate-600">
            {editVal ? L('Done', 'تم') : L('Manage validity & grants', 'إدارة الصلاحية والتفويضات')}
          </button>
        )}
      </div>
      {/* Granted delegations (multi) */}
      {curDels.length > 0 && (
        <div className="space-y-1">
          {curDels.map((d, i) => (
            <div key={i} className="space-y-2 rounded-lg bg-white px-2 py-1 text-[10px] text-slate-500">
              <div className="flex items-center justify-between gap-2">
              <span className="min-w-0 truncate">
                {L('Delegation', 'تفويض')}: <span className="font-medium text-slate-700">{d.subject}</span>
                {d.limitAmount != null && <span> · {d.limitAmount.toLocaleString()}</span>}
                {d.authorizationsRequired != null && <span> · {L('Authorizations', 'عدد التفويضات')}: {d.authorizationsRequired}</span>}
                <span> · {fmtVal(d.validity)}</span>
              </span>
              <button type="button" disabled={!mayEditGrants} className="min-h-8 shrink-0 px-2 font-medium text-gate-600 disabled:cursor-not-allowed disabled:opacity-40" aria-label={L('Edit delegation ', 'تعديل التفويض ') + d.subject} onClick={() => {
                setGrantEdit(i); setGrantAmount(d.limitAmount?.toString() ?? ''); setGrantCount(d.authorizationsRequired?.toString() ?? entDelegations.find(item => item.subject === d.subject)?.authorizationsRequired?.toString() ?? '')
                setGrantOpen(d.validity?.open ?? true); setGrantFrom(d.validity?.from ?? ''); setGrantTo(d.validity?.to ?? '')
              }}>{L('Edit', 'تعديل')}</button>
              <button
                disabled={!mayDeleteGrants}
                onClick={() => { setLinkDelegations(v.id, link.normalId, curDels.filter((_, j) => j !== i)); setGrantEdit(null) }}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-rose-50 hover:text-rose-500 disabled:cursor-not-allowed disabled:opacity-40"
                aria-label={L('Remove', 'إزالة')}
              >
                <Trash2 size={12} />
              </button>
              </div>
              {grantEdit === i && mayEditGrants && <div className="space-y-2 border-t border-slate-100 pt-2">
                <div className="grid min-w-0 gap-2 sm:grid-cols-2"><Field label={L('Maximum amount', 'أقصى مبلغ')}><Input type="number" min={0} value={grantAmount} onChange={event => setGrantAmount(event.target.value)} /></Field><Field label={L('Number of authorizations', 'عدد التفويضات')}><Input type="number" min={1} step={1} value={grantCount} onChange={event => setGrantCount(event.target.value)} /></Field></div>
                <label className="flex min-h-9 items-center gap-2 text-xs"><input type="checkbox" checked={grantOpen} onChange={event => setGrantOpen(event.target.checked)} />{L('Open-ended validity', 'صلاحية مفتوحة')}</label>
                {!grantOpen && <div className="grid min-w-0 grid-cols-2 gap-2"><Field label={L('Valid from', 'ساري من')}><Input type="date" value={grantFrom} onChange={event => setGrantFrom(event.target.value)} /></Field><Field label={L('Valid until', 'ساري حتى')}><Input type="date" value={grantTo} onChange={event => setGrantTo(event.target.value)} /></Field></div>}
                <div className="flex flex-wrap gap-2"><Button size="sm" disabled={!grantNumbersValid || !grantDatesValid} onClick={() => {
                  setLinkDelegations(v.id, link.normalId, curDels.map((grant, index) => index === i ? { ...grant,
                    limitAmount: grantAmount ? Number(grantAmount) : undefined, limit: grantAmount || (grant.limitAmount == null ? grant.limit : undefined),
                    authorizationsRequired: grantCount ? Number(grantCount) : undefined,
                    validity: grantOpen ? { open: true } : { open: false, from: grantFrom, to: grantTo } } : grant))
                  setGrantEdit(null)
                }}>{L('Save delegation', 'حفظ التفويض')}</Button><Button size="sm" variant="secondary" onClick={() => setGrantEdit(null)}>{L('Cancel', 'إلغاء')}</Button></div>
              </div>}
            </div>
          ))}
        </div>
      )}
      {editVal && mayEditGrants && (
        <div className="space-y-2 rounded-lg bg-white px-2 py-2">
          {/* Link validity */}
          <div className="text-[10px] font-semibold text-slate-500">{L('Link validity', 'صلاحية الربط')}</div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button size="sm" variant="secondary" onClick={() => setLinkValidity(v.id, link.normalId, { open: true })}>{L('Open', 'مفتوح')}</Button>
            <Input type="date" value={lfrom} onChange={(e) => setLfrom(e.target.value)} className="w-32" />
            <Input type="date" value={lto} onChange={(e) => setLto(e.target.value)} className="w-32" />
            <Button size="sm" variant="secondary" onClick={() => setLinkValidity(v.id, link.normalId, { open: false, from: lfrom, to: lto })}>{L('Save limited', 'حفظ محدود')}</Button>
          </div>
          {/* Grant delegations (toggle entity delegations; each granted open by default) */}
          {entDelegations.length > 0 && (
            <>
              <div className="text-[10px] font-semibold text-slate-500 pt-1">{L('Grant delegations', 'منح التفويضات')}</div>
              <div className="space-y-1">
                {entDelegations.map((d) => {
                  const on = curDels.some((x) => x.subject === d.subject)
                  return (
                    <button
                      key={d.id}
                      type="button"
                      disabled={on && !mayDeleteGrants}
                      onClick={() =>
                        setLinkDelegations(
                          v.id,
                          link.normalId,
                          on
                            ? curDels.filter((x) => x.subject !== d.subject)
                            : [...curDels, { delegationId: d.id, subject: d.subject, limit: d.limit, limitAmount: d.limitAmount, authorizationsRequired: d.authorizationsRequired, validity: { open: true } }],
                        )
                      }
                      className="flex w-full items-center gap-2 text-start text-[11px] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <span className={cx('flex h-4 w-4 shrink-0 items-center justify-center rounded border', on ? 'border-gate-500 bg-gate-600 text-light' : 'border-slate-300')}>
                        {on && <Check size={11} />}
                      </span>
                      <span className="truncate text-slate-700">{d.subject}{d.limitAmount != null ? ` · ${d.limitAmount.toLocaleString()}` : ''}</span>
                    </button>
                  )
                })}
              </div>
            </>
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-1.5">
        {link.status === 'active' && (
          lockLink ? (
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-400">
              <Shield size={11} /> {L('Sole administrator — link another person to unlink or block.', 'المدير الوحيد — اربط شخصًا آخر لإلغاء الربط أو الحظر.')}
            </span>
          ) : (
            <>
              <Button size="sm" variant="subtle" disabled={!mayUnlink} onClick={() => notifyLink('unlinked', 'Virtual account unlinked', 'تم فك ربط الحساب الافتراضي', `You have been unlinked from "${v.positionName}". This is an automated no-reply notice.`, `تم فك ربطك من "${v.positionName}". هذا إشعار آلي بلا رد.`)}>
                <Unlink size={12} /> {t('unlink')}
              </Button>
              <Button size="sm" variant="danger" disabled={!mayBlock} onClick={() => notifyLink('blocked', 'Virtual account blocked', 'تم حظر الحساب الافتراضي', `Your account on "${v.positionName}" has been blocked. This is an automated no-reply notice.`, `تم حظر حسابك على "${v.positionName}". هذا إشعار آلي بلا رد.`)}>
                <Ban size={12} /> {t('block')}
              </Button>
            </>
          )
        )}
        {link.status === 'blocked' && (
          <Button size="sm" variant="secondary" disabled={!mayBlock} onClick={() => notifyLink('active', 'Virtual account unblocked', 'تم إلغاء حظر الحساب الافتراضي', `Your account on "${v.positionName}" has been unblocked and is active again.`, `تم إلغاء حظر حسابك على "${v.positionName}" وأصبح نشطًا.`)}>
            {L('Unblock', 'إلغاء الحظر')}
          </Button>
        )}
        {link.status === 'waiting' && (
          <Button size="sm" variant="ghost" disabled={!mayUnlink} onClick={() => setLinkStatus(v.id, link.normalId, 'rejected')}>
            {t('cancel')}
          </Button>
        )}
      </div>
    </div>
  )
}
