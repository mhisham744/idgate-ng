import { CONCEPT_17_ENABLED } from '@/lib/concept17'
import type {
  Country,
  CredentialStatus,
  CredentialType,
  EvalType,
  Industry,
  LegalEntityType,
  NoteKind,
  OrgLevel,
  OrgType,
  PayMethod,
  RatingKey,
  StructureKind,
  TawkeelStatus,
  TransactionKey,
  AppArea,
} from '@/types'
export type { EvalType }
import { AUTHORIZATION_KEYS, AUTHORIZATION_LABELS } from '@/data/authorization'

/** Bilingual label. */
export interface BL {
  en: string
  ar: string
}

// ── Internal-code building blocks (country dial code + city code + sequence) ────
/** International dial codes per country — first part of a personal internal code. */
export const COUNTRY_DIAL: Record<Country, string> = {
  Egypt: '20',
  USA: '1',
  France: '33',
  Germany: '49',
  India: '91',
}

/** Known city codes; unknown cities fall back to the first three letters uppercased. */
export const CITY_CODE: Record<string, string> = {
  Cairo: 'CAI',
  Giza: 'GIZ',
  Alexandria: 'ALX',
  'New Jersey': 'NJ',
  'New York': 'NYC',
  Geneva: 'GVA',
  Paris: 'PAR',
  Berlin: 'BER',
  Mumbai: 'BOM',
}

export function cityCode(city: string): string {
  const key = (city || '').trim()
  return CITY_CODE[key] ?? (key ? key.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'XXX' : 'XXX')
}

/**
 * Build a personal internal code (Concept Note 5/17):
 *   `<First>.<Surname>@IDGate.<nationality dial code><12-digit sequence>`
 *   e.g. Hossam.Fouad@IDGate.20000000000001
 * The 12-digit sequence is counted per NATIONALITY (dial code) separately.
 */
export function makeInternalCode(country: Country, _city: string, seq: number, firstName = '', surname = ''): string {
  const clean = (x: string) => x.trim().replace(/\s+/g, '')
  const name = [clean(firstName), clean(surname)].filter(Boolean).join('.') || 'User'
  return `${name}@IDGate.${COUNTRY_DIAL[country] ?? '0'}${String(seq).padStart(12, '0')}`
}

/**
 * Parse `{dial, seq}` out of an internal code. Understands the current
 * `…@IDGate.<dial><12 digits>` format and the legacy `<dial>-<CITY>-<12 digits>` one.
 */
export function parseInternalCode(code: string | undefined): { dial: string; seq: number } | null {
  if (!code) return null
  const m = code.match(/@IDGate\.(\d+)$/i)
  if (m && m[1].length > 12) return { dial: m[1].slice(0, -12), seq: parseInt(m[1].slice(-12), 10) }
  const parts = code.split('-')
  if (parts.length === 3 && /^\d+$/.test(parts[0]) && /^\d+$/.test(parts[2])) return { dial: parts[0], seq: parseInt(parts[2], 10) }
  return null
}

/**
 * Next per-NATIONALITY internal-code sequence: max existing sequence among codes
 * that carry this nationality's dial prefix, plus one. Monotonic (never reuses a
 * number) even if a person later changes nationality — their frozen code still
 * reserves its sequence — so internal codes stay unique within a nationality.
 */
export function nextInternalSeq(existing: { internalCode?: string }[], country: Country): number {
  const dial = COUNTRY_DIAL[country] ?? '0'
  let mx = 0
  for (const n of existing) {
    const p = parseInternalCode(n.internalCode)
    if (p && p.dial === dial && Number.isFinite(p.seq)) mx = Math.max(mx, p.seq)
  }
  return mx + 1
}

/** Re-format a legacy `<dial>-<CITY>-<seq>` code into the current format (idempotent). */
export function upgradeInternalCode(code: string | undefined, firstName: string, surname: string): string | undefined {
  if (!code || /@IDGate\./i.test(code)) return code
  const p = parseInternalCode(code)
  if (!p) return code
  const country = (Object.keys(COUNTRY_DIAL) as Country[]).find((c) => COUNTRY_DIAL[c] === p.dial) ?? 'Egypt'
  return makeInternalCode(country, '', p.seq, firstName, surname)
}

