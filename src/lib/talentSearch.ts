import type { ActorRef, ContactRequest, Country, Language, LegalEntity, NormalCharacter, VirtualCharacter, VirtualLink } from '@/types'
import { ageFromDate, extraLanguages, profileSectionVisible } from '@/lib/recruitment'
import type { Fluency } from '@/lib/recruitment'

export interface TalentContext {
  active: ActorRef | null
  normalId: string | null
  normals: NormalCharacter[]
  virtuals: VirtualCharacter[]
  entities: LegalEntity[]
  contactRequests: ContactRequest[]
}

export interface TalentCriteria {
  firstName: string
  middleName: string
  surname: string
  gender: '' | 'Male' | 'Female'
  ageFrom: string
  ageTo: string
  nationality: '' | Country
  residence: '' | Country
  city: string
  title: string
  profession: string
  industry: string
  skills: string
  motherTongues: Language[]
  language1: Language[]
  language1Level: '' | Fluency
  language2: Language[]
  language2Level: '' | Fluency
  internalCodes: string[]
  mobiles: string[]
  emails: string[]
  schools: string[]
  universities: string[]
  postgraduates: string[]
  phds: string[]
  certifications: string[]
  targetJobs: string[]
  positions: string[]
  organizations: string[]
}

export const emptyTalentCriteria = (): TalentCriteria => ({
  firstName: '', middleName: '', surname: '', gender: '', ageFrom: '', ageTo: '',
  nationality: '', residence: '', city: '', title: '', profession: '', industry: '', skills: '',
  motherTongues: [], language1: [], language1Level: '', language2: [], language2Level: '',
  internalCodes: [], mobiles: [], emails: [], schools: [], universities: [], postgraduates: [],
  phds: [], certifications: [], targetJobs: [], positions: [], organizations: [],
})

export function validTalentAge(criteria: Pick<TalentCriteria, 'ageFrom' | 'ageTo'>): boolean {
  const valid = (value: string) => !value || (/^[0-9]+$/.test(value) && Number.isSafeInteger(Number(value)))
  return valid(criteria.ageFrom) && valid(criteria.ageTo) &&
    (!criteria.ageFrom || !criteria.ageTo || Number(criteria.ageFrom) <= Number(criteria.ageTo))
}

const normalized = (value?: string) => (value ?? '').trim().toLocaleLowerCase()
const textMatch = (value: string | undefined, query: string) => !query.trim() || normalized(value).includes(normalized(query))
const alternatives = (value: string | undefined, entries: string[], exact = false) => {
  const queries = entries.map(normalized).filter(Boolean)
  return queries.length === 0 || queries.some(query => exact ? normalized(value) === query : normalized(value).includes(query))
}
const present = (entries: string[]) => entries.some(value => value.trim())
const fluencyRank: Record<Fluency, number> = { Basic: 0, Average: 1, Fluent: 2 }

/** The same visible employment records drive both role filters and profile details. */
export function talentRoles(person: NormalCharacter, context: TalentContext): { virtual: VirtualCharacter; link: VirtualLink; organization?: LegalEntity }[] {
  if (!profileSectionVisible(person, 'career', context)) return []
  const own = person.id === context.normalId
  return context.virtuals.flatMap(virtual => {
    const link = virtual.links?.find(item => item.normalId === person.id) ??
      (virtual.linkedNormalId === person.id ? {
        normalId: person.id, status: virtual.status, connectedAt: virtual.connectedAt, disconnectedAt: virtual.disconnectedAt,
      } : undefined)
    if (!link || link.status === 'waiting' || link.status === 'rejected') return []
    if (!own && link.status !== 'active' && !virtual.displayHistory) return []
    return [{ virtual, link, organization: context.entities.find(entity => entity.id === virtual.entityId) }]
  }).sort((a, b) => (b.link.connectedAt ?? b.virtual.createdAt).localeCompare(a.link.connectedAt ?? a.virtual.createdAt))
}

