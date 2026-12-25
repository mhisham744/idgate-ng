import type { ActorRef, Group, NormalCharacter, StructureNode, VirtualCharacter } from '@/types'
import type { AdvertisingCriteria, AdvertisingInput, AdvertisingMedia, AnyChoice } from '@/types/advertising'
import type { RecruitmentContext } from '@/lib/recruitment'
import { ageFromDate, directoryActors, profileSectionVisible, RECRUITMENT_COUNTRIES, RECRUITMENT_LANGUAGES } from '@/lib/recruitment'
import { effectiveLinkStructure } from '@/lib/linkAccountData'
import { directoryAdminClass } from '@/lib/relationDirectory'
import { actorKey } from '@/lib/identity'
import { CONCEPT_18_ENABLED } from '@/lib/concept18'

export interface AdvertisingAudienceContext extends RecruitmentContext {
  groups: Group[]
  structures: StructureNode[]
  groupRecipients: (id: string) => ActorRef[]
  nodeRecipients: (id: string) => ActorRef[]
  canCommunicate: (from: ActorRef, to: ActorRef) => boolean
}

export const emptyAdvertisingCriteria = (): AdvertisingCriteria => ({
  gender: CONCEPT_18_ENABLED ? ['any'] : [], age: { mode: CONCEPT_18_ENABLED ? 'any' : '', from: '', to: '' },
  nationality1: CONCEPT_18_ENABLED ? ['any'] : [], nationality2: CONCEPT_18_ENABLED ? ['any'] : [], nationality3: CONCEPT_18_ENABLED ? ['any'] : [],
  residenceCountry: CONCEPT_18_ENABLED ? ['any'] : [], motherTongue: CONCEPT_18_ENABLED ? ['any'] : [],
  cities: [], schools: [], universities: [], postgraduates: [], phds: [], skills: [], professions: [], titles: [], industries: [],
})

/** Selecting Any clears specific values; selecting a value clears Any. */
export function exclusiveAny<T extends string>(previous: AnyChoice<T>, next: AnyChoice<T>): AnyChoice<T> {
  if (next.includes('any') && !previous.includes('any')) return ['any']
  return next.length > 1 ? next.filter(value => value !== 'any') : next
}

const validChoices = (value: unknown, allowed: readonly string[], any = true): boolean => Array.isArray(value) && value.length > 0 &&
  value.every(item => typeof item === 'string' && (allowed.includes(item) || (any && item === 'any'))) &&
  !(value.includes('any') && value.length > 1) && new Set(value).size === value.length
const textFields = ['cities', 'schools', 'universities', 'postgraduates', 'phds', 'skills', 'professions', 'titles', 'industries'] as const

export function validAdvertisingCriteria(criteria: AdvertisingCriteria): boolean {
  if (!criteria || !validChoices(criteria.gender, ['Male', 'Female']) ||
    ![criteria.nationality1, criteria.nationality2, criteria.nationality3, criteria.residenceCountry].every(value => validChoices(value, RECRUITMENT_COUNTRIES)) ||
    !validChoices(criteria.motherTongue, RECRUITMENT_LANGUAGES, CONCEPT_18_ENABLED)) return false
  const age = criteria.age
  if (!age || !['any', 'range'].includes(age.mode)) return false
  if (age.mode === 'range' && (![age.from, age.to].every(value => /^\d{1,3}$/.test(value) && Number(value) <= 120) || Number(age.from) > Number(age.to))) return false
  return textFields.every(key => Array.isArray(criteria[key]) && criteria[key].length <= 30 && criteria[key].every(value => typeof value === 'string' && !!value.trim() && value.length <= 150))
}

const choiceMatches = (value: string | undefined, choices: string[]) => choices.includes('any') || (!!value && choices.includes(value))
const alternatives = (value: string | undefined, choices: string[]) => !choices.length || choices.some(query =>
  (value ?? '').toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))

/** All filters match one person together; private sections never influence a match. */
export function matchesAdvertisingPerson(person: NormalCharacter, criteria: AdvertisingCriteria, context: RecruitmentContext, now = new Date()): boolean {
  const personalRequested = !criteria.gender.includes('any') || criteria.age.mode === 'range' ||
    [criteria.nationality1, criteria.nationality2, criteria.nationality3, criteria.residenceCountry].some(values => !values.includes('any')) || !!criteria.cities.length
  if (personalRequested && !profileSectionVisible(person, 'personalInfo', context)) return false
  if (!choiceMatches(person.gender, criteria.gender) || !choiceMatches(person.residenceCountry, criteria.residenceCountry)) return false
  if (![criteria.nationality1, criteria.nationality2, criteria.nationality3].every((choices, index) => choiceMatches(person.nationalities[index], choices))) return false
  if (criteria.age.mode === 'range') {
    const age = ageFromDate(person.dateOfBirth, now)
    if (age == null || age < Number(criteria.age.from) || age > Number(criteria.age.to)) return false
  }
  if (!alternatives(person.city, criteria.cities)) return false
  // Any language makes no claim about a person's private language information.
  if (!(CONCEPT_18_ENABLED && criteria.motherTongue.includes('any')) &&
    (!profileSectionVisible(person, 'languages', context) || !criteria.motherTongue.includes(person.motherTongue))) return false
  if ([criteria.schools, criteria.universities, criteria.postgraduates, criteria.phds].some(values => values.length) && !profileSectionVisible(person, 'education', context)) return false
  if (!alternatives(person.education?.school, criteria.schools) || !alternatives(person.education?.university, criteria.universities) ||
    !alternatives(person.education?.postgraduate, criteria.postgraduates) || !alternatives(person.education?.phd, criteria.phds)) return false
  if ([criteria.skills, criteria.professions, criteria.titles, criteria.industries].some(values => values.length) && !profileSectionVisible(person, 'career', context)) return false
  return alternatives(person.career?.specialtiesSkills, criteria.skills) && alternatives(person.career?.profession, criteria.professions) &&
    alternatives(person.career?.title, criteria.titles) && alternatives(person.career?.industry, criteria.industries)
}

