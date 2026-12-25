import { useStore } from '@/store'
import { useLang, bl } from '@/i18n'
import { STRUCTURE_LABELS } from '@/data/reference'
import { CONCEPT_19_ENABLED } from '@/lib/concept19'
import { LINK_STRUCTURE_KINDS, effectiveLinkStructure } from '@/lib/linkAccountData'
import type { VirtualCharacter } from '@/types'

/** Shared, read-only account details for the person whose link is being displayed. */
export function LinkAccountDataView({ role, normalId }: { role: VirtualCharacter; normalId: string }) {
  const { lang, isRtl } = useLang()
  const nodes = useStore(state => state.structures)
  if (!CONCEPT_19_ENABLED) return null
  const structure = effectiveLinkStructure(role, normalId)
  const codes = role.links?.find(link => link.normalId === normalId)?.vCodes ?? []
  const assigned = LINK_STRUCTURE_KINDS.filter(kind => !!structure[kind])
  if (!assigned.length && !codes.length) return null
  return <section className="mt-2 min-w-0 space-y-2 border-t border-slate-200/60 pt-2" aria-label={isRtl ? 'بيانات الحساب المرتبط' : 'Linked account details'} data-testid="linked-account-data">
    <dl className="grid min-w-0 gap-2 sm:grid-cols-2">
      {assigned.map(kind => <div key={kind} className="min-w-0">
        <dt className="text-[11px] font-medium text-slate-500">{bl(STRUCTURE_LABELS[kind], lang)}</dt>
        <dd className="mt-0.5 break-words text-xs text-slate-700">{nodes.find(node => node.id === structure[kind] && node.entityId === role.entityId && node.kind === kind)?.name ?? '—'}</dd>
      </div>)}
      {codes.map(code => <div key={code.slot} className="min-w-0" data-testid={'saved-virtual-code-' + code.slot}>
        <dt className="break-words text-[11px] font-medium text-slate-500">{code.title}</dt>
        <dd className="mt-0.5 whitespace-pre-wrap break-all text-xs text-slate-700">{code.value || '—'}</dd>
      </div>)}
    </dl>
  </section>
}
