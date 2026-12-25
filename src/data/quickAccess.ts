import { CONCEPT_17_ENABLED } from '@/lib/concept17'
import { CONCEPT_16_ENABLED } from '@/lib/concept16'
import {
  Bookmark, BriefcaseBusiness, Building2, Fingerprint, Info, Link2, Network,
  Plus, ScanLine, ScrollText, Search, ShieldCheck, UserRound, UsersRound, WalletCards,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

export type QuickAccessGroup = 'communication' | 'tools' | 'identity' | 'organization'
export interface QuickAccessItem {
  /** Persist this identifier, never a label or URL. */
  id: string
  to: `/${string}`
  en: string
  ar: string
  descriptionEn: string
  descriptionAr: string
  group: QuickAccessGroup
  icon: LucideIcon
}

/** Built-in destinations only: no Workspace duplicates, hidden tools or test services. */
const items = [
  { id: 'directory', to: '/directory', en: 'Directory', ar: 'الدليل', descriptionEn: 'People, connections and incoming requests.', descriptionAr: 'الأشخاص والعلاقات والطلبات الواردة.', group: 'communication', icon: UsersRound },
  { id: 'groups', to: '/settings/groups', en: 'Groups', ar: 'المجموعات', descriptionEn: 'Manage the groups owned by this identity.', descriptionAr: 'إدارة المجموعات التابعة لهذه الهوية.', group: 'communication', icon: UsersRound },
  { id: 'saved-posts', to: '/settings/post-store', en: 'Saved posts', ar: 'المنشورات المحفوظة', descriptionEn: 'Return to posts saved by this identity.', descriptionAr: 'العودة إلى المنشورات المحفوظة بهذه الهوية.', group: 'communication', icon: Bookmark },
  { id: 'note-store', to: '/settings/note-store', en: 'Note Store', ar: 'مخزن الملاحظات', descriptionEn: 'Keep notes and files about directory accounts.', descriptionAr: 'حفظ ملاحظات وملفات حول حسابات الدليل.', group: 'communication', icon: Bookmark },
  { id: 'find-vacancy', to: '/tools/vacancies/find', en: 'Find Vacancy', ar: 'البحث عن وظيفة', descriptionEn: 'Search available roles and view job details.', descriptionAr: 'البحث عن الفرص المتاحة وعرض تفاصيل الوظائف.', group: 'tools', icon: Search },
  { id: 'create-vacancy', to: '/tools/vacancies/create', en: 'Create Vacancy', ar: 'إنشاء وظيفة', descriptionEn: 'Prepare a vacancy for your organization.', descriptionAr: 'إعداد وظيفة شاغرة لمؤسستك.', group: 'tools', icon: BriefcaseBusiness },
  { id: 'talent-search', to: '/tools/talent', en: 'Talent Acquisition', ar: 'استقطاب المواهب', descriptionEn: 'Find people by their experience and skills.', descriptionAr: 'البحث عن الأشخاص حسب خبراتهم ومهاراتهم.', group: 'tools', icon: Search },
  { id: 'wallet', to: CONCEPT_17_ENABLED ? '/settings/wallet' : '/tools/wallet', en: CONCEPT_17_ENABLED ? 'Credential Wallet' : 'Identity wallet', ar: CONCEPT_17_ENABLED ? 'محفظة الشهادات' : 'محفظة الهوية', descriptionEn: 'View and present your credentials.', descriptionAr: 'عرض شهاداتك وتقديمها.', group: 'identity', icon: WalletCards },
  { id: 'verify-credential', to: CONCEPT_17_ENABLED ? '/settings/verify' : '/tools/verify', en: CONCEPT_17_ENABLED ? 'Verify with IDGate' : 'Verify credential', ar: 'التحقق من الشهادة', descriptionEn: 'Scan or paste a credential to verify it.', descriptionAr: 'مسح شهادة أو لصقها للتحقق منها.', group: 'identity', icon: ScanLine },
  { id: 'idgate-code', to: CONCEPT_16_ENABLED ? '/settings/idgate' : '/tools/idgate', en: 'IDGate Code', ar: 'رمز IDGate', descriptionEn: 'Show the code for your current virtual identity.', descriptionAr: 'عرض الرمز الخاص بهويتك الافتراضية الحالية.', group: 'identity', icon: Fingerprint },
  { id: 'personal-account', to: '/settings/personal', en: 'Personal account', ar: 'الحساب الشخصي', descriptionEn: 'Update your information and privacy choices.', descriptionAr: 'تحديث معلوماتك وخيارات الخصوصية.', group: 'identity', icon: UserRound },
  { id: 'tawkeel', to: '/settings/tawkeel', en: CONCEPT_17_ENABLED ? 'Mandate' : 'Digital Tawkeel', ar: CONCEPT_17_ENABLED ? 'التوكيل' : 'التوكيل الرقمي', descriptionEn: CONCEPT_17_ENABLED ? 'Review mandates granted by or to this identity.' : 'Review Tawkeels granted by or to this identity.', descriptionAr: 'مراجعة التوكيلات الممنوحة من هذه الهوية أو لها.', group: 'identity', icon: ScrollText },
  { id: 'organizations', to: '/settings/entities', en: 'Organizations', ar: 'المؤسسات', descriptionEn: 'Open the organizations you administer or lead.', descriptionAr: 'فتح المؤسسات التي تتولى إدارتها أو قيادتها.', group: 'organization', icon: Building2 },
  { id: 'register-organization', to: '/settings/entities/new', en: 'Register organization', ar: 'تسجيل مؤسسة', descriptionEn: 'Start a new organization from your personal account.', descriptionAr: 'بدء تسجيل مؤسسة جديدة من حسابك الشخصي.', group: 'organization', icon: Plus },
  { id: 'communication-areas', to: '/settings/communication-areas', en: 'Communication areas', ar: 'مناطق التواصل', descriptionEn: 'Manage how organizations connect with each other.', descriptionAr: 'إدارة كيفية تواصل المؤسسات مع بعضها.', group: 'organization', icon: Network },
  { id: 'link-request', to: '/settings/link-position', en: 'Link request', ar: 'طلب ربط', descriptionEn: 'Invite someone to host an organization role.', descriptionAr: 'دعوة شخص لاستضافة دور في المؤسسة.', group: 'organization', icon: Link2 },
  { id: 'delegation-share', to: '/settings/delegation-show', en: 'Delegation Share', ar: 'مشاركة التفويض', descriptionEn: 'Share held authority and review sent or received shares.', descriptionAr: 'مشاركة الصلاحيات ومراجعة المشاركات المرسلة والمستلمة.', group: 'organization', icon: ShieldCheck },
  { id: 'about-idgate', to: '/settings/about', en: 'About IDGate', ar: 'عن IDGate', descriptionEn: 'Understand accounts, roles and the IDGate concept.', descriptionAr: 'التعرف على الحسابات والأدوار وفكرة IDGate.', group: 'identity', icon: Info },
] as const satisfies readonly QuickAccessItem[]

export type QuickAccessId = typeof items[number]['id']
export const QUICK_ACCESS_ITEMS: readonly QuickAccessItem[] = items
/** Shared stable reference for users who have not customized their shortcuts yet. */
export const DEFAULT_QUICK_ACCESS_IDS: string[] = []
/** Available only when the user explicitly chooses Reset suggestions. */
export const SUGGESTED_QUICK_ACCESS_IDS: string[] = ['directory', 'wallet', 'find-vacancy']