function activeHosts(role: VirtualCharacter, context: RecruitmentContext): NormalCharacter[] {
  const ids = role.links ? role.links.filter(link => link.status === 'active').map(link => link.normalId) : role.linkedNormalId ? [role.linkedNormalId] : []
  return context.normals.filter(person => ids.includes(person.id))
}

/** Validate group/node selections against the same Directory scope shown in the picker. */
export function allowedDirectoryGroups(context: AdvertisingAudienceContext): Set<string> {
  const active = context.active
  if (!active) return new Set()
  if (active.kind === 'virtual' && directoryAdminClass(context.virtuals.find(item => item.id === active.virtualId))) return new Set()
  const key = actorKey(active), result = new Set<string>()
  for (const group of context.groups) {
    if ((active.kind === 'virtual' ? group.ownerVirtualId === active.virtualId : group.ownerNormalId === active.normalId) ||
      context.groupRecipients(group.id).some(ref => actorKey(ref) === key)) result.add(group.id)
  }
  if (active.kind === 'virtual') {
    const role = context.virtuals.find(item => item.id === active.virtualId)
    for (const ownId of Object.values(role ? effectiveLinkStructure(role, active.hostNormalId ?? context.normalId) : {})) {
      const own = context.structures.find(item => item.id === ownId)
      if (!own) continue
      result.add('node:' + own.id)
      for (const node of context.structures) if (node.parentId === own.id && node.kind === own.kind && node.entityId === own.entityId) result.add('node:' + node.id)
    }
  }
  return result
}

/** No arbitrary recipient list is accepted by Send: availability and matches are recomputed. */
export function advertisingRecipients(input: AdvertisingInput, context: AdvertisingAudienceContext, now = new Date()): ActorRef[] {
  const active = context.active
  if (!active || !validAdvertisingCriteria(input.criteria) || !Array.isArray(input.to) || !Array.isArray(input.groupIds)) return []
  const directory = directoryActors(context, active), allowed = new Set(directory.map(actorKey))
  const allowedGroupIds = allowedDirectoryGroups(context)
  if (input.groupIds.some(id => !allowedGroupIds.has(id)) || input.to.some(ref => !ref || !['normal', 'virtual'].includes(ref.kind) || !allowed.has(actorKey(ref)))) return []
  const selected = input.to.length || input.groupIds.length ? [
    ...input.to, ...input.groupIds.flatMap(id => id.startsWith('node:') ? context.nodeRecipients(id.slice(5)) : context.groupRecipients(id)),
  ] : directory
  const unique = new Map<string, ActorRef>()
  for (const ref of selected) {
    if (actorKey(ref) === actorKey(active) || !context.canCommunicate(active, ref)) continue
    // Group and node membership deliberately expands beyond direct People entries,
    // just as the message and notification recipient pickers do.
    if (ref.kind === 'normal') {
      const person = context.normals.find(item => item.id === ref.normalId)
      if (person && matchesAdvertisingPerson(person, input.criteria, context, now)) unique.set(actorKey(ref), { kind: 'normal', normalId: person.id })
    } else {
      const role = context.virtuals.find(item => item.id === ref.virtualId && item.status === 'active')
      if (role && context.entities.some(item => item.id === role.entityId && item.status === 'active') &&
        activeHosts(role, context).some(person => matchesAdvertisingPerson(person, input.criteria, context, now))) unique.set(actorKey(ref), { kind: 'virtual', virtualId: role.id })
    }
  }
  return [...unique.values()]
}

export function validAdvertisingMedia(media: AdvertisingMedia | undefined): boolean {
  return !media || (typeof media.id === 'string' && /^[a-f0-9]{48}$/.test(media.id) && media.url === '/api/media?id=' + media.id &&
    Number.isInteger(media.size) && media.size > 0 && media.size <= 3 * 1024 * 1024 && typeof media.name === 'string' && !!media.name.trim() && media.name.length <= 200 &&
    (media.kind === 'image' ? ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(media.type) :
      media.kind === 'video' && ['video/mp4', 'video/quicktime', 'video/webm'].includes(media.type) && Number.isFinite(media.duration) && media.duration! > 0 && media.duration! <= 10))
}