export const ORG_TYPE_LABELS: Record<OrgType, BL> = {
  Com: { en: 'Company', ar: 'شركة' },
  Uni: { en: 'University', ar: 'جامعة' },
  Sch: { en: 'School', ar: 'مدرسة' },
  REs: { en: 'Residential', ar: 'سكني' },
  Clb: { en: 'Club', ar: 'نادٍ' },
  Fac: { en: 'Faculty', ar: 'كلية' },
  Bank: { en: 'Bank', ar: 'بنك' },
  Fin: { en: 'Financial', ar: 'مالية' },
  Shp: { en: 'Shop', ar: 'متجر' },
  Gov: { en: 'Governmental', ar: 'حكومي' },
}

export const LEGAL_TYPE_LABELS: Record<LegalEntityType, BL> = {
  LLC: { en: 'Limited Liability Co.', ar: 'شركة ذات مسؤولية محدودة' },
  JSC: { en: 'Joint Stock Co.', ar: 'شركة مساهمة' },
  OPC: { en: 'One Person Co.', ar: 'شركة الشخص الواحد' },
  SPS: { en: 'Sole Proprietorship', ar: 'منشأة فردية' },
  GPS: { en: 'General Partnership', ar: 'شركة تضامن' },
  PLS: { en: 'Limited Partnership', ar: 'توصية بسيطة' },
  BFC: { en: 'Branch of Foreign Co.', ar: 'فرع شركة أجنبية' },
  FCBO: { en: 'Foreign Co. Branch Office', ar: 'مكتب تمثيل أجنبي' },
  REO: { en: 'Representative Office', ar: 'مكتب تمثيل' },
  NON: { en: 'Non-formal / Unregistered', ar: 'غير رسمي' },
}

export const ORG_LEVEL_LABELS: Record<OrgLevel, BL> = {
  Holding: { en: 'Holding', ar: 'قابضة' },
  Individual: { en: 'Individual', ar: 'مستقلة' },
  Branch: { en: 'Branch', ar: 'فرع' },
}

export const INDUSTRY_LABELS: Record<Industry, BL> = {
  Manufacturing: { en: 'Manufacturing', ar: 'تصنيع' },
  Education: { en: 'Education', ar: 'تعليم' },
  Energy: { en: 'Energy', ar: 'طاقة' },
  IT: { en: 'IT', ar: 'تقنية معلومات' },
  Sports: { en: 'Sports', ar: 'رياضة' },
  Governmental: { en: 'Governmental', ar: 'حكومي' },
  Finance: { en: 'Finance', ar: 'مالية' },
}

export const STRUCTURE_LABELS: Record<StructureKind, BL> = {
  corporate: { en: 'Corporate Structure', ar: 'الهيكل المؤسسي' },
  relation: { en: 'Relation Structure', ar: 'هيكل العلاقات' },
  organization: { en: 'Organization Structure', ar: 'الهيكل التنظيمي' },
  geographical: { en: 'Geographical Structure', ar: 'الهيكل الجغرافي' },
}

export const APP_AREA_LABELS: Record<AppArea, BL> = {
  home: { en: 'Home', ar: 'الرئيسية' },
  messages: { en: 'Messages', ar: 'الرسائل' },
  notification: { en: 'Statements', ar: 'الإفادات' },
  tools: { en: 'Tools', ar: 'الأدوات' },
  settings: { en: 'Settings', ar: 'الإعدادات' },
}

