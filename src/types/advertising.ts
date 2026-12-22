import type { ActorRef, Country, Language } from './index.js'

export type AdvertisingType = 'advertising' | 'publishing'
export type AnyChoice<T extends string> = (T | 'any')[]
export interface AdvertisingCriteria {
  gender: AnyChoice<'Male' | 'Female'>
  age: { mode: '' | 'any' | 'range'; from: string; to: string }
  nationality1: AnyChoice<Country>
  nationality2: AnyChoice<Country>
  nationality3: AnyChoice<Country>
  residenceCountry: AnyChoice<Country>
  motherTongue: AnyChoice<Language>
  cities: string[]
  schools: string[]
  universities: string[]
  postgraduates: string[]
  phds: string[]
  skills: string[]
  professions: string[]
  titles: string[]
  industries: string[]
}

/** Durable URL only: uploaded bytes never enter the shared workspace snapshot. */
export interface AdvertisingMedia {
  id: string
  url: string
  kind: 'image' | 'video'
  type: string
  size: number
  name: string
  duration?: number
}

export interface AdvertisingPost {
  type: AdvertisingType
  title: string
  media?: AdvertisingMedia
}

export interface AdvertisingInput {
  type: AdvertisingType
  title: string
  to: ActorRef[]
  /** Real group ids or node:<nodeId>, matching the shared Directory picker. */
  groupIds: string[]
  criteria: AdvertisingCriteria
  media?: AdvertisingMedia
}
