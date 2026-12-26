import { CONCEPT_17_ENABLED } from '@/lib/concept17'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { FR, DE } from './extra'

export type Lang = 'en' | 'ar'

type Dict = Record<string, { en: string; ar: string }>

/** UI string table. Domain data (org/position names) stays as authored in seed. */
export const STRINGS: Dict = {
  appName: { en: 'IDGate', ar: 'IDGate' },
  tagline: { en: 'Identity Gate', ar: 'بوابة الهوية' },
  subtitle: {
    en: 'One identity. Every role. Official communication.',
    ar: 'هوية واحدة. كل الصفات. تواصل رسمي.',
  },

  // nav / areas
  home: { en: 'Home', ar: 'الرئيسية' },
  messages: { en: 'Messages', ar: 'الرسائل' },
  notification: { en: 'Statements', ar: 'الإفادات' },
  tools: { en: 'Tools', ar: 'الأدوات' },
  settings: { en: 'Settings', ar: 'الإعدادات' },
  directory: { en: 'Directory', ar: 'الدليل' },

  // account switcher
  switchAccount: { en: 'Switch Account', ar: 'تبديل الحساب' },
  personalAccount: { en: 'Personal Account', ar: 'الحساب الشخصي' },
  actingAs: { en: 'Acting as', ar: 'تعمل بصفة' },
  yourAccounts: { en: 'Your accounts', ar: 'حساباتك' },
  virtualAccounts: { en: 'Virtual identities', ar: 'الشخصيات الافتراضية' },
  active: { en: 'Active', ar: 'نشط' },
  inactive: { en: 'Inactive', ar: 'غير نشط' },
  blocked: { en: 'Blocked', ar: 'محظور' },

  // generic
  create: { en: 'Create', ar: 'إنشاء' },
  change: { en: 'Change', ar: 'تعديل' },
  display: { en: 'Display', ar: 'عرض' },
  delete: { en: 'Delete', ar: 'حذف' },
  save: { en: 'Save', ar: 'حفظ' },
  saved: { en: 'Saved', ar: 'محفوظ' },
  cancel: { en: 'Cancel', ar: 'إلغاء' },
  cancelled: { en: 'Cancelled', ar: 'ملغى' },
  messageAll: { en: 'Message all', ar: 'مراسلة الكل' },
  messageAllHint: {
    en: 'Sends this message to every recipient of this note at once.',
    ar: 'يرسل هذه الرسالة إلى كل مستلمي هذه الإفادة دفعة واحدة.',
  },
  next: { en: 'Next', ar: 'التالي' },
  back: { en: 'Back', ar: 'رجوع' },
  done: { en: 'Done', ar: 'تم' },
  send: { en: 'Send', ar: 'إرسال' },
  search: { en: 'Search', ar: 'بحث' },
  close: { en: 'Close', ar: 'إغلاق' },
  open: { en: 'Open', ar: 'مفتوح' },
  yes: { en: 'Yes', ar: 'نعم' },
  no: { en: 'No', ar: 'لا' },
  optional: { en: 'optional', ar: 'اختياري' },
  required: { en: 'required', ar: 'إلزامي' },
  add: { en: 'Add', ar: 'إضافة' },
  select: { en: 'Select', ar: 'اختيار' },
  members: { en: 'members', ar: 'أعضاء' },
  empty: { en: 'Nothing here yet.', ar: 'لا يوجد شيء هنا بعد.' },

  // onboarding
  signIn: { en: 'Enter as', ar: 'ادخل باسم' },
  chooseIdentity: { en: 'Choose a natural person to sign in', ar: 'اختر شخصية طبيعية لتسجيل الدخول' },
  enterApp: { en: 'Enter IDGate', ar: 'ادخل IDGate' },

  // home
  newPost: { en: 'Share an update', ar: 'شارك تحديثًا' },
  feed: { en: 'Feed', ar: 'التغذية' },
  comment: { en: 'Comment', ar: 'تعليق' },
  comments: { en: 'Comments', ar: 'التعليقات' },
  forward: { en: 'Forward', ar: 'توجيه' },
  follow: { en: 'Follow', ar: 'متابعة' },
  writePost: { en: "What's happening?", ar: 'بماذا تفكر؟' },
  writeComment: { en: 'Write a comment…', ar: 'اكتب تعليقًا…' },

  // home — Egypt business-news service feed
  businessNews: { en: 'Information, News & Reports', ar: 'معلومات وأخبار وتقارير' },
  bizNewsSource: { en: 'Business News', ar: 'أخبار الأعمال' },
  preferences: { en: 'Preferences', ar: 'التفضيلات' },
  appearance: { en: 'Appearance', ar: 'المظهر' },
  themeLight: { en: 'Light', ar: 'فاتح' },
  themeDark: { en: 'Dark', ar: 'داكن' },
  unifiedInbox: { en: 'Unified inbox', ar: 'صندوق موحّد' },
  followMe: { en: 'Follow Me', ar: 'تابعني' },
  postStore: { en: 'Post Store', ar: 'مخزن المنشورات' },
  followers: { en: 'Followers', ar: 'المتابِعون' },
  followed: { en: 'Followed', ar: 'المتابَعون' },
  searchName: { en: 'Search name', ar: 'اسم البحث' },
  businessNewsDesc: {
    en: 'Free headlines from across the web, tuned to the identity you are acting as.',
    ar: 'عناوين مجانية من مختلف المصادر، مخصّصة للصفة التي تعمل بها.',
  },
  newsServiceLabel: { en: 'Service feed', ar: 'تغذية خدمية' },
  newsScopeAuto: { en: 'For this identity', ar: 'حسب هذه الصفة' },
  newsScopeAll: { en: 'All business', ar: 'كل الأعمال' },
  newsUnavailable: {
    en: 'Headlines are temporarily unavailable. Try refreshing in a moment.',
    ar: 'الأخبار غير متاحة مؤقتًا. حاول التحديث بعد قليل.',
  },
  newsEmpty: { en: 'No fresh headlines right now.', ar: 'لا توجد عناوين جديدة الآن.' },
  newsLoading: { en: 'Fetching headlines…', ar: 'جارٍ جلب العناوين…' },
  newsRefresh: { en: 'Refresh', ar: 'تحديث' },
  newsManage: { en: 'Manage in Settings', ar: 'الإدارة من الإعدادات' },
  newsPrefs: { en: 'Feed preferences', ar: 'تفضيلات التغذية' },
  newsRelevance: { en: 'Relevance', ar: 'التخصيص' },
  newsOpenSettings: { en: 'Open all preferences', ar: 'فتح كل التفضيلات' },
  newsTurnOff: { en: 'Turn off this feed', ar: 'إيقاف هذه التغذية' },
  newsShare: { en: 'Share to feed', ar: 'مشاركة في الصفحة' },
  newsShareTitle: { en: 'Share headline', ar: 'مشاركة العنوان' },
  newsSharePost: { en: 'Post to feed', ar: 'نشر في الصفحة' },
  newsShareCaption: { en: 'Add a note (optional)…', ar: 'أضف تعليقًا (اختياري)…' },
  newsShareHint: {
    en: 'This posts to your feed as the identity you are acting as.',
    ar: 'يُنشر في صفحتك بالصفة التي تعمل بها.',
  },

  // messages
  newMessage: { en: 'New Message', ar: 'رسالة جديدة' },
  to: { en: 'To', ar: 'إلى' },
  cc: { en: 'Cc', ar: 'نسخة' },
  bcc: { en: 'Bcc', ar: 'نسخة مخفية' },
  subject: { en: 'Subject', ar: 'الموضوع' },
  body: { en: 'Message', ar: 'النص' },
  reply: { en: 'Reply', ar: 'رد' },
  replyAll: { en: 'Reply all', ar: 'رد على الكل' },
  inbox: { en: 'Inbox', ar: 'الوارد' },
  attach: { en: 'Attach', ar: 'إرفاق' },
  attachments: { en: 'Attachments', ar: 'المرفقات' },
  from: { en: 'From', ar: 'من' },
  communications: { en: 'messages', ar: 'رسائل' },
  searchRecipients: { en: 'Search people or groups…', ar: 'ابحث عن أشخاص أو مجموعات…' },
  searchSubject: { en: 'Search by subject…', ar: 'ابحث بالموضوع…' },

  // status bar / presence
  calendar: { en: 'Calendar', ar: 'التقويم' },
  status: { en: 'Status', ar: 'الحالة' },
  duties: { en: 'Duties', ar: 'الواجبات' },
  unread: { en: 'Unread', ar: 'غير مقروء' },
  noUnread: { en: 'Nothing unread.', ar: 'لا يوجد غير مقروء.' },
  presenceActive: { en: 'Active', ar: 'متاح' },
  presenceBusy: { en: 'Busy', ar: 'مشغول' },
  presenceAway: { en: 'Away', ar: 'بعيد' },
  presenceClosed: { en: 'Closed', ar: 'مغلق' },
  noDayItems: { en: 'Nothing on this day.', ar: 'لا شيء في هذا اليوم.' },

  // notifications
  createNotification: { en: 'Create Notification', ar: 'إنشاء تنبيه' },
  createValuation: { en: 'Create Valuation', ar: 'إنشاء تقييم' },
  createVote: { en: 'Create Vote', ar: 'إنشاء تصويت' },
  createElection: { en: 'Create Election', ar: 'إنشاء انتخاب' },
  pending: { en: 'Pending', ar: 'قيد الانتظار' },
  accept: { en: 'Accept', ar: 'قبول' },
  reject: { en: 'Reject', ar: 'رفض' },
  clarify: { en: 'Clarify', ar: 'توضيح' },
  complete: { en: 'Complete', ar: 'إنهاء' },
  closed: { en: 'Closed', ar: 'مغلق' },
  vote: { en: 'Vote', ar: 'تصويت' },
  type: { en: 'Type', ar: 'النوع' },
  targetDate: { en: 'Target date', ar: 'التاريخ المستهدف' },
  targetTime: { en: 'Target time', ar: 'الوقت المستهدف' },
  targetVenue: { en: 'Target venue', ar: 'المكان' },
  sent: { en: 'Sent', ar: 'مُرسَل' },
  received: { en: 'Received', ar: 'وارد' },
  freeze: { en: 'Freeze', ar: 'تجميد' },
  frozen: { en: 'Frozen', ar: 'مُجمّد' },
  editNote: { en: 'Edit note', ar: 'تعديل التنبيه' },
  conversation: { en: 'Conversation', ar: 'المحادثة' },
  replyToClarification: { en: 'Reply…', ar: 'رد…' },
  clarifyHint: { en: 'Explain in ≤20 words', ar: 'وضّح في 20 كلمة أو أقل' },
  searchNotifications: { en: 'Search by subject…', ar: 'ابحث بالموضوع…' },
  addAttachment: { en: 'Attach file', ar: 'إرفاق ملف' },
  needsResponse: { en: 'Awaiting response', ar: 'بانتظار الرد' },
  noPermission: {
    en: 'Your active identity is not authorized to create this. Switch to a role whose profile grants it.',
    ar: 'صفتك الحالية غير مخوّلة بإنشاء هذا. بدّل إلى صفة يمنحها بروفايلها.',
  },
  canReceiveOnly: { en: 'Receive only', ar: 'استقبال فقط' },

  // tools
  idgateCode: { en: 'IDGate Code', ar: 'كود IDGate' },
  idgateCodeDesc: {
    en: 'Your QR identity badge — use it as a membership or employee code at the gate.',
    ar: 'بطاقة هويتك QR — استخدمها ككود عضوية أو موظف عند البوابة.',
  },
  scanToVerify: { en: 'Scan to verify identity', ar: 'امسح للتحقق من الهوية' },
  vacancies: { en: 'Vacancies', ar: 'الوظائف' },
  postVacancy: { en: 'Post a Vacancy', ar: 'نشر وظيفة' },
  createVacancy: { en: 'Create Vacancy', ar: 'إنشاء وظيفة' },
  findVacancy: { en: 'Find Vacancy', ar: 'البحث عن وظيفة' },
  talentAcquisition: { en: 'Talent Acquisition', ar: 'استقطاب المواهب' },
  run: { en: 'Run', ar: 'تشغيل' },
  clear: { en: 'Clear', ar: 'مسح' },
  saveAndPost: { en: 'Save & post', ar: 'حفظ ونشر' },
  jobDetails: { en: 'Job details', ar: 'تفاصيل الوظيفة' },
  preferredCriteria: { en: 'Preferred criteria', ar: 'المعايير المفضلة' },
  visibilityValidity: { en: 'Visibility & validity', ar: 'الظهور والصلاحية' },
  expired: { en: 'Expired', ar: 'منتهية' },
  apply: { en: 'Apply', ar: 'تقديم' },
  applied: { en: 'Applied', ar: 'تم التقديم' },
  groups: { en: 'Groups', ar: 'المجموعات' },
  createGroup: { en: 'Create Group', ar: 'إنشاء مجموعة' },

  // tools — assessment & moved/demo tools
  valuation: { en: 'Valuation', ar: 'تقييم' },
  voting: { en: 'Voting', ar: 'تصويت' },
  election: { en: 'Election', ar: 'انتخاب' },
  supportingTools: { en: 'Supporting tools', ar: 'أدوات مساندة' },
  demoNote: {
    en: 'Still under development and displayed as a demo for illustrative only.',
    ar: 'لا يزال قيد التطوير ويُعرض كنموذج توضيحي فقط.',
  },
  ratingScale: { en: 'Rating scale', ar: 'مقياس التقييم' },
  agree: { en: 'Agree', ar: 'موافق' },
  disagree: { en: 'Disagree', ar: 'غير موافق' },
  addSubject: { en: 'Add subject', ar: 'إضافة موضوع' },
  sections: { en: 'Sections', ar: 'الأقسام' },
  numberOfSelections: { en: 'Number of selections', ar: 'عدد الاختيارات' },
  nameOfSelections: { en: 'Name of selections', ar: 'أسماء الاختيارات' },
  addSelection: { en: 'Add selection', ar: 'إضافة اختيار' },
  addSection: { en: 'Add section', ar: 'إضافة قسم' },
  selectUpTo: { en: 'Select', ar: 'اختر' },
  results: { en: 'Results', ar: 'النتائج' },
  tally: { en: 'Tally', ar: 'الإجمالي' },
  contactRequest: { en: 'Contact Request', ar: 'طلب تواصل' },
  delegationDisplay: { en: 'Delegation Display Request', ar: 'طلب عرض صلاحيات' },

  // settings / master data
  masterData: { en: 'Master Data', ar: 'البيانات الأساسية' },
  personalMasterData: { en: 'Personal Account', ar: 'الحساب الشخصي' },
  myEntities: { en: 'My Organizations', ar: 'مؤسساتي' },
  registerEntity: { en: 'Register an Organization', ar: 'تسجيل مؤسسة' },
  orgSetup: { en: 'Organization Setup', ar: 'إعداد المؤسسة' },
  communicationStructure: { en: 'Communication Structure', ar: 'هيكل التواصل' },
  connAuto: { en: 'Auto', ar: 'تلقائي' },
  connManual: { en: 'Manual', ar: 'يدوي' },
  disconnect: { en: 'Disconnect', ar: 'فصل الاتصال' },
  nodeCriteria: { en: 'Include everyone under a structure node', ar: 'شمل كل من يتبع عقدة في الهيكل' },
  authorization: { en: 'Authorization Profiles', ar: 'بروفايلات الصلاحيات' },
  positions: { en: 'Positions', ar: 'الوظائف' },
  virtualAccountsMd: { en: 'Virtual Accounts', ar: 'الحسابات الافتراضية' },
  language: { en: 'Language', ar: 'اللغة' },
  aboutConcept: { en: 'About the concept', ar: 'عن الفكرة' },
  simulation: { en: 'Guided Simulation', ar: 'محاكاة إرشادية' },
  logout: { en: 'Sign out', ar: 'تسجيل الخروج' },

  // entity / linking
  linkRequest: { en: 'Link Request', ar: 'طلب ربط' },
  link: { en: 'Link', ar: 'ربط' },
  unlink: { en: 'Unlink', ar: 'فك الربط' },
  linkedTo: { en: 'Linked to', ar: 'مرتبط بـ' },
  unlinked: { en: 'Unlinked (dormant)', ar: 'غير مرتبط (خامل)' },
  block: { en: 'Block', ar: 'حظر' },
  entityStatusDraft: { en: 'Draft', ar: 'مسودة' },
  entityStatusPending: { en: 'Pending verification', ar: 'قيد التحقق' },
  entityStatusActive: { en: 'Active', ar: 'مفعّل' },
  activate: { en: 'Verify & Activate', ar: 'تحقق وتفعيل' },

  // ── Final-test additions ──────────────────────────────────────────────────────
  // home — reactions, images, identity photo
  react: { en: 'React', ar: 'تفاعل' },
  reactLike: { en: 'Like', ar: 'إعجاب' },
  reactDislike: { en: 'Dislike', ar: 'عدم إعجاب' },
  reactHappy: { en: 'Happy', ar: 'سعيد' },
  reactSad: { en: 'Sad', ar: 'حزين' },
  reactions: { en: 'Reactions', ar: 'التفاعلات' },
  addImage: { en: 'Add image', ar: 'إضافة صورة' },
  removeImage: { en: 'Remove image', ar: 'إزالة الصورة' },
  addPhoto: { en: 'Add photo', ar: 'إضافة صورة' },
  photo: { en: 'Photo', ar: 'صورة' },

  // messages — folders, star, labels, drafts, move, search
  allMessages: { en: 'All messages', ar: 'كل الرسائل' },
  starred: { en: 'Starred', ar: 'المميّزة' },
  drafts: { en: 'Drafts', ar: 'المسودات' },
  draft: { en: 'Draft', ar: 'مسودة' },
  labels: { en: 'Labels', ar: 'التصنيفات' },
  star: { en: 'Star', ar: 'تمييز بنجمة' },
  unstar: { en: 'Unstar', ar: 'إلغاء التمييز' },
  move: { en: 'Move', ar: 'نقل' },
  moveToLabel: { en: 'Move to label', ar: 'نقل إلى تصنيف' },
  newLabel: { en: 'New label', ar: 'تصنيف جديد' },
  labelName: { en: 'Label name', ar: 'اسم التصنيف' },
  parentLabel: { en: 'Parent label', ar: 'التصنيف الأعلى' },
  noLabels: { en: 'No labels yet.', ar: 'لا توجد تصنيفات بعد.' },
  saveDraft: { en: 'Save draft', ar: 'حفظ كمسودة' },
  advancedSearch: { en: 'Advanced search', ar: 'بحث متقدم' },
  searchFrom: { en: 'From', ar: 'من' },
  searchTo: { en: 'To', ar: 'إلى' },
  dateFrom: { en: 'From date', ar: 'من تاريخ' },
  dateTo: { en: 'To date', ar: 'إلى تاريخ' },
  openAttachment: { en: 'Open', ar: 'فتح' },
  download: { en: 'Download', ar: 'تنزيل' },

  // statements (notifications) — folders, states, search, unfreeze
  statements: { en: 'Statements', ar: 'الإفادات' },
  accepted: { en: 'Accepted', ar: 'مقبول' },
  rejected: { en: 'Rejected', ar: 'مرفوض' },
  unfreeze: { en: 'Unfreeze', ar: 'إلغاء التجميد' },
  tool: { en: 'Tool', ar: 'الأداة' },
  toolType: { en: 'Tool type', ar: 'نوع الأداة' },
  notificationTool: { en: 'Notification', ar: 'تنبيه' },
  allItems: { en: 'All', ar: 'الكل' },

  // ── Master-data additions (personal account) ──────────────────────────────────
  middleName: { en: 'Middle name', ar: 'الاسم الأوسط' },
  firstName: { en: 'First name', ar: 'الاسم الأول' },
  surname: { en: 'Surname', ar: 'اسم العائلة' },
  gender: { en: 'Gender', ar: 'النوع' },
  nationality: { en: 'Nationality', ar: 'الجنسية' },
  nationality1: { en: 'Nationality 1', ar: 'الجنسية 1' },
  nationality2: { en: 'Nationality 2', ar: 'الجنسية 2' },
  nationality3: { en: 'Nationality 3', ar: 'الجنسية 3' },
  residenceCountry: { en: 'Residence country', ar: 'بلد الإقامة' },
  passport: { en: 'Passport #', ar: 'رقم جواز السفر' },
  address: { en: 'Address', ar: 'العنوان' },
  motherTongue: { en: 'Mother tongue', ar: 'اللغة الأم' },
  fluencyLevel: { en: 'Fluency level', ar: 'مستوى الإتقان' },
  language1: { en: 'Language 1', ar: 'اللغة 1' },
  language2: { en: 'Language 2', ar: 'اللغة 2' },
  levelBasic: { en: 'Basic', ar: 'مبتدئ' },
  levelAverage: { en: 'Average', ar: 'متوسط' },
  levelFluent: { en: 'Fluent', ar: 'متقن' },
  privacy: { en: 'Privacy', ar: 'الخصوصية' },
  privacyPersonal: { en: 'Personal info', ar: 'المعلومات الشخصية' },
  privacyContacts: { en: 'Contact info', ar: 'بيانات التواصل' },
  privacyEducation: { en: 'Education', ar: 'التعليم' },
  privacyCareer: { en: 'Career', ar: 'المهنة' },
  privacyPublic: { en: 'Public', ar: 'عام' },
  privacyContactsOnly: { en: 'Contacts', ar: 'جهات الاتصال' },
  privacyClosed: { en: 'Closed', ar: 'مغلق' },
  cv: { en: 'CV', ar: 'السيرة الذاتية' },
  attachCv: { en: 'Attach CV', ar: 'إرفاق السيرة الذاتية' },
  specialtiesSkills: { en: 'Specialties & Skills', ar: 'التخصصات والمهارات' },
  projectExperience: { en: 'Project Experience', ar: 'خبرات المشاريع' },
  trainingCertifications: { en: 'Training and Certifications', ar: 'التدريب والشهادات' },
  targetJob: { en: 'Target Job', ar: 'الوظيفة المستهدفة' },

  // ── Master-data additions (organization — virtual entities) ────────────────────
  virtualEntity: { en: 'Virtual entity', ar: 'الكيان الافتراضي' },
  addVirtualEntity: { en: 'Add virtual entity', ar: 'إضافة كيان افتراضي' },
  editVirtualEntity: { en: 'Edit virtual entity', ar: 'تعديل الكيان الافتراضي' },
  displayVirtualEntity: { en: 'Display virtual entity', ar: 'عرض الكيان الافتراضي' },
  deleteVirtualEntity: { en: 'Delete virtual entity', ar: 'حذف الكيان الافتراضي' },
  edit: { en: 'Edit', ar: 'تعديل' },

  // ── Strategy edition: credentials & wallet ─────────────────────────────────────
  wallet: { en: 'Credential Wallet', ar: 'محفظة الشهادات' },
  walletDesc: { en: 'Verifiable credentials issued to you — present them by QR.', ar: 'شهادات موثّقة صادرة لك — اعرضها عبر رمز QR.' },
  heldByMe: { en: 'Held by me', ar: 'بحوزتي' },
  issuedByMe: { en: 'Issued by me', ar: 'صادرة مني' },
  credentialsTrust: { en: 'Credentials & Trust', ar: 'الشهادات والثقة' },
  issuer: { en: 'Issuer', ar: 'الجهة المُصدِرة' },
  holder: { en: 'Holder', ar: 'الحامل' },
  issued: { en: 'Issued', ar: 'تاريخ الإصدار' },
  serial: { en: 'Serial', ar: 'الرقم التسلسلي' },
  presentQr: { en: 'Present QR', ar: 'عرض رمز QR' },
  issueCredential: { en: 'Issue credential', ar: 'إصدار شهادة' },
  issueCredentialDesc: { en: 'Issue a signed credential to a verified identity.', ar: 'أصدر شهادة موقّعة إلى هوية موثّقة.' },
  credentialType: { en: 'Credential type', ar: 'نوع الشهادة' },
  credentialTitle: { en: 'Title', ar: 'العنوان' },
  claims: { en: 'Attributes', ar: 'البيانات' },
  addClaim: { en: 'Add attribute', ar: 'إضافة بيان' },
  claimLabel: { en: 'Label', ar: 'المسمّى' },
  claimValue: { en: 'Value', ar: 'القيمة' },
  issueNow: { en: 'Sign & issue', ar: 'توقيع وإصدار' },
  revoke: { en: 'Revoke', ar: 'إلغاء' },
  revoked: { en: 'Revoked', ar: 'ملغاة' },
  issuerNotVerified: { en: 'Only verified identities can issue credentials.', ar: 'الجهات الموثّقة فقط يمكنها إصدار الشهادات.' },
  noCredentials: { en: 'No credentials yet', ar: 'لا توجد شهادات بعد' },
  signatureSimulated: { en: 'Signature is simulated for this demo (hash is real SHA-256).', ar: 'التوقيع محاكى لهذا العرض (التجزئة SHA-256 حقيقية).' },

  // ── Verify ─────────────────────────────────────────────────────────────────────
  verifyWithIdgate: { en: 'Verify with IDGate', ar: 'تحقّق عبر IDGate' },
  verifyDesc: { en: 'Paste or pick a credential token to check its authenticity.', ar: 'الصق أو اختر رمز شهادة للتحقق من صحته.' },
  credentialToken: { en: 'Credential token', ar: 'رمز الشهادة' },
  pickCredential: { en: 'Or pick a known credential', ar: 'أو اختر شهادة معروفة' },
  verifyNow: { en: 'Verify now', ar: 'تحقّق الآن' },
  verified: { en: 'Verified', ar: 'موثّقة' },
  verifiedOk: { en: 'Authentic — hash matches the issuer’s signature.', ar: 'صحيحة — التجزئة تطابق توقيع المُصدِر.' },
  tampered: { en: 'Tampered', ar: 'تم العبث بها' },
  tamperedMsg: { en: 'The content does not match the signed hash.', ar: 'المحتوى لا يطابق التجزئة الموقّعة.' },
  notFound: { en: 'No credential found for this token.', ar: 'لا توجد شهادة بهذا الرمز.' },
  revokedWarn: { en: 'This credential has been revoked by its issuer.', ar: 'تم إلغاء هذه الشهادة من قبل المُصدِر.' },

  // ── Signed receipts / request-to-pay ─────────────────────────────────────────────
  requiresSignature: { en: 'Requires signature', ar: 'يتطلب توقيعًا' },
  requiresSignatureHint: { en: 'Recipient must e-sign to accept, producing a legal receipt.', ar: 'يجب على المستلم التوقيع إلكترونيًا للقبول، مع إنشاء إيصال قانوني.' },
  signToAccept: { en: 'Sign to accept', ar: 'وقّع للقبول' },
  signedReceipt: { en: 'Signed receipt', ar: 'إيصال موقّع' },
  receipt: { en: 'Receipt', ar: 'الإيصال' },
  exportReceipt: { en: 'Export', ar: 'تصدير' },
  signedBy: { en: 'Signed by', ar: 'وقّع بواسطة' },
  signedAt: { en: 'Signed at', ar: 'وقت التوقيع' },
  chainHash: { en: 'Chain hash', ar: 'تجزئة السلسلة' },
  requestPayment: { en: 'Request payment (EGP)', ar: 'طلب دفع (ج.م)' },
  amountDue: { en: 'Amount due', ar: 'المبلغ المستحق' },
  payNow: { en: 'Pay now', ar: 'ادفع الآن' },
  payWith: { en: 'Pay with', ar: 'ادفع عبر' },
  paid: { en: 'Paid', ar: 'مدفوع' },
  paymentRef: { en: 'Reference', ar: 'المرجع' },
  paymentDoneCred: { en: 'A payment receipt was added to your wallet.', ar: 'تمت إضافة إيصال الدفع إلى محفظتك.' },

  // ── Tawkeel ──────────────────────────────────────────────────────────────────────
  tawkeel: { en: CONCEPT_17_ENABLED ? 'Mandate' : 'Digital Tawkeel', ar: CONCEPT_17_ENABLED ? 'التوكيل' : 'التوكيل الرقمي' },
  tawkeelDesc: { en: 'Grant, revoke and audit powers of attorney between verified identities.', ar: 'منح وإلغاء وتدقيق التوكيلات بين الهويات الموثّقة.' },
  grantedByMe: { en: 'Granted by me', ar: 'منحتها' },
  grantedToMe: { en: 'Granted to me', ar: 'مُنحت لي' },
  grantTawkeel: { en: CONCEPT_17_ENABLED ? 'Grant mandate' : 'Grant tawkeel', ar: 'منح توكيل' },
  grantee: { en: 'Grantee', ar: 'المُوكَّل إليه' },
  grantor: { en: 'Grantor', ar: 'المُوكِّل' },
  limit: { en: 'Limit', ar: 'الحد' },
  validity: { en: 'Validity', ar: 'الصلاحية' },
  signGrant: { en: 'Sign & grant', ar: 'توقيع ومنح' },
  auditTrail: { en: 'Audit trail', ar: 'سجل التدقيق' },
  actingUnderTawkeel: { en: 'Acting under tawkeel', ar: 'يتصرف بموجب توكيل' },
  noTawkeels: { en: CONCEPT_17_ENABLED ? 'No mandates yet' : 'No tawkeels yet', ar: 'لا توجد توكيلات بعد' },
  tawkeelGranted: { en: 'Granted', ar: 'مُنح' },
  tawkeelExercised: { en: 'Exercised', ar: 'مُورس' },
  tawkeelRevoked: { en: 'Revoked', ar: 'أُلغي' },

  // ── Verification tiers (onboarding import + entity) ──────────────────────────────
  importIdentity: { en: 'Import a verified identity', ar: 'استيراد هوية موثّقة' },
  importEgypass: { en: 'Import from Egypass', ar: 'استيراد من إيجي باس' },
  importValify: { en: 'Verify with Valify', ar: 'التحقق عبر Valify' },
  importSimulated: { en: 'Simulated national-rail verification for this demo.', ar: 'تحقق محاكى عبر المنصات القومية لهذا العرض.' },
  manualKyc: { en: 'Register manually (KYC)', ar: 'التسجيل يدويًا (التحقق)' },
  entityVerified: { en: 'Registry verified', ar: 'موثّق بالسجل' },
  runRegistryCheck: { en: 'Run GAFI / ETA check', ar: 'تشغيل فحص الهيئة / الضرائب' },
  registryChecking: { en: 'Checking commercial register & tax card…', ar: 'جارٍ فحص السجل التجاري والبطاقة الضريبية…' },

  // ── Hiring loop ────────────────────────────────────────────────────────────────
  applicants: { en: 'Applicants', ar: 'المتقدمون' },
  shortlist: { en: 'Shortlist', ar: 'القائمة المختصرة' },
  shortlisted: { en: 'Shortlisted', ar: 'في القائمة' },
  hire: { en: 'Hire', ar: 'توظيف' },
  hired: { en: 'Hired', ar: 'تم التوظيف' },
  closeVacancy: { en: 'Close vacancy', ar: 'إغلاق الوظيفة' },
  hireDesc: { en: 'Hiring mints a role identity and issues an employment credential.', ar: 'التوظيف ينشئ هوية وظيفية ويُصدر شهادة عمل.' },
}

