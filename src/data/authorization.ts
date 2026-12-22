import { CONCEPT_17_ENABLED } from '@/lib/concept17'
import type { PermissionSet, Profile, TransactionKey } from '@/types'
import type { BL } from '@/data/reference'
import { CONCEPT_16_ENABLED } from '@/lib/concept16'

export interface AuthorizationItem { id: string; label: BL; key?: TransactionKey; children?: AuthorizationItem[] }
export interface AuthorizationSection { id: string; label: BL; items: AuthorizationItem[] }
const leaf = (key: TransactionKey, en: string, ar: string): AuthorizationItem => ({ id: key, key, label: { en, ar } })
const group = (id: string, en: string, ar: string, children: AuthorizationItem[], key?: TransactionKey): AuthorizationItem => ({ id, key, label: { en, ar }, children })

/** Profile-only hierarchy. Tool visibility does not remove its authorization record. */
export const AUTHORIZATION_SECTIONS: AuthorizationSection[] = [
 { id: 'home', label: { en: 'Home', ar: 'الرئيسية' }, items: [
  leaf('post.send', 'Send New Post', 'نشر منشور جديد'), leaf('post.react', 'Reaction', 'تفاعل'), leaf('post.comment', 'Comment', 'تعليق'),
  leaf('post.forward', 'Forward', 'إعادة توجيه'), leaf('post.save', 'Save', 'حفظ'), leaf('post.follow', 'Follow', 'متابعة'),
 ] },
 { id: 'messages', label: { en: 'Messages', ar: 'الرسائل' }, items: [
  leaf('msg.send', 'Send New Message', 'إرسال رسالة جديدة'), leaf('msg.reply', 'Reply', 'رد'), leaf('msg.replyAll', 'Reply to All', 'رد على الجميع'),
  leaf('msg.forward', 'Forward', 'إعادة توجيه'), leaf('msg.delete', 'Delete', 'حذف'), leaf('msg.save', 'Save', 'حفظ'),
  leaf('msg.move', 'Move', 'نقل'), leaf('msg.schedule', 'Schedule send', 'جدولة الإرسال'),
 ] },
 { id: 'tools', label: { en: 'Tools', ar: 'الأدوات' }, items: [
  group('notification', 'Notification', 'الإشعارات', [
   leaf('note.task', 'Task Note', 'إفادة مهمة'), leaf('note.calendar', 'Calendar Note', 'إفادة موعد'), leaf('note.offer', 'Offer Note', 'إفادة عرض'),
   leaf('note.event', 'Event Note', 'إفادة حدث'), leaf('note.training', 'Training / Course Note', 'إفادة تدريب / دورة'),
   leaf('note.tender', 'Tender / Purchase order Note', 'إفادة مناقصة / أمر شراء'), leaf('note.other', 'Other Note', 'إفادة أخرى'),
  ]),
  group('valuation', 'Valuation', 'التقييم', [
   leaf('tool.valuation.subject', 'Subject', 'موضوع'), leaf('tool.valuation.event', 'Event', 'حدث'), leaf('tool.valuation.project', 'Project', 'مشروع'),
   leaf('tool.valuation.decision', 'Decision', 'قرار'), leaf('tool.valuation.performance', 'Performance', 'أداء'),
   leaf('tool.valuation.improvement', 'Improvement', 'تحسين'), leaf('tool.valuation.others', 'Others', 'أخرى'),
  ]),
  group('voting', 'Voting', 'التصويت', [
   leaf('tool.voting.statements', 'Statements', 'إفادات'), leaf('tool.voting.reports', 'Reports', 'تقارير'), leaf('tool.voting.items', 'Items', 'بنود'),
   leaf('tool.voting.clauses', 'Clauses', 'فقرات'), leaf('tool.voting.articles', 'Articles', 'مواد'), leaf('tool.voting.others', 'Others', 'أخرى'),
  ]),
  group('election', 'Election', 'الانتخاب', [
   leaf('tool.election.persons', 'Persons', 'أشخاص'), leaf('tool.election.groups', 'Groups', 'مجموعات'),
   leaf('tool.election.committees', 'Committees', 'لجان'), leaf('tool.election.list', 'List', 'قائمة'), leaf('tool.election.other', 'Other', 'أخرى'),
  ]),
  ...(CONCEPT_17_ENABLED ? [leaf('tool.announcement', 'Announcement', 'إعلان رسمي')] : []),
  leaf('tool.idgatePass', 'IDGate Pass', 'تصريح IDGate'), leaf('tool.idgateNote', 'IDGate Note', 'ملاحظة IDGate'),
  leaf('tool.complaint', 'Complaint Note', 'إفادة شكوى'), leaf('tool.meeting', 'Meeting request', 'طلب اجتماع'), leaf('tool.conference', 'Conference call', 'مكالمة جماعية'),
  leaf('tool.createVacancy', 'Create vacancy', 'إنشاء وظيفة'), leaf('tool.displayVacancy', 'Find Vacancy', 'البحث عن وظيفة'), leaf('tool.talentAcquisition', 'Talent Acquisition', 'استقطاب المواهب'),
  leaf('tool.advertising', 'Advertising', 'الإعلان'), leaf('tool.publishing', 'Publish Note', 'إفادة نشر'), leaf('tool.location', 'Location', 'الموقع'),
  leaf('tool.camera', 'Camera', 'الكاميرا'), leaf('tool.videos', 'Video', 'الفيديو'), leaf('tool.calculator', 'Calculator', 'الآلة الحاسبة'), leaf('tool.converter', 'Converter', 'المحوّل'),
 ] },
 { id: 'settings', label: { en: 'Settings', ar: 'الإعدادات' }, items: [
  leaf('settings.communicationArea', 'Create Communication Areas', 'إنشاء مناطق التواصل'),
  group('organization', 'Register an organization', 'تسجيل مؤسسة', [
   leaf('admin.organization.display', 'Display an organization', 'عرض مؤسسة'),
   leaf('admin.structure.create', 'Create Communication Structure', 'إنشاء هيكل التواصل'), leaf('admin.structure.display', 'Display Communication Structure', 'عرض هيكل التواصل'), leaf('admin.structure.edit', 'Edit Communication Structure', 'تعديل هيكل التواصل'),
   leaf('admin.profile.create', 'Create Authorization Profile', 'إنشاء ملف الصلاحيات'), leaf('admin.profile.display', 'Display Authorization Profile', 'عرض ملف الصلاحيات'), leaf('admin.profile.edit', 'Edit Authorization Profile', 'تعديل ملف الصلاحيات'),
   leaf('admin.position.create', 'Create Position', 'إنشاء منصب'), leaf('admin.position.display', 'Display Position', 'عرض منصب'), leaf('admin.position.edit', 'Edit Position', 'تعديل منصب'),
   leaf('admin.createVirtualAccount', 'Create Virtual Entity', 'إنشاء كيان افتراضي'), leaf('admin.virtual.display', 'Display Virtual Entity', 'عرض كيان افتراضي'), leaf('admin.virtual.edit', 'Edit Virtual Entity', 'تعديل كيان افتراضي'),
   leaf('admin.virtual.block', 'Block / Unblock Virtual Entity', 'حظر / إلغاء حظر كيان افتراضي'),
   leaf('admin.account.unlink', 'Unlink Virtual Account', 'إلغاء ربط حساب افتراضي'), leaf('admin.account.block', 'Block / Unblock Virtual Account', 'حظر / إلغاء حظر حساب افتراضي'),
   leaf('admin.account.delegation.edit', 'Edit Delegation in Virtual Account', 'تعديل تفويض الحساب الافتراضي'), leaf('admin.account.delegation.delete', 'Delete Delegation in Virtual Account', 'حذف تفويض الحساب الافتراضي'),
   leaf('admin.delegation.create', 'Create delegation', 'إنشاء تفويض'), leaf('admin.delegation.edit', 'Edit Delegation', 'تعديل تفويض'),
   ...(CONCEPT_16_ENABLED ? [leaf('admin.marketingServices.edit', 'Edit Marketing Services', 'تعديل خدمات التسويق')] : []),
  ], 'settings.registerOrganization'),
  leaf('admin.createLinkRequest', 'Create Link Request', 'إنشاء طلب ربط'), leaf('admin.acceptLinkRequest', 'Accept Link Request', 'قبول طلب ربط'),
  leaf('tool.contactRequest', 'Create Contact Request', 'إنشاء طلب تواصل'),
  group('groups', 'Create Group', 'إنشاء مجموعة', [leaf('admin.group.display', 'Display Group', 'عرض مجموعة'), leaf('admin.group.edit', 'Edit Group', 'تعديل مجموعة'), leaf('admin.group.delete', 'Delete Group', 'حذف مجموعة')], 'admin.createGroupVirtual'),
  leaf('tool.delegationDisplay', 'Delegation Share', 'مشاركة التفويض'), leaf('tool.tawkeel', CONCEPT_17_ENABLED ? 'Mandate' : 'Digital Tawkeel', CONCEPT_17_ENABLED ? 'التوكيل' : 'التوكيل الرقمي'),
  leaf('settings.news', 'Information, News & Report', 'المعلومات والأخبار والتقارير'), leaf('settings.unifiedInbox', 'Unified inbox Function', 'البريد الموحد'),
 ] },
 { id: 'administration', label: { en: 'Administration', ar: 'الإدارة' }, items: [
  leaf('tool.wallet', 'Credential Wallet', 'محفظة الشهادات'), leaf('tool.verifyCredential', 'Verify with IDGate', 'التحقق عبر IDGate'),
  leaf('tool.issueCredential', 'Issue Credential', 'إصدار شهادة'), leaf('tool.requestToPay', 'Request to Pay', 'طلب دفع'),
 ] },
]