export const NOTE_KIND_LABELS: Record<NoteKind, BL> = {
  task: { en: 'Task Note', ar: 'مهمة' },
  calendar: { en: 'Calendar Note', ar: 'موعد' },
  offer: { en: 'Offer Note', ar: 'عرض' },
  voting: { en: 'Voting', ar: 'تصويت' },
  event: { en: 'Event Note', ar: 'إفادة حدث' },
  training: { en: 'Training / Course Note', ar: 'إفادة تدريب / دورة' },
  tender: { en: 'Tender / Purchase Note', ar: 'إفادة مناقصة / شراء' },
  complaint: { en: 'Complaint Note', ar: 'شكوى' },
  idgate: { en: 'IDGate Note', ar: 'ملاحظة' },
  meeting: { en: 'Meeting Request', ar: 'طلب اجتماع' },
  conference: { en: 'Conference Call', ar: 'مكالمة جماعية' },
  valuation: { en: 'Valuation', ar: 'تقييم' },
  election: { en: 'Election', ar: 'انتخاب' },
  other: { en: 'Other Note', ar: 'أخرى' },
}

/** "Still under development…" note shown on postponed/demo-only tools. */
export const DEMO_NOTE: BL = {
  en: 'Still under development and displayed as a demo for illustrative only.',
  ar: 'لا يزال قيد التطوير ويُعرض كنموذج توضيحي فقط.',
}

/** Rating scale for a Valuation note's recipient reaction (worst → best). */
export const RATING_LABELS: Record<RatingKey, BL> = {
  nill: { en: 'Nill', ar: 'لا شيء' },
  low: { en: 'Low', ar: 'منخفض' },
  belowAverage: { en: 'Below average', ar: 'أقل من المتوسط' },
  average: { en: 'Average', ar: 'متوسط' },
  aboveAverage: { en: 'Above average', ar: 'أعلى من المتوسط' },
  good: { en: 'Good', ar: 'جيد' },
  veryGood: { en: 'Very good', ar: 'جيد جدًا' },
  perfect: { en: 'Perfect', ar: 'ممتاز' },
  excellent: { en: 'Excellent', ar: 'رائع' },
  outstanding: { en: 'Outstanding', ar: 'متميز' },
}

/** Order of the rating scale for dropdowns. */
export const RATING_ORDER: RatingKey[] = [
  'nill',
  'low',
  'belowAverage',
  'average',
  'aboveAverage',
  'good',
  'veryGood',
  'perfect',
  'excellent',
  'outstanding',
]

// ─────────────────────────────────────────────────────────────────────────────
// Strategy edition — credential / tawkeel / payment labels
// ─────────────────────────────────────────────────────────────────────────────

export const CRED_TYPE_LABELS: Record<CredentialType, BL> = {
  diploma: { en: 'Diploma / Degree', ar: 'شهادة دراسية' },
  employment: { en: 'Employment', ar: 'إثبات عمل' },
  salary: { en: 'Salary Certificate', ar: 'شهادة راتب' },
  license: { en: 'License', ar: 'رخصة' },
  membership: { en: 'Membership', ar: 'عضوية' },
  payment: { en: 'Payment Receipt', ar: 'إيصال دفع' },
  tawkeel: { en: 'Power of Attorney', ar: 'توكيل' },
}

export const CRED_STATUS_LABELS: Record<CredentialStatus, BL> = {
  active: { en: 'Active', ar: 'سارية' },
  revoked: { en: 'Revoked', ar: 'ملغاة' },
  expired: { en: 'Expired', ar: 'منتهية' },
}

export const TAWKEEL_STATUS_LABELS: Record<TawkeelStatus, BL> = {
  active: { en: 'Active', ar: 'ساري' },
  revoked: { en: 'Revoked', ar: 'ملغى' },
  expired: { en: 'Expired', ar: 'منتهٍ' },
}

export const PAY_METHOD_LABELS: Record<PayMethod, BL> = {
  meeza: { en: 'Meeza', ar: 'ميزة' },
  instapay: { en: 'InstaPay', ar: 'إنستاباي' },
}

/**
 * Feature flag: the "Pay Now" / request-to-pay flow (attach a payable amount to
 * a notification; recipient pays via Meeza/InstaPay) is hidden for now — it is a
 * complicated feature parked for later. All store actions, types, i18n and seed
 * data are kept intact; only the two UI entry points are gated on this flag.
 * Flip to `true` to bring the feature back. See memory: paynow-hidden.
 */
