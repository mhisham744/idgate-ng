import type { ActorRef, ContactRequest, LegalEntity, NormalCharacter, Vacancy, VirtualCharacter } from '@/types'
import { actorKey, virtualAddress } from '@/lib/identity'
import { ageFromDate, directoryActors, extraLanguages, FLUENCY_LEVELS, RECRUITMENT_COUNTRIES, RECRUITMENT_LANGUAGES } from '@/lib/recruitment'
import { INDUSTRY_LABELS } from '@/data/reference'

type Context = {
  active: ActorRef | null
  normalId: string | null
  normals: NormalCharacter[]
  virtuals: VirtualCharacter[]
  entities: LegalEntity[]
  contactRequests: ContactRequest[]
}

export function vacancyAuthorIsActive(context: Context, virtualId: string): boolean {
  const role = context.virtuals.find(item => item.id === virtualId && item.status === 'active')
  if (!role || !context.normalId) return false
  const link = role.links?.find(item => item.normalId === context.normalId)
  return link ? link.status === 'active' : role.linkedNormalId === context.normalId
}

const editableKeys = [
  'title', 'description', 'country', 'city', 'location', 'industry', 'workingHours', 'workingLocation',
  'requiredQualification', 'requiredSkills', 'mandatoryRequirements', 'keyResponsibilities', 'whatWeOffer',
  'prefGender', 'prefAgeFrom', 'prefAgeTo', 'prefNationalities', 'prefResidence', 'prefMotherTongue',
  'prefLanguage1', 'prefLanguage1Level', 'prefLanguage2', 'prefLanguage2Level',
  'searchVisibility', 'validUntil', 'notificationAlert', 'directoryAlerts',
] as const

/** Keep lifecycle and creator fields out of every draft edit, including imported payloads. */
export function editableVacancyFields(input: Partial<Vacancy>): Partial<Vacancy> {
  const out: Partial<Vacancy> = {}
  for (const key of editableKeys) {
    if (Object.prototype.hasOwnProperty.call(input, key)) {
      const value = input[key]
      ;(out as Record<string, unknown>)[key] = typeof value === 'string' ? value.trim() : value
    }
  }
  return out
}

export function vacancyFieldsValid(v: Partial<Vacancy>, publishing = false): boolean {
  if (![v.title, v.description, v.country, v.city].every(value => typeof value === 'string' && value.trim())) return false
  if (!['full-time', 'part-time'].includes(v.workingHours ?? '') || !['on-site', 'remote'].includes(v.workingLocation ?? '')) return false
  if (!v.validUntil || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(v.validUntil)) return false
  const date = new Date(v.validUntil + 'T23:59:59')
  const [year, month, day] = v.validUntil.split('-').map(Number)
  if (!Number.isFinite(date.getTime()) || date.getFullYear() !== year || date.getMonth() + 1 !== month || date.getDate() !== day) return false
  if (publishing && date.getTime() < Date.now()) return false
  if ([v.prefAgeFrom, v.prefAgeTo].some(age => age != null && (!Number.isInteger(age) || age < 0 || age > 130))) return false
  if (v.prefAgeFrom != null && v.prefAgeTo != null && v.prefAgeFrom > v.prefAgeTo) return false
  if (v.prefGender && !['Male', 'Female'].includes(v.prefGender)) return false
  if ([...(v.prefNationalities ?? []), ...(v.prefResidence ?? [])].some(value => !RECRUITMENT_COUNTRIES.includes(value))) return false
  if ([v.prefMotherTongue, v.prefLanguage1, v.prefLanguage2].some(value => value && !RECRUITMENT_LANGUAGES.includes(value))) return false
  if ([v.prefLanguage1Level, v.prefLanguage2Level].some(value => value && !FLUENCY_LEVELS.includes(value))) return false
  if ((v.prefLanguage1Level && !v.prefLanguage1) || (v.prefLanguage2Level && !v.prefLanguage2)) return false
  if (v.searchVisibility && !['public', 'directory', 'closed'].includes(v.searchVisibility)) return false
  return true
}

/** Snapshot the creator's message address, keeping the virtual position stable. */
export function vacancyMessageAddress(context: Context, virtualId: string): string {
  const creator = context.virtuals.find(v => v.id === virtualId)
  const organization = creator && context.entities.find(e => e.id === creator.entityId)
  if (!creator || !organization) return ''
  const mine = context.normalId && (creator.linkedNormalId === context.normalId || creator.links?.some(link => link.normalId === context.normalId && link.status === 'active'))
  const hostId = mine ? context.normalId : creator.linkedNormalId
  const host = context.normals.find(n => n.id === hostId)
  return virtualAddress({ ...creator, linkedNormalId: host?.id ?? null }, organization, host)
}

