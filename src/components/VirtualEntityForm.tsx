import { useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import { useStore } from '@/store'
import { canManageEntity } from '@/lib/authorization'
import { CONCEPT_16_ENABLED } from '@/lib/concept16'
import { CONCEPT_19_ENABLED } from '@/lib/concept19'
import { ENTITY_CLASS_OPTIONS, entityClassLabel, normalizeEntityClass } from '@/data/entityClasses'
import { useLang, bl } from '@/i18n'
import { STRUCTURE_LABELS } from '@/data/reference'
import type { EntityClass, StructureKind } from '@/types'
import { useResolveActor } from '@/components/identity'
import { Button, Field, Select } from '@/ui/primitives'

const STRUCTURE_KINDS = Object.keys(STRUCTURE_LABELS) as StructureKind[]

/**
 * Create/edit form for a virtual entity. Self-contained: reads the entity's
 * positions, profiles and structure nodes from the store (like StructureEditor),
 * and writes via addVirtual / updateVirtual. Reused by the org wizard (Step 6)
 * and EntityManage (Virtual Entity tab).
 */
export function VirtualEntityForm({
  entityId,
  virtualId,
  onDone,
}: {
  entityId: string
  virtualId?: string
  onDone?: () => void
}) {
  const { t, lang, isRtl } = useLang()
  const L = (en: string, ar: string) => (isRtl ? ar : en)

  const positionsAll = useStore((s) => s.positions)
  const profilesAll = useStore((s) => s.profiles)
  const structuresAll = useStore((s) => s.structures)
  const addVirtual = useStore((s) => s.addVirtual)
  const updateVirtual = useStore((s) => s.updateVirtual)
  const existing = useStore((s) => (virtualId ? s.virtuals.find((v) => v.id === virtualId) : undefined))
  const authorized = useStore(s => canManageEntity(s, entityId, virtualId ? 'admin.virtual.edit' : 'admin.createVirtualAccount'))

  const positions = useMemo(() => positionsAll.filter((p) => p.entityId === entityId), [positionsAll, entityId])
  const profiles = useMemo(() => profilesAll.filter((p) => p.entityId === entityId), [profilesAll, entityId])
  const structures = useMemo(() => structuresAll.filter((n) => n.entityId === entityId && n.level > 0), [structuresAll, entityId])

  const [posId, setPosId] = useState(existing?.positionId ?? '')
  const [profId, setProfId] = useState(existing?.profileIds[0] ?? '')
  const [entityClass, setEntityClass] = useState<EntityClass>(() => normalizeEntityClass(existing?.entityClass))
  const [nodes, setNodes] = useState<Partial<Record<StructureKind, string>>>(() => ({ ...(existing?.structure ?? {}) }))

  const save = () => {
    if (!authorized) return
    const pos = positions.find((p) => p.id === posId)
    if (!pos) return
    const structure = {
      corporate: nodes.corporate,
      relation: nodes.relation,
      organization: nodes.organization,
      geographical: nodes.geographical,
    }
    if (virtualId && existing) {
      // Preserve all other fields (links/delegation/duration/status/etc.).
      updateVirtual(virtualId, {
        positionId: pos.id,
        positionName: pos.name,
        ...(CONCEPT_16_ENABLED ? { entityClass } : {}),
        profileIds: profId ? [profId] : [],
        ...(!CONCEPT_19_ENABLED ? { structure } : {}),
      })
    } else {
      addVirtual({
        entityId,
        positionId: pos.id,
        positionName: pos.name,
        ...(CONCEPT_16_ENABLED ? { entityClass } : {}),
        structure: CONCEPT_19_ENABLED ? {} : structure,
        profileIds: profId ? [profId] : [],
        delegationSubjects: [],
        delegationLimits: [],
        delegationDisplay: true,
        delegateOthers: false,
        duration: { open: true },
        displayHistory: true,
        location: 'contacts',
        linkedNormalId: null,
      })
      // Reset so the next "Add" starts clean (prevents accidental duplicates).
      setPosId('')
      setProfId('')
      setEntityClass('regular')
      setNodes({})
    }
    onDone?.()
  }

  if (positions.length === 0) {
    return (
      <p className="text-xs text-slate-500">
        {L('Add positions first.', 'أضف وظائف أولًا.')}
      </p>
    )
  }

  return (
    <div className="space-y-3">
      <Field label={t('positions')} required>
        <Select value={posId} onChange={(e) => setPosId(e.target.value)}>
          <option value="">—</option>
          {positions.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </Select>
      </Field>
      {CONCEPT_16_ENABLED && <Field label={L('Entity Class', 'فئة الكيان')} required>
        <Select value={entityClass} onChange={event => setEntityClass(event.target.value as EntityClass)}>
          {ENTITY_CLASS_OPTIONS.map(option => <option key={option.value} value={option.value}>{L(option.en, option.ar)}</option>)}
          {existing?.entityClass && !ENTITY_CLASS_OPTIONS.some(option => option.value === existing.entityClass) && <option value={existing.entityClass}>{entityClassLabel(existing.entityClass, lang)}</option>}
        </Select>
      </Field>}
      <Field label={L('Profile', 'البروفايل')} required>
        <Select value={profId} onChange={(e) => setProfId(e.target.value)}>
          <option value="">—</option>
          {profiles.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </Select>
      </Field>
      {profiles.length === 0 && (
        <p className="text-xs text-amber-600">{L('Create an authorization profile first.', 'أنشئ بروفايل صلاحيات أولًا.')}</p>
      )}
      {!CONCEPT_19_ENABLED && STRUCTURE_KINDS.map((kind) => {
        const opts = structures.filter((n) => n.kind === kind)
        if (opts.length === 0) return null
        return (
          <Field key={kind} label={bl(STRUCTURE_LABELS[kind], lang)}>
            <Select value={nodes[kind] ?? ''} onChange={(e) => setNodes((n) => ({ ...n, [kind]: e.target.value || undefined }))}>
              <option value="">—</option>
              {opts.map((o) => (
                <option key={o.id} value={o.id}>{o.name}</option>
              ))}
            </Select>
          </Field>
        )
      })}
      <Button full variant="secondary" disabled={!posId || !profId || !authorized} onClick={save}>
        {virtualId ? t('save') : <><Plus size={14} /> {t('addVirtualEntity')}</>}
      </Button>
    </div>
  )
}

/** Read-only detail of a virtual entity — reused for the "Display" action. */
export function VirtualEntityDetail({ virtualId }: { virtualId: string }) {
  const { lang, isRtl } = useLang()
  const L = (en: string, ar: string) => (isRtl ? ar : en)
  const resolve = useResolveActor()

  const v = useStore((s) => s.virtuals.find((x) => x.id === virtualId))
  const profilesAll = useStore((s) => s.profiles)
  const structuresAll = useStore((s) => s.structures)

  if (!v) return null
  const r = resolve({ kind: 'virtual', virtualId })

  const nodeName = (kind: StructureKind) => {
    const nodeId = v.structure[kind]
    return nodeId ? structuresAll.find((n) => n.id === nodeId)?.name ?? '—' : '—'
  }
  const profileNames = v.profileIds
    .map((pid) => profilesAll.find((p) => p.id === pid)?.name)
    .filter(Boolean)
    .join('، ')

  const rows: { label: string; value: string; mono?: boolean }[] = [
    { label: L('Position', 'الوظيفة'), value: v.positionName },
    ...(CONCEPT_16_ENABLED ? [{ label: L('Entity Class', 'فئة الكيان'), value: entityClassLabel(v.entityClass, lang) }] : []),
    { label: L('Profile', 'البروفايل'), value: profileNames || '—' },
    ...(!CONCEPT_19_ENABLED ? [
      ...STRUCTURE_KINDS.map((kind) => ({ label: bl(STRUCTURE_LABELS[kind], lang), value: nodeName(kind) })),
      { label: L('Position code', 'كود المنصب'), value: v.positionCode || '—', mono: true },
      { label: L('Additional codes', 'أكواد إضافية'), value: (v.additionalCodes && v.additionalCodes.length > 0) ? v.additionalCodes.join(', ') : '—', mono: true },
    ] : []),
    { label: L('Address', 'العنوان'), value: r.address || '—', mono: true },
  ]

  return (
    <div className="space-y-1.5">
      {rows.map((row, i) => (
        <div key={i} className="flex items-start justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2">
          <span className="shrink-0 text-xs font-semibold text-slate-500">{row.label}</span>
          <span
            dir={row.mono ? 'ltr' : undefined}
            className={row.mono ? 'min-w-0 truncate text-end font-address text-xs text-gate-700' : 'min-w-0 truncate text-end text-sm text-slate-800'}
          >
            {row.value}
          </span>
        </div>
      ))}
    </div>
  )
}
