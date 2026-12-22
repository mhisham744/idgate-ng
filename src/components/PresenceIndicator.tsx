import type { ActorRef, Presence } from '@/types'
import { useStore } from '@/store'
import { useLang } from '@/i18n'
import { actorPresencePerson, usePersonPresence } from '@/lib/presence'
import { CONCEPT_17_ENABLED } from '@/lib/concept17'
import { cx } from '@/ui/primitives'
export const PRESENCE_COLORS: Record<Presence, string> = { active: 'bg-emerald-500', busy: 'bg-amber-500', away: 'bg-slate-400', closed: 'bg-rose-500' }
/** The same live indicator appears in directory identities and every recipient picker. */
export function PresenceIndicator({ actor, className }: { actor: ActorRef | null | undefined; className?: string }) {
  const { t } = useLang()
  const normalId = useStore(s => s.normalId), virtuals = useStore(s => s.virtuals)
  const person = actorPresencePerson(actor, { normalId, virtual: id => virtuals.find(v => v.id === id) })
  const presence = usePersonPresence(CONCEPT_17_ENABLED ? person : null)
  if (!CONCEPT_17_ENABLED || !actor) return null
  const label = t({ active: 'presenceActive', busy: 'presenceBusy', away: 'presenceAway', closed: 'presenceClosed' }[presence])
  return <span role="img" aria-label={label} title={label} data-presence={presence} className={cx('inline-block h-2.5 w-2.5 shrink-0 rounded-full', PRESENCE_COLORS[presence], className)} />
}
