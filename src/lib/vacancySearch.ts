import type { Country, Language, Vacancy } from '@/types'
import type { Fluency } from '@/lib/recruitment'

export interface VacancySearchCriteria {
  organization: string
  jobName: string
  description: string
  country: string
  city: string
  workingHours: '' | 'full-time' | 'part-time'
  workingLocation: '' | 'on-site' | 'remote'
  requiredQualification: string
  requiredSkills: string
  mandatoryRequirements: string
  keyResponsibilities: string
  gender: '' | 'Male' | 'Female'
  ageFrom: string
  ageTo: string
  nationalities: Country[]
  residence: Country[]
  motherTongue: '' | Language
  language1: '' | Language
  language1Level: '' | Fluency
  language2: '' | Language
  language2Level: '' | Fluency
}

export const EMPTY_VACANCY_SEARCH: VacancySearchCriteria = {
  organization: '', jobName: '', description: '', country: '', city: '',
  workingHours: '', workingLocation: '', requiredQualification: '', requiredSkills: '',
  mandatoryRequirements: '', keyResponsibilities: '', gender: '', ageFrom: '', ageTo: '',
  nationalities: [], residence: [], motherTongue: '', language1: '', language1Level: '',
  language2: '', language2Level: '',
}

export function validVacancySearch(criteria: VacancySearchCriteria): boolean {
  const ages = [criteria.ageFrom.trim(), criteria.ageTo.trim()].filter(Boolean)
  if (ages.some(age => !Number.isInteger(Number(age)) || Number(age) < 0 || Number(age) > 120)) return false
  if (criteria.ageFrom.trim() && criteria.ageTo.trim() && Number(criteria.ageFrom) > Number(criteria.ageTo)) return false
  if (criteria.language1Level && !criteria.language1) return false
  if (criteria.language2Level && !criteria.language2) return false
  return true
}

const contains = (value: string | undefined, query: string) =>
  !query.trim() || (value ?? '').toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
const FLUENCY_RANK: Record<Fluency, number> = { Basic: 0, Average: 1, Fluent: 2 }

function languageMatches(preferred: Language | undefined, minimum: Fluency | undefined, language: Language | '', level: Fluency | '') {
  if (!language || !preferred) return true
  if (preferred !== language) return false
  return !level || !minimum || FLUENCY_RANK[level] >= FLUENCY_RANK[minimum]
}

/** Optional candidate criteria match unrestricted vacancies as well as compatible preferences. */
export function matchesVacancySearch(vacancy: Vacancy, criteria: VacancySearchCriteria, organization: string): boolean {
  if (!validVacancySearch(criteria)) return false
  if (!contains(organization, criteria.organization) || !contains(vacancy.title, criteria.jobName) ||
    !contains(vacancy.description, criteria.description) || !contains(vacancy.country, criteria.country) ||
    !contains(vacancy.city || vacancy.location, criteria.city) || !contains(vacancy.requiredQualification, criteria.requiredQualification) ||
    !contains(vacancy.requiredSkills, criteria.requiredSkills) || !contains(vacancy.mandatoryRequirements, criteria.mandatoryRequirements) ||
    !contains(vacancy.keyResponsibilities, criteria.keyResponsibilities)) return false
  if (criteria.workingHours && vacancy.workingHours !== criteria.workingHours) return false
  if (criteria.workingLocation && vacancy.workingLocation !== criteria.workingLocation) return false
  if (criteria.gender && vacancy.prefGender && vacancy.prefGender !== criteria.gender) return false
  if (criteria.ageFrom.trim() || criteria.ageTo.trim()) {
    // One entry means an exact age; two entries describe an inclusive range.
    const from = Number(criteria.ageFrom.trim() || criteria.ageTo.trim())
    const to = Number(criteria.ageTo.trim() || criteria.ageFrom.trim())
    if ((vacancy.prefAgeFrom ?? 0) > to || (vacancy.prefAgeTo ?? Infinity) < from) return false
  }
  if (criteria.nationalities.length && vacancy.prefNationalities?.length &&
    !criteria.nationalities.some(country => vacancy.prefNationalities!.includes(country))) return false
  if (criteria.residence.length && vacancy.prefResidence?.length &&
    !criteria.residence.some(country => vacancy.prefResidence!.includes(country))) return false
  if (criteria.motherTongue && vacancy.prefMotherTongue && criteria.motherTongue !== vacancy.prefMotherTongue) return false
  return languageMatches(vacancy.prefLanguage1, vacancy.prefLanguage1Level, criteria.language1, criteria.language1Level) &&
    languageMatches(vacancy.prefLanguage2, vacancy.prefLanguage2Level, criteria.language2, criteria.language2Level)
}