export const PAY_NOW_ENABLED = false

/** "Type" field options for assessment tools (EvalType re-exported from @/types). */
export const EVAL_TYPE_LABELS: Record<EvalType, BL> = {
  subject: { en: 'Subject', ar: 'موضوع' },
  event: { en: 'Event', ar: 'حدث' },
  performance: { en: 'Performance', ar: 'أداء' },
  person: { en: 'Person', ar: 'شخص' },
  organization: { en: 'Organization', ar: 'منظمة' },
  project: { en: 'Project', ar: 'مشروع' },
  decision: { en: 'Decision', ar: 'قرار' },
  improvement: { en: 'Improvement', ar: 'تحسين' },
  others: { en: 'Others', ar: 'أخرى' },
  statements: { en: 'Statements', ar: 'بيانات' },
  reports: { en: 'Reports', ar: 'تقارير' },
  items: { en: 'Items', ar: 'بنود' },
  clauses: { en: 'Clauses', ar: 'فقرات' },
  articles: { en: 'Articles', ar: 'مواد' },
  persons: { en: 'Persons', ar: 'أشخاص' },
  groups: { en: 'Groups', ar: 'مجموعات' },
  committees: { en: 'Committees', ar: 'لجان' },
  list: { en: 'List', ar: 'قائمة' },
  other: { en: 'Other', ar: 'أخرى' },
}

/** Valuation names are contextual; voting's “Others” keeps its own meaning. */
export const VALUATION_TYPE_LABELS: Partial<Record<EvalType, BL>> = {
  subject: { en: 'Subject Valuation', ar: 'تقييم موضوع' },
  event: { en: 'Event Valuation', ar: 'تقييم حدث' },
  project: { en: 'Project Valuation', ar: 'تقييم مشروع' },
  decision: { en: 'Decision Valuation', ar: 'تقييم قرار' },
  performance: { en: 'Performance Valuation', ar: 'تقييم أداء' },
  improvement: { en: 'Improvement Valuation', ar: 'تقييم تحسين' },
  others: { en: 'Other Valuation', ar: 'تقييم آخر' },
}

export function assessmentTypeLabel(kind: NoteKind, type: EvalType): BL {
  return (kind === 'valuation' ? VALUATION_TYPE_LABELS[type] : undefined) ?? EVAL_TYPE_LABELS[type]
}

/** Assessment tools (valuation/voting/election) and the Type options each offers. */
export const ASSESSMENT_TYPE_OPTIONS: Partial<Record<TransactionKey, EvalType[]>> = {
  'tool.valuation': ['subject', 'event', 'project', 'decision', 'performance', 'improvement', 'others'],
  'tool.voting': ['statements', 'reports', 'items', 'clauses', 'articles', 'others'],
  'tool.election': ['persons', 'groups', 'committees', 'list', 'other'],
}

/** Maps an assessment tool key to the note kind it creates. */
export const ASSESSMENT_TOOL_KIND: Partial<Record<TransactionKey, NoteKind>> = {
  'tool.valuation': 'valuation',
  'tool.voting': 'voting',
  'tool.election': 'election',
}

/** Fully-interactive tools (open a compose sheet); every other tools row is demo-only. */
export const INTERACTIVE_TOOLS: TransactionKey[] = ['tool.valuation', 'tool.voting', 'tool.election']

/** Notification kinds that require an accept/reject/clarify/complete/close cycle. */
export const RESPONSE_NOTE_KINDS: NoteKind[] = [
  'task',
  'calendar',
  'offer',
  'voting',
  'event',
  'training',
  'tender',
  'meeting',
  'conference',
  'valuation',
  'election',
  'other',
]

// ─────────────────────────────────────────────────────────────────────────────
// Transaction catalog — grouped by app area. Order mirrors the workbook.
// ─────────────────────────────────────────────────────────────────────────────

export interface TxDef {
  key: TransactionKey
  area: AppArea
  label: BL
  /** Whether a plain natural-person personal account may CREATE this (per the Test-Normal sheet). */
  personalCanCreate: boolean
  note?: BL
}