export const authorizationKeys = (items: AuthorizationItem[]): TransactionKey[] => items.flatMap(item => [...(item.key ? [item.key] : []), ...authorizationKeys(item.children ?? [])])
export const AUTHORIZATION_KEYS = AUTHORIZATION_SECTIONS.flatMap(section => authorizationKeys(section.items))
export const AUTHORIZATION_LABELS = new Map<TransactionKey, BL>()
const collect = (items: AuthorizationItem[]) => items.forEach(item => { if (item.key) AUTHORIZATION_LABELS.set(item.key, item.label); collect(item.children ?? []) })
AUTHORIZATION_SECTIONS.forEach(section => collect(section.items))

const EMPTY: PermissionSet = { create: false, change: false, display: false, delete: false }
const inherited: Partial<Record<TransactionKey, [TransactionKey, (keyof PermissionSet)?]>> = {
 'msg.move': ['msg.save'], 'msg.schedule': ['msg.send'],
 'settings.communicationArea': ['admin.changeVirtualAccount', 'create'], 'settings.registerOrganization': ['admin.createVirtualAccount', 'create'],
 'settings.news': ['admin.changeVirtualAccount', 'display'], 'settings.unifiedInbox': ['admin.changeVirtualAccount', 'display'],
 'tool.contactRequest': ['admin.createLinkRequest'], 'tool.delegationDisplay': ['admin.changeVirtualAccount', 'display'],
 'tool.tawkeel': ['admin.changeVirtualAccount', 'create'],
 'admin.organization.display': ['admin.changeVirtualAccount', 'display'],
 'admin.marketingServices.edit': ['admin.changeVirtualAccount', 'change'],
 'admin.structure.create': ['admin.changeVirtualAccount', 'change'], 'admin.structure.display': ['admin.changeVirtualAccount', 'display'], 'admin.structure.edit': ['admin.changeVirtualAccount', 'change'],
 'admin.profile.create': ['admin.changeVirtualAccount', 'change'], 'admin.profile.display': ['admin.changeVirtualAccount', 'display'], 'admin.profile.edit': ['admin.changeVirtualAccount', 'change'],
 'admin.position.create': ['admin.changeVirtualAccount', 'change'], 'admin.position.display': ['admin.changeVirtualAccount', 'display'], 'admin.position.edit': ['admin.changeVirtualAccount', 'change'],
 'admin.virtual.display': ['admin.changeVirtualAccount', 'display'], 'admin.virtual.edit': ['admin.changeVirtualAccount', 'change'], 'admin.virtual.block': ['admin.changeVirtualAccount', 'change'],
 'admin.account.unlink': ['admin.changeVirtualAccount', 'change'], 'admin.account.block': ['admin.changeVirtualAccount', 'change'],
 'admin.account.delegation.edit': ['admin.changeVirtualAccount', 'change'], 'admin.account.delegation.delete': ['admin.changeVirtualAccount', 'change'],
 'admin.delegation.create': ['admin.changeVirtualAccount', 'change'], 'admin.delegation.edit': ['admin.changeVirtualAccount', 'change'],
 'admin.group.display': ['admin.createGroupVirtual', 'display'], 'admin.group.edit': ['admin.createGroupVirtual', 'change'], 'admin.group.delete': ['admin.createGroupVirtual', 'delete'],
}

