import type { ActorRef, ContactRequest, Country, Language, LegalEntity, NormalCharacter, Vacancy, VirtualCharacter } from '@/types'
import { actorKey } from '@/lib/identity'
import { relationDirectoryAllows } from '@/lib/relationDirectory'

export type Fluency = 'Basic' | 'Average' | 'Fluent'
export const RECRUITMENT_COUNTRIES: Country[] = ['Egypt', 'USA', 'France', 'Germany', 'India']
export const RECRUITMENT_LANGUAGES: Language[] = ['Arabic', 'English', 'French', 'German', 'Hindi']
export const FLUENCY_LEVELS: Fluency[] = ['Basic', 'Average', 'Fluent']
type Lang = 'en' | 'ar'

const countries: Record<Country, [string, string]> = {
  Egypt: ['Egypt', 'مصر'], USA: ['USA', 'أمريكا'], France: ['France', 'فرنسا'], Germany: ['Germany', 'ألمانيا'], India: ['India', 'الهند'],
}
const nationalities: Record<Country, [string, string]> = {
  Egypt: ['Egyptian', 'مصري'], USA: ['American', 'أمريكي'], France: ['French', 'فرنسي'], Germany: ['German', 'ألماني'], India: ['Indian', 'هندي'],
}
const languages: Record<Language, [string, string]> = {
  Arabic: ['Arabic', 'العربية'], English: ['English', 'الإنجليزية'], French: ['French', 'الفرنسية'], German: ['German', 'الألمانية'], Hindi: ['Hindi', 'الهندية'],
}
export const countryLabel = (value: Country, lang: Lang) => countries[value]?.[lang === 'ar' ? 1 : 0] ?? value
export const nationalityLabel = (value: Country, lang: Lang) => nationalities[value]?.[lang === 'ar' ? 1 : 0] ?? value
export const languageLabel = (value: Language, lang: Lang) => languages[value]?.[lang === 'ar' ? 1 : 0] ?? value

export function ageFromDate(dob?: string, now = new Date()): number | null {
  if (!dob) return null
  const date = new Date(dob.slice(0, 10) + 'T00:00:00')
  if (!Number.isFinite(date.getTime()) || date > now) return null
  const birthdayPending = now.getMonth() < date.getMonth() || (now.getMonth() === date.getMonth() && now.getDate() < date.getDate())
  return now.getFullYear() - date.getFullYear() - (birthdayPending ? 1 : 0)
}

export const extraLanguages = (person: NormalCharacter) => (person.languages ?? []).filter(item => item.language !== person.motherTongue)

export interface RecruitmentContext {
  active: ActorRef | null
  normalId: string | null
  normals: NormalCharacter[]
  virtuals: VirtualCharacter[]
  entities: LegalEntity[]
  contactRequests: ContactRequest[]
}

/** Matches Directory's People scope: manual contacts and virtual communication-area peers. */
export function directoryActors(context: RecruitmentContext, actor: ActorRef): ActorRef[] {
  const key = actorKey(actor)
  const people = new Map<string, ActorRef>()
  const add = (ref: ActorRef) => {
    if (!relationDirectoryAllows(context, actor, ref)) return
    if (actorKey(ref) === key) return
    if (ref.kind === 'normal' ? !context.normals.some(person => person.id === ref.normalId) : !context.virtuals.some(role => role.id === ref.virtualId && role.status === 'active')) return
    people.set(actorKey(ref), ref.kind === 'normal' ? { kind: 'normal', normalId: ref.normalId } : { kind: 'virtual', virtualId: ref.virtualId })
  }
  for (const contact of context.contactRequests) {
    if (contact.status !== 'accepted') continue
    if (actorKey(contact.from) === key) add(contact.to)
    else if (actorKey(contact.to) === key) add(contact.from)
  }
  if (actor.kind === 'virtual') {
    const actingRole = context.virtuals.find(role => role.id === actor.virtualId && role.status === 'active')
    const area = context.entities.find(entity => entity.id === actingRole?.entityId)?.communicationAreaId
    if (area) for (const role of context.virtuals) {
      if (role.status === 'active' && context.entities.find(entity => entity.id === role.entityId)?.communicationAreaId === area) add({ kind: 'virtual', virtualId: role.id })
    }
  }
  return [...people.values()]
}

export function profileSectionVisible(person: NormalCharacter, section: keyof NormalCharacter['privacy'], context: RecruitmentContext): boolean {
  if (!context.active || !context.normalId) return false
  if (person.id === context.normalId) return true
  const privacy = person.privacy?.[section] ?? 'contacts'
  if (privacy === 'public') return true
  if (privacy === 'closed') return false
  return directoryActors(context, context.active).some(ref => ref.kind === 'normal' && ref.normalId === person.id)
}

/** Find Vacancy excludes drafts, closed posts and expired listings before any criteria matching. */
export function vacancyVisible(vacancy: Vacancy, context: RecruitmentContext, now = Date.now()): boolean {
  const active = context.active
  if (!active || !context.normalId || vacancy.status === 'draft' || vacancy.status === 'closed') return false
  if (vacancy.validUntil) {
    const until = new Date(vacancy.validUntil.slice(0, 10) + 'T23:59:59.999').getTime()
    if (!Number.isFinite(until) || until < now) return false
  }
  const visibility = vacancy.searchVisibility ?? 'public'
  if (visibility === 'public') return true
  if (active.kind === 'virtual' && context.virtuals.some(role => role.id === active.virtualId && role.status === 'active' && role.entityId === vacancy.entityId)) return true
  if (visibility === 'closed') return false
  return directoryActors(context, { kind: 'virtual', virtualId: vacancy.postedByVirtualId }).some(ref => actorKey(ref) === actorKey(active))
}