export const TRANSACTIONS: TxDef[] = [
  // Home
  { key: 'post.send', area: 'home', label: { en: 'Send New Post', ar: 'نشر منشور' }, personalCanCreate: true },
  { key: 'post.react', area: 'home', label: { en: 'Reaction', ar: 'تفاعل' }, personalCanCreate: true },
  { key: 'post.comment', area: 'home', label: { en: 'Comment', ar: 'تعليق' }, personalCanCreate: true },
  { key: 'post.forward', area: 'home', label: { en: 'Forward', ar: 'إعادة توجيه' }, personalCanCreate: true },
  { key: 'post.save', area: 'home', label: { en: 'Save', ar: 'حفظ' }, personalCanCreate: true },
  { key: 'post.follow', area: 'home', label: { en: 'Follow', ar: 'متابعة' }, personalCanCreate: true },
  // Messages
  { key: 'msg.send', area: 'messages', label: { en: 'Send New Message', ar: 'رسالة جديدة' }, personalCanCreate: true },
  { key: 'msg.reply', area: 'messages', label: { en: 'Reply', ar: 'رد' }, personalCanCreate: true },
  { key: 'msg.replyAll', area: 'messages', label: { en: 'Reply to All', ar: 'رد على الجميع' }, personalCanCreate: true },
  { key: 'msg.forward', area: 'messages', label: { en: 'Forward', ar: 'إعادة توجيه' }, personalCanCreate: true },
  { key: 'msg.delete', area: 'messages', label: { en: 'Delete', ar: 'حذف' }, personalCanCreate: false },
  { key: 'msg.save', area: 'messages', label: { en: 'Save', ar: 'حفظ' }, personalCanCreate: true },
  { key: 'msg.move', area: 'messages', label: { en: 'Move', ar: 'نقل' }, personalCanCreate: true },
  { key: 'msg.schedule', area: 'messages', label: { en: 'Schedule send', ar: 'جدولة الإرسال' }, personalCanCreate: true },
  { key: 'settings.communicationArea', area: 'settings', label: { en: 'Create Communication Areas', ar: 'إنشاء مناطق التواصل' }, personalCanCreate: true },
  { key: 'settings.registerOrganization', area: 'settings', label: { en: 'Register an organization', ar: 'تسجيل مؤسسة' }, personalCanCreate: true },
  { key: 'settings.news', area: 'settings', label: { en: 'Information, News & Report', ar: 'المعلومات والأخبار والتقارير' }, personalCanCreate: true },
  { key: 'settings.unifiedInbox', area: 'settings', label: { en: 'Unified inbox Function', ar: 'البريد الموحد' }, personalCanCreate: true },
  { key: 'tool.contactRequest', area: 'settings', label: { en: 'Create Contact Request', ar: 'إنشاء طلب تواصل' }, personalCanCreate: true },
  { key: 'tool.delegationDisplay', area: 'settings', label: { en: 'Delegation Share', ar: 'مشاركة التفويض' }, personalCanCreate: false },
  { key: 'tool.tawkeel', area: 'settings', label: { en: CONCEPT_17_ENABLED ? 'Mandate' : 'Digital Tawkeel', ar: CONCEPT_17_ENABLED ? 'التوكيل' : 'التوكيل الرقمي' }, personalCanCreate: true },
  // Notification tools — personal accounts may create as well as receive.
  { key: 'note.task', area: 'notification', label: NOTE_KIND_LABELS.task, personalCanCreate: true, note: { en: 'To-Do list / duties. Awaits accept/reject/clarify/complete/close.', ar: 'قائمة مهام. تحتاج قبول/رفض/توضيح/إنهاء/إغلاق.' } },
  { key: 'note.calendar', area: 'notification', label: NOTE_KIND_LABELS.calendar, personalCanCreate: true, note: { en: 'Appointment booking (e.g. a doctor scheduling patients).', ar: 'حجز موعد.' } },
  { key: 'note.offer', area: 'notification', label: NOTE_KIND_LABELS.offer, personalCanCreate: true },
  { key: 'note.voting', area: 'notification', label: NOTE_KIND_LABELS.voting, personalCanCreate: false, note: { en: 'General assembly / board resolution voting.', ar: 'تصويت جمعية عمومية / مجلس إدارة.' } },
  { key: 'note.event', area: 'notification', label: NOTE_KIND_LABELS.event, personalCanCreate: true },
  { key: 'note.training', area: 'notification', label: NOTE_KIND_LABELS.training, personalCanCreate: true },
  { key: 'note.tender', area: 'notification', label: NOTE_KIND_LABELS.tender, personalCanCreate: true },
  { key: 'note.other', area: 'notification', label: NOTE_KIND_LABELS.other, personalCanCreate: true },
  // Tools — IDGate Code is now the embedded box at the top of the Tools page (not a list row).
  // Contact Request / Delegation Display / Link Request moved to Settings.
  // Interactive assessment tools:
  { key: 'tool.valuation', area: 'tools', label: NOTE_KIND_LABELS.valuation, personalCanCreate: true, note: { en: 'Rate a subject, event or performance — the recipient picks a rating and closes.', ar: 'قيّم موضوعًا أو حدثًا أو أداءً — يختار المستلم تقييمًا ثم يغلق.' } },
  { key: 'tool.voting', area: 'tools', label: NOTE_KIND_LABELS.voting, personalCanCreate: true, note: { en: 'Agree/disagree ballot over one or more subjects.', ar: 'تصويت بالموافقة/الرفض على موضوع أو أكثر.' } },
  { key: 'tool.election', area: 'tools', label: NOTE_KIND_LABELS.election, personalCanCreate: true, note: { en: 'Agree/disagree ballot over one or more persons or organizations.', ar: 'تصويت بالموافقة/الرفض على أشخاص أو منظمات.' } },
  ...(CONCEPT_17_ENABLED ? [{ key: 'tool.announcement' as const, area: 'tools' as const, label: { en: 'Announcement', ar: 'إعلان رسمي' }, personalCanCreate: false }] : []),
  // Credentials & trust (Strategy edition) — interactive:
  { key: 'tool.wallet', area: 'tools', label: { en: 'Credential Wallet', ar: 'محفظة الشهادات' }, personalCanCreate: true, note: { en: 'Hold verifiable credentials issued to you; present them by QR.', ar: 'احتفظ بالشهادات الموثّقة الصادرة لك واعرضها عبر رمز QR.' } },
  { key: 'tool.verifyCredential', area: 'tools', label: { en: 'Verify with IDGate', ar: 'تحقّق عبر IDGate' }, personalCanCreate: true, note: { en: 'Scan/paste a credential token and cryptographically verify it.', ar: 'امسح أو الصق رمز الشهادة وتحقّق منه تشفيريًا.' } },
  { key: 'tool.issueCredential', area: 'tools', label: { en: 'Issue Credential', ar: 'إصدار شهادة' }, personalCanCreate: false, note: { en: 'Verified entities issue signed credentials (diploma, employment, license…).', ar: 'تُصدر الجهات الموثّقة شهادات موقّعة (دراسية، عمل، رخصة…).' } },
  { key: 'tool.requestToPay', area: 'tools', label: { en: 'Request to Pay', ar: 'طلب دفع' }, personalCanCreate: false, note: { en: 'Attach a payable amount to a task, settled via Meeza / InstaPay.', ar: 'أرفق مبلغًا مستحقًا بالمهمة يُسوّى عبر ميزة / إنستاباي.' } },
  // Postponed / demo-only tools:
  { key: 'tool.idgatePass', area: 'tools', label: { en: 'IDGate Pass', ar: 'تصريح IDGate' }, personalCanCreate: false, note: DEMO_NOTE },
  { key: 'tool.idgateNote', area: 'tools', label: NOTE_KIND_LABELS.idgate, personalCanCreate: false, note: DEMO_NOTE },
  { key: 'tool.complaint', area: 'tools', label: NOTE_KIND_LABELS.complaint, personalCanCreate: false, note: DEMO_NOTE },
  { key: 'tool.meeting', area: 'tools', label: NOTE_KIND_LABELS.meeting, personalCanCreate: false, note: DEMO_NOTE },
  { key: 'tool.conference', area: 'tools', label: NOTE_KIND_LABELS.conference, personalCanCreate: false, note: DEMO_NOTE },
  { key: 'tool.createVacancy', area: 'tools', label: { en: 'Create Vacancy', ar: 'نشر وظيفة' }, personalCanCreate: false, note: DEMO_NOTE },
  { key: 'tool.displayVacancy', area: 'tools', label: { en: 'Find Vacancy', ar: 'البحث عن وظائف' }, personalCanCreate: false, note: DEMO_NOTE },
  { key: 'tool.talentAcquisition', area: 'tools', label: { en: 'Talent Acquisition', ar: 'استقطاب المواهب' }, personalCanCreate: false, note: DEMO_NOTE },
  { key: 'tool.advertising', area: 'tools', label: { en: 'Advertising', ar: 'إعلان' }, personalCanCreate: false, note: DEMO_NOTE },
  { key: 'tool.publishing', area: 'tools', label: { en: 'Publishing Note', ar: 'نشر خبر' }, personalCanCreate: false, note: DEMO_NOTE },
  { key: 'tool.location', area: 'tools', label: { en: 'Location', ar: 'الموقع' }, personalCanCreate: false, note: DEMO_NOTE },
  { key: 'tool.camera', area: 'tools', label: { en: 'Camera', ar: 'الكاميرا' }, personalCanCreate: false, note: DEMO_NOTE },
  { key: 'tool.videos', area: 'tools', label: { en: 'Videos', ar: 'الفيديوهات' }, personalCanCreate: false, note: DEMO_NOTE },
  { key: 'tool.calculator', area: 'tools', label: { en: 'Calculator', ar: 'الآلة الحاسبة' }, personalCanCreate: false, note: DEMO_NOTE },
  { key: 'tool.converter', area: 'tools', label: { en: 'Converter', ar: 'المحوّل' }, personalCanCreate: false, note: DEMO_NOTE },
]

