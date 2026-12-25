import type { EntityClass } from '@/types'
import { CONCEPT_19_ENABLED } from '@/lib/concept19'

/** Classification is independent of the authorization profile. */
const BASE_CLASSES: readonly { value: EntityClass; en: string; ar: string }[] = [
  { value: 'org-admin', en: 'Org. Admin.', ar: 'مسؤول المؤسسة' },
  { value: 'com-admin', en: 'Com. Admin.', ar: 'مسؤول التواصل' },
  { value: 'business-admin', en: 'Business Admin.', ar: 'مسؤول الأعمال' },
  { value: 'hr-admin', en: 'HR Admin.', ar: 'مسؤول الموارد البشرية' },
  { value: 'advance', en: 'Advance', ar: 'متقدم' },
  { value: 'core', en: 'Core', ar: 'أساسي' },
  { value: 'regular', en: 'Regular', ar: 'عادي' },
]
const RELATION_CLASSES: readonly { value: EntityClass; en: string; ar: string }[] = [
  { value: 'vendor', en: 'Vendor', ar: 'مورد' },
  { value: 'admin-vendor', en: 'Admin. Vendor', ar: 'مسؤول الموردين' },
  { value: 'customer', en: 'Customer', ar: 'عميل' },
  { value: 'admin-customer', en: 'Admin. Customer', ar: 'مسؤول العملاء' },
  { value: 'gov-auth', en: 'Gov. Auth.', ar: 'جهة حكومية' },
  { value: 'admin-gov-auth', en: 'Admin. Gov. Auth.', ar: 'مسؤول الجهات الحكومية' },
  { value: 'other-relation', en: 'Other Relation', ar: 'علاقة أخرى' },
  { value: 'admin-other-relation', en: 'Admin. Other Relation', ar: 'مسؤول العلاقات الأخرى' },
]
const ALL_CLASSES = [...BASE_CLASSES, ...RELATION_CLASSES]
export const ENTITY_CLASS_OPTIONS = CONCEPT_19_ENABLED ? ALL_CLASSES : BASE_CLASSES

export function isEntityClass(value: unknown): value is EntityClass {
  return ALL_CLASSES.some(option => option.value === value)
}

/** Reading an older record never rewrites its stored value. */
export function normalizeEntityClass(value: unknown): EntityClass {
  return isEntityClass(value) ? value : 'regular'
}

export function entityClassLabel(value: unknown, lang: 'en' | 'ar' = 'en'): string {
  const option = ALL_CLASSES.find(item => item.value === normalizeEntityClass(value))!
  return option[lang]
}
