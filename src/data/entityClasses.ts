import type { EntityClass } from '@/types'

/** Classification is independent of the authorization profile. */
export const ENTITY_CLASS_OPTIONS: readonly { value: EntityClass; en: string; ar: string }[] = [
  { value: 'org-admin', en: 'Org. Admin.', ar: 'مسؤول المؤسسة' },
  { value: 'com-admin', en: 'Com. Admin.', ar: 'مسؤول التواصل' },
  { value: 'business-admin', en: 'Business Admin.', ar: 'مسؤول الأعمال' },
  { value: 'hr-admin', en: 'HR Admin.', ar: 'مسؤول الموارد البشرية' },
  { value: 'advance', en: 'Advance', ar: 'متقدم' },
  { value: 'core', en: 'Core', ar: 'أساسي' },
  { value: 'regular', en: 'Regular', ar: 'عادي' },
]

export function isEntityClass(value: unknown): value is EntityClass {
  return ENTITY_CLASS_OPTIONS.some(option => option.value === value)
}

/** Reading an older record never rewrites its stored value. */
export function normalizeEntityClass(value: unknown): EntityClass {
  return isEntityClass(value) ? value : 'regular'
}

export function entityClassLabel(value: unknown, lang: 'en' | 'ar' = 'en'): string {
  const option = ENTITY_CLASS_OPTIONS.find(item => item.value === normalizeEntityClass(value))!
  return option[lang]
}