/** OR within each multi-value field; AND between fields. Private sections never influence a match. */
export function matchesTalent(person: NormalCharacter, criteria: TalentCriteria, context: TalentContext, now = new Date()): boolean {
  if (!context.active || !validTalentAge(criteria) || !profileSectionVisible(person, 'personalInfo', context)) return false
  if (!textMatch(person.firstName, criteria.firstName) || !textMatch(person.middleName, criteria.middleName) || !textMatch(person.surname, criteria.surname)) return false
  if (criteria.gender && person.gender !== criteria.gender) return false
  const age = ageFromDate(person.dateOfBirth, now)
  if (criteria.ageFrom && (age == null || age < Number(criteria.ageFrom))) return false
  if (criteria.ageTo && (age == null || age > Number(criteria.ageTo))) return false
  if (criteria.nationality && !person.nationalities.includes(criteria.nationality)) return false
  if (criteria.residence && person.residenceCountry !== criteria.residence) return false
  if (!textMatch(person.city, criteria.city) || !alternatives(person.internalCode, criteria.internalCodes, true)) return false

  const contactsRequested = present(criteria.mobiles) || present(criteria.emails)
  if (contactsRequested) {
    if (!profileSectionVisible(person, 'contactsInfo', context)) return false
    const digits = (value: string) => value.replace(/[^0-9]/g, '')
    const phones = criteria.mobiles.filter(value => value.trim())
    if (phones.length && !phones.some(value => digits(value) && digits(value) === digits(person.contacts.mobile))) return false
    if (!alternatives(person.contacts.email, criteria.emails, true)) return false
  }

  const languagesRequested = criteria.motherTongues.length || criteria.language1.length || criteria.language2.length || criteria.language1Level || criteria.language2Level
  if (languagesRequested) {
    if (!profileSectionVisible(person, 'languages', context)) return false
    if (criteria.motherTongues.length && !criteria.motherTongues.includes(person.motherTongue)) return false
    const extras = extraLanguages(person)
    for (const [index, languages, minimum] of [[0, criteria.language1, criteria.language1Level], [1, criteria.language2, criteria.language2Level]] as const) {
      if (!languages.length && !minimum) continue
      const item = extras[index]
      if (!item || (languages.length && !languages.includes(item.language))) return false
      if (minimum && fluencyRank[item.level] < fluencyRank[minimum]) return false
    }
  }

  const educationRequested = [criteria.schools, criteria.universities, criteria.postgraduates, criteria.phds, criteria.certifications].some(present)
  if (educationRequested) {
    if (!profileSectionVisible(person, 'education', context)) return false
    if (!alternatives(person.education?.school, criteria.schools) || !alternatives(person.education?.university, criteria.universities) ||
      !alternatives(person.education?.postgraduate, criteria.postgraduates) || !alternatives(person.education?.phd, criteria.phds) ||
      !alternatives(person.career?.trainingCertifications, criteria.certifications)) return false
  }

  const careerRequested = [criteria.title, criteria.profession, criteria.industry, criteria.skills].some(value => value.trim()) ||
    [criteria.targetJobs, criteria.positions, criteria.organizations].some(present)
  if (careerRequested) {
    if (!profileSectionVisible(person, 'career', context)) return false
    if (!textMatch(person.career?.title, criteria.title) || !textMatch(person.career?.profession, criteria.profession) ||
      !textMatch(person.career?.industry, criteria.industry) || !textMatch(person.career?.specialtiesSkills, criteria.skills) ||
      !alternatives(person.career?.targetJob, criteria.targetJobs)) return false
    if ((present(criteria.positions) || present(criteria.organizations)) && !talentRoles(person, context).some(role =>
      alternatives(role.virtual.positionName, criteria.positions) && alternatives(role.organization?.commercialName, criteria.organizations))) return false
  }
  return true
}