/** Absent new leaves inherit legacy grants. Explicit false always wins within a profile. */
export function profilePermission(profile: Pick<Profile, 'permissions'>, key: TransactionKey): PermissionSet {
 const assessmentChildren = AUTHORIZATION_KEYS.filter(child => child.startsWith(key + '.') && /^tool[.](valuation|voting|election)$/.test(key))
 if (assessmentChildren.length) return assessmentChildren.reduce((out, child) => {
  const current = profilePermission(profile, child)
  return { create: out.create || current.create, change: out.change || current.change, display: out.display || current.display, delete: out.delete || current.delete }
 }, { ...EMPTY })
 const explicit = profile.permissions[key]
 if (explicit) return explicit
 const assessmentParent = key.match(/^(tool[.](?:valuation|voting|election))[.]/)?.[1] as TransactionKey | undefined
 const fallback = assessmentParent ? [assessmentParent] as [TransactionKey] : inherited[key]
 if (!fallback) return EMPTY
 const previous = profile.permissions[fallback[0]]
 if (!previous) return EMPTY
 const value = fallback[1] ? previous[fallback[1]] : undefined
 return value == null ? previous : { create: value, change: value, display: value, delete: value }
}

export const grantedAuthorizationCount = (profile: Pick<Profile, 'permissions'>) => AUTHORIZATION_KEYS.filter(key => Object.values(profilePermission(profile, key)).some(Boolean)).length