/** All transaction keys that a Profile editor can grant. Admin + feature transactions. */
export const PROFILE_GRANTABLE: TransactionKey[] = [...new Set<TransactionKey>([
  ...TRANSACTIONS.map((t) => t.key),
  ...AUTHORIZATION_KEYS,
  'admin.createVirtualAccount',
  'admin.changeVirtualAccount',
  'admin.deleteVirtualAccount',
  'admin.createLinkRequest',
  'admin.acceptLinkRequest',
  'admin.createGroupNormal',
  'admin.createGroupVirtual',
])]

export const ADMIN_TX_LABELS: Partial<Record<TransactionKey, BL>> = {
  'admin.createVirtualAccount': { en: 'Create Virtual Account', ar: 'إنشاء حساب افتراضي' },
  'admin.changeVirtualAccount': { en: 'Change Virtual Account', ar: 'تعديل حساب افتراضي' },
  'admin.deleteVirtualAccount': { en: 'Delete Virtual Account', ar: 'حذف حساب افتراضي' },
  'admin.createLinkRequest': { en: 'Create Link Request', ar: 'إنشاء طلب ربط' },
  'admin.acceptLinkRequest': { en: 'Accept Link Request', ar: 'قبول طلب ربط' },
  'admin.createGroupNormal': { en: 'Create Group (Normal)', ar: 'إنشاء مجموعة أفراد' },
  'admin.createGroupVirtual': { en: 'Create Group (Virtual)', ar: 'إنشاء مجموعة افتراضية' },
}

export function txLabel(key: TransactionKey): BL {
  return AUTHORIZATION_LABELS.get(key) ?? TRANSACTIONS.find((t) => t.key === key)?.label ?? ADMIN_TX_LABELS[key] ?? { en: key, ar: key }
}