/** UI language offered in Preferences. Domain/bilingual content follows `Lang`
 *  (French/German read the English side of bilingual labels); dictionary strings
 *  (`t()`) are fully translated for all four. */
export type UiLang = 'ar' | 'en' | 'fr' | 'de'
export const UI_LANGS: { key: UiLang; label: string }[] = [
  { key: 'ar', label: 'العربية' },
  { key: 'en', label: 'English' },
  { key: 'fr', label: 'Français' },
  { key: 'de', label: 'Deutsch' },
]

export function tr(key: keyof typeof STRINGS | string, lang: Lang, ui: UiLang = lang): string {
  const entry = STRINGS[key as string]
  if (!entry) return key as string
  if (ui === 'fr') return FR[key as string] ?? entry.en
  if (ui === 'de') return DE[key as string] ?? entry.en
  return entry[lang]
}

interface I18nStore {
  /** Content language for bilingual (EN/AR) labels — 'ar' only when the UI is Arabic. */
  lang: Lang
  /** The chosen UI language. */
  ui: UiLang
  setLang: (l: Lang) => void
  setUi: (u: UiLang) => void
  toggle: () => void
}

export const useI18n = create<I18nStore>()(
  persist(
    (set, get) => ({
      lang: 'en',
      ui: 'en',
      setLang: (lang) => set({ lang, ui: lang }),
      setUi: (ui) => set({ ui, lang: ui === 'ar' ? 'ar' : 'en' }),
      toggle: () => {
        const next = get().lang === 'en' ? 'ar' : 'en'
        set({ lang: next, ui: next })
      },
    }),
    {
      name: 'idgate.lang',
      version: 1,
      // v1: added `ui` (4 languages). Older stores only had `lang`.
      migrate: (persisted: any) => ({ ...persisted, ui: persisted?.ui ?? persisted?.lang ?? 'en' }),
    },
  ),
)

/** Convenience hook returning `{ lang, ui, t, dir, isRtl }`. */
export function useLang() {
  const lang = useI18n((s) => s.lang)
  const ui = useI18n((s) => s.ui) ?? lang
  const t = (key: keyof typeof STRINGS | string) => tr(key, lang, ui)
  return { lang, ui, t, dir: lang === 'ar' ? ('rtl' as const) : ('ltr' as const), isRtl: lang === 'ar' }
}

/** Pick the right side of a bilingual label. */
export function bl(label: { en: string; ar: string } | undefined, lang: Lang): string {
  if (!label) return ''
  return label[lang]
}
