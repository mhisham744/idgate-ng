import { useEffect, useMemo, useState } from 'react'
import { Check, UsersRound, User, Network } from 'lucide-react'
import { useStore } from '@/store'
import { useLang, bl } from '@/i18n'
import { useDirectory } from '@/lib/userScope'
import { actorKey } from '@/lib/identity'
import { STRUCTURE_LABELS } from '@/data/reference'
import { useResolveActor } from '@/components/identity'
import { RecipientPicker } from '@/components/RecipientPicker'
import { CONCEPT_18_ENABLED } from '@/lib/concept18'
import type { ActorRef, Group, StructureKind } from '@/types'
import { Avatar, Badge, Button, Field, Input, Select, Sheet, cx } from '@/ui/primitives'

const STRUCTURE_KINDS: StructureKind[] = ['corporate', 'relation', 'organization', 'geographical']

/**
 * Create / edit a communication group from the acting account's DIRECTORY:
 * members are people (persons/virtuals) and other groups already in the directory.
 * An authorized virtual account may additionally scope the group to structure
 * child nodes (everyone attached to that node and its descendants).
 */
export function GroupFormSheet({
  open,
  onClose,
  group,
}: {
  open: boolean
  onClose: () => void
  group?: Group | null
}) {
  const { t, lang, isRtl } = useLang()
  const L = (en: string, ar: string) => (isRtl ? ar : en)
  const active = useStore((s) => s.active)
  const virtual = useStore((s) => s.virtual)
  const structures = useStore((s) => s.structures)
  const can = useStore((s) => s.can)
  const permitted = active?.kind === 'normal' || can(group ? 'admin.group.edit' : 'admin.createGroupVirtual')
  const addGroup = useStore((s) => s.addGroup)
  const updateGroup = useStore((s) => s.updateGroup)
  const dir = useDirectory()
  const resolve = useResolveActor()

  const editing = !!group
  const [name, setName] = useState('')
  const [memberKeys, setMemberKeys] = useState<string[]>([]) // actorKeys of selected people
  const [groupIds, setGroupIds] = useState<string[]>([])
  const [nodeSel, setNodeSel] = useState<{ corporate?: string; relation?: string; organization?: string; geographical?: string }>({})

  // Structure-node selection is available only to an AUTHORIZED virtual account
  // (CN 4/11 item 11): a virtual with the Create Group (Virtual) ability.
  const authorized = active?.kind === 'virtual' && can('admin.createGroupVirtual')
  const ownerEntityId = active?.kind === 'virtual' ? virtual(active.virtualId)?.entityId : undefined
  const entityNodes = useMemo(() => structures.filter((n) => n.entityId === ownerEntityId && n.level > 0), [structures, ownerEntityId])

  useEffect(() => {
    if (!open) return
    setName(group?.name ?? '')
    const keys = [
      ...(group?.explicitMemberIds ?? []).map((id) => `v:${id}`),
      ...(group?.explicitNormalIds ?? []).map((id) => `n:${id}`),
    ]
    setMemberKeys(keys)
    setGroupIds(group?.memberGroupIds ?? [])
    setNodeSel({ corporate: group?.corporateNodeId, relation: group?.relationNodeId, organization: group?.organizationNodeId, geographical: group?.geographicalNodeId })
  }, [open, group])

  // Directory people, and other groups (exclude the one being edited).
  const people = dir.people
  // Preserve selected members while the query changes, including historic members
  // who are no longer offered in the current directory.
  const selectedPeople: ActorRef[] = memberKeys.map(key => key.startsWith('v:')
    ? { kind: 'virtual', virtualId: key.slice(2) }
    : { kind: 'normal', normalId: key.slice(2) })
  const otherGroups = dir.groups.filter((g) => g.id !== group?.id)

  const toggle = (setter: React.Dispatch<React.SetStateAction<string[]>>, id: string) =>
    setter((prev) => (prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]))

  const anyNode = !!(nodeSel.corporate || nodeSel.relation || nodeSel.organization || nodeSel.geographical)
  const valid = !!name.trim() && (memberKeys.length > 0 || groupIds.length > 0 || anyNode)

  const save = () => {
    if (!permitted) return
    if (!valid || !active) return
    const explicitMemberIds = memberKeys.filter((k) => k.startsWith('v:')).map((k) => k.slice(2))
    const explicitNormalIds = memberKeys.filter((k) => k.startsWith('n:')).map((k) => k.slice(2))
    // The creator is always a member of their own group (CN 4/11 items 5, 8).
    const memberIds = [...explicitMemberIds]
    const normalIds = [...explicitNormalIds]
    if (active.kind === 'virtual') {
      if (!memberIds.includes(active.virtualId)) memberIds.push(active.virtualId)
    } else if (!normalIds.includes(active.normalId)) {
      normalIds.push(active.normalId)
    }
    const owner =
      active.kind === 'virtual'
        ? { ownerVirtualId: active.virtualId, entityId: virtual(active.virtualId)?.entityId }
        : { ownerNormalId: active.normalId }
    const payload: Omit<Group, 'id'> = {
      name: name.trim(),
      ...owner,
      explicitMemberIds: memberIds.length ? memberIds : undefined,
      explicitNormalIds: normalIds.length ? normalIds : undefined,
      memberGroupIds: groupIds.length ? groupIds : undefined,
      // Node criteria only resolve for an authorized virtual (entity-owned) group.
      corporateNodeId: authorized ? nodeSel.corporate : undefined,
      relationNodeId: authorized ? nodeSel.relation : undefined,
      organizationNodeId: authorized ? nodeSel.organization : undefined,
      geographicalNodeId: authorized ? nodeSel.geographical : undefined,
    }
    if (editing && group) updateGroup(group.id, payload)
    else addGroup(payload)
    onClose()
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={editing ? L('Edit group', 'تعديل المجموعة') : t('createGroup')}
      footer={
        <Button full onClick={save} disabled={!valid || !permitted}>
          {editing ? L('Save changes', 'حفظ التغييرات') : t('createGroup')}
        </Button>
      }
    >
      <div className="space-y-3">
        <Field label={L('Group name', 'اسم المجموعة')} required>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={L('e.g. Project team', 'مثال: فريق المشروع')} />
        </Field>

        {/* People from the directory */}
        {CONCEPT_18_ENABLED ? <div className="min-w-0 space-y-2">
          <RecipientPicker
            suggestionsInline
            label={L('People (from your directory)', 'أشخاص (من دليلك)')}
            options={people}
            groups={[]}
            refs={selectedPeople}
            groupIds={[]}
            onChangeRefs={refs => setMemberKeys(refs.map(actorKey))}
            onChangeGroupIds={() => {}}
            resolveName={ref => resolve(ref).displayName}
            resolveLabel={ref => { const info = resolve(ref); return [info.displayName, info.address].filter(Boolean).join(' · ') }}
            placeholder={L('Search your directory…', 'ابحث في دليلك…')}
            isRtl={isRtl}
          />
          <p className="text-xs text-slate-500">{people.length ? L('Type to find people. You can select more than one.', 'اكتب للبحث عن أشخاص. يمكنك اختيار أكثر من شخص.') : L('No one in your directory yet.', 'لا أحد في دليلك بعد.')}</p>
        </div> : <div className="space-y-2">
          <div className="flex items-center gap-1.5">
            <User size={14} className="text-slate-400" />
            <span className="text-sm font-medium text-slate-700">{L('People (from your directory)', 'أشخاص (من دليلك)')}</span>
            {memberKeys.length > 0 && <Badge tone="teal">{memberKeys.length}</Badge>}
          </div>
          {people.length === 0 ? (
            <p className="px-1 text-xs text-slate-400">{L('No one in your directory yet.', 'لا أحد في دليلك بعد.')}</p>
          ) : (
            <div className="max-h-52 space-y-1.5 overflow-y-auto thin-scroll pe-0.5">
              {people.map((r) => {
                const k = actorKey(r)
                const sel = memberKeys.includes(k)
                const info = resolve(r)
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => toggle(setMemberKeys, k)}
                    className={cx(
                      'flex w-full items-center gap-2.5 rounded-2xl border p-2.5 text-start transition',
                      sel ? 'border-teal-400 bg-teal-500/10' : 'border-slate-100 bg-white hover:bg-slate-50',
                    )}
                  >
                    <Avatar name={info.displayName} color={info.color} size={32} square={(r as ActorRef).kind === 'virtual'} />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-800">{info.displayName}</span>
                    <span className={cx('flex h-5 w-5 shrink-0 items-center justify-center rounded-full border', sel ? 'border-teal-500 bg-teal-500 text-light' : 'border-slate-300')}>
                      {sel && <Check size={13} />}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </div>}

        {/* Structure-node criteria — authorized virtual (entity) owners only */}
        {authorized && ownerEntityId && entityNodes.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <Network size={14} className="text-slate-400" />
              <span className="text-sm font-medium text-slate-700">{t('nodeCriteria')}</span>
            </div>
            {STRUCTURE_KINDS.map((kind) => {
              const opts = entityNodes.filter((n) => n.kind === kind)
              if (opts.length === 0) return null
              return (
                <Field key={kind} label={bl(STRUCTURE_LABELS[kind], lang)}>
                  <Select
                    value={nodeSel[kind] ?? ''}
                    onChange={(e) => setNodeSel((prev) => ({ ...prev, [kind]: e.target.value || undefined }))}
                  >
                    <option value="">—</option>
                    {opts.map((n) => (
                      <option key={n.id} value={n.id}>{`${'· '.repeat(Math.max(0, n.level - 1))}${n.name}`}</option>
                    ))}
                  </Select>
                </Field>
              )
            })}
          </div>
        )}

        {/* Other groups from the directory */}
        {otherGroups.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <UsersRound size={14} className="text-slate-400" />
              <span className="text-sm font-medium text-slate-700">{L('Other groups', 'مجموعات أخرى')}</span>
              {groupIds.length > 0 && <Badge tone="teal">{groupIds.length}</Badge>}
            </div>
            <div className="max-h-40 space-y-1.5 overflow-y-auto thin-scroll pe-0.5">
              {otherGroups.map((g) => {
                const sel = groupIds.includes(g.id)
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => toggle(setGroupIds, g.id)}
                    className={cx(
                      'flex w-full items-center gap-2.5 rounded-2xl border p-2.5 text-start transition',
                      sel ? 'border-teal-400 bg-teal-500/10' : 'border-slate-100 bg-white hover:bg-slate-50',
                    )}
                  >
                    <Avatar name={g.name} color="#0d9488" size={32} square />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-800">{g.name}</span>
                    <span className={cx('flex h-5 w-5 shrink-0 items-center justify-center rounded-full border', sel ? 'border-teal-500 bg-teal-500 text-light' : 'border-slate-300')}>
                      {sel && <Check size={13} />}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {!valid && name.trim() && (
          <p className="px-1 text-[11px] text-amber-600">{L('Select at least one member or group.', 'اختر عضوًا واحدًا أو مجموعة على الأقل.')}</p>
        )}
      </div>
    </Sheet>
  )
}