/** A saved Directory alert is always rechecked against the original creator's Directory. */
export function validDirectoryAlerts(context: Context, virtualId: string, requested: ActorRef[] = []): ActorRef[] {
  const allowed = new Map(directoryActors(context, { kind: 'virtual', virtualId }).map(ref => [actorKey(ref), ref]))
  const seen = new Set<string>()
  return requested.flatMap(ref => {
    const key = actorKey(ref)
    const canonical = allowed.get(key)
    if (!canonical || seen.has(key)) return []
    if (canonical.kind === 'normal' && !context.normals.some(n => n.id === canonical.normalId)) return []
    if (canonical.kind === 'virtual' && !context.virtuals.some(v => v.id === canonical.virtualId && v.status === 'active')) return []
    seen.add(key)
    return [canonical]
  })
}

export function vacancyAlertsEnabled(context: Context, ref: ActorRef): boolean {
  if (ref.kind === 'normal') return context.normals.some(n => n.id === ref.normalId && n.vacancyNotification)
  const virtual = context.virtuals.find(v => v.id === ref.virtualId && v.status === 'active')
  if (!virtual) return false
  const hosts = new Set((virtual.links ?? []).filter(link => link.status === 'active').map(link => link.normalId))
  if (virtual.linkedNormalId && !virtual.links?.some(link => link.normalId === virtual.linkedNormalId && link.status !== 'active')) hosts.add(virtual.linkedNormalId)
  return context.normals.some(n => hosts.has(n.id) && n.vacancyNotification)
}

export function candidateMatchesVacancy(person: NormalCharacter, vacancy: Vacancy): boolean {
  if (!person.vacancyNotification) return false
  if (vacancy.prefGender && person.gender !== vacancy.prefGender) return false
  const age = ageFromDate(person.dateOfBirth)
  if (vacancy.prefAgeFrom != null && (age == null || age < vacancy.prefAgeFrom)) return false
  if (vacancy.prefAgeTo != null && (age == null || age > vacancy.prefAgeTo)) return false
  if (vacancy.prefNationalities?.length && !person.nationalities.some(value => vacancy.prefNationalities!.includes(value))) return false
  if (vacancy.prefResidence?.length && !vacancy.prefResidence.includes(person.residenceCountry)) return false
  if (vacancy.prefMotherTongue && vacancy.prefMotherTongue !== person.motherTongue) return false
  const extra = extraLanguages(person)
  for (const [language, level, actual] of [
    [vacancy.prefLanguage1, vacancy.prefLanguage1Level, extra[0]],
    [vacancy.prefLanguage2, vacancy.prefLanguage2Level, extra[1]],
  ] as const) {
    if (language && actual?.language !== language) return false
    if (level && (!actual || FLUENCY_LEVELS.indexOf(actual.level) < FLUENCY_LEVELS.indexOf(level))) return false
  }
  return true
}

/** One complete Job Details body is sent in a private one-recipient thread. */
export function vacancyAlertBody(v: Vacancy, organization: string, lang: 'en' | 'ar'): string {
  const L = (en: string, ar: string) => lang === 'ar' ? ar : en
  const rows: [string, string | undefined][] = [
    [L('Organization', 'المؤسسة'), organization], [L('Job name', 'اسم الوظيفة'), v.title],
    [L('Job description', 'وصف الوظيفة'), v.description], [L('Country', 'الدولة'), v.country], [L('City', 'المدينة'), v.city],
    [L('Working hours', 'ساعات العمل'), v.workingHours === 'full-time' ? L('Full Time', 'دوام كامل') : v.workingHours === 'part-time' ? L('Part Time', 'دوام جزئي') : undefined],
    [L('Working location', 'مكان العمل'), v.workingLocation === 'on-site' ? L('On site', 'في الموقع') : v.workingLocation === 'remote' ? L('Remote', 'عن بُعد') : undefined],
    [L('Industry', 'المجال'), v.industry ? INDUSTRY_LABELS[v.industry]?.[lang] : undefined],
    [L('Required qualification', 'المؤهل المطلوب'), v.requiredQualification], [L('Required skills', 'المهارات المطلوبة'), v.requiredSkills],
    [L('Mandatory requirements', 'متطلبات إلزامية'), v.mandatoryRequirements], [L('Key responsibilities', 'المسؤوليات الرئيسية'), v.keyResponsibilities],
    [L('What we offer', 'ما نقدمه'), v.whatWeOffer], [L('Message address', 'عنوان المراسلة'), v.messageAddress],
  ]
  return rows.map(([label, value]) => label + ': ' + (value || L('Not specified', 'غير محدد'))).join('\n\n')
}
