import { useLang } from '@/i18n'
import { ActorLine } from '@/components/identity'
import { Badge, Card, Sheet } from '@/ui/primitives'
import { formatDate } from '@/lib/identity'
import { countryLabel, extraLanguages, languageLabel, nationalityLabel, profileSectionVisible } from '@/lib/recruitment'
import { talentRoles } from '@/lib/talentSearch'
import { CONCEPT_18_ENABLED } from '@/lib/concept18'
import type { TalentContext } from '@/lib/talentSearch'
import type { NormalCharacter } from '@/types'

type ProfileRow = [string, string | undefined]

function ProfileRows({ rows }: { rows: ProfileRow[] }) {
  return <dl className="space-y-3">
    {rows.map(([label, value]) => <div key={label} className="grid min-w-0 gap-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] sm:gap-4">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="min-w-0 whitespace-pre-wrap break-words text-sm text-slate-800 [overflow-wrap:anywhere]">{value || '—'}</dd>
    </div>)}
  </dl>
}

/** Read-only master data. Permission decisions are repeated at render time, including an open profile. */
export function TalentProfile({ person, context, onClose, openingPointer }: { person: NormalCharacter | null; context: TalentContext; onClose: () => void; openingPointer?: { x: number; y: number; time: number } }) {
  const { lang, isRtl } = useLang()
  const L = (en: string, ar: string) => isRtl ? ar : en
  const visible = !!person && profileSectionVisible(person, 'personalInfo', context)
  const extras = person ? extraLanguages(person) : []
  const motherLevel = person?.motherTongueLevel ?? person?.languages?.find(item => item.language === person.motherTongue)?.level
  const levels = { Basic: L('Basic', 'أساسي'), Average: L('Average', 'متوسط'), Fluent: L('Fluent', 'بطلاقة') }
  const rows = (section: keyof NormalCharacter['privacy'], content: ProfileRow[], heading: string) => (
    <section className="space-y-3" aria-label={heading}>
      <h3 className="text-sm font-semibold text-slate-800">{heading}</h3>
      <Card className="p-4">
        {person && profileSectionVisible(person, section, context) ? <ProfileRows rows={content} /> :
          <p className="text-sm text-slate-500">{L('This section is private.', 'هذا القسم خاص.')}</p>}
      </Card>
    </section>
  )
  return <div className="contents" onClickCapture={event => {
    // A second click in a double-click can land on the newly mounted backdrop.
    // Ignore only that follow-up at the opener's coordinates; Close/Escape and
    // backdrop clicks elsewhere remain immediate. Capture also covers the portal.
    if (openingPointer && performance.now() - openingPointer.time < 500 &&
      Math.abs(event.clientX - openingPointer.x) <= 4 && Math.abs(event.clientY - openingPointer.y) <= 4 &&
      event.target instanceof HTMLElement && event.target.classList.contains('ui-dialog-backdrop')) event.stopPropagation()
  }}><Sheet open={visible} onClose={onClose} title={L('Account master data', 'البيانات الأساسية للحساب')}>
    {person && visible && <div className="min-w-0 space-y-5" data-testid="talent-profile">
      <div className="rounded-xl bg-slate-50 p-4"><ActorLine actor={{ kind: 'normal', normalId: person.id }} size={44} /></div>
      {rows('personalInfo', [
        [L('First name', 'الاسم الأول'), person.firstName],
        [L('Middle name', 'الاسم الأوسط'), person.middleName],
        [L('Surname', 'اللقب'), person.surname],
        [L('Search name', 'اسم البحث'), person.searchName],
        [L('Internal code', 'الرمز الداخلي'), person.internalCode],
        [L('Gender', 'النوع'), person.gender === 'Male' ? L('Male', 'ذكر') : L('Female', 'أنثى')],
        [L('Date of birth', 'تاريخ الميلاد'), person.dateOfBirth ? formatDate(person.dateOfBirth, lang) : undefined],
        [L('Nationality', 'الجنسية'), person.nationalities.map(country => nationalityLabel(country, lang)).join(' · ')],
        [L('Residence country', 'بلد الإقامة'), countryLabel(person.residenceCountry, lang)],
        [L('City', 'المدينة'), person.city],
        [L('Address', 'العنوان'), person.address1],
        [L('National ID', 'الرقم القومي'), person.nationalId],
        [L('Passport', 'جواز السفر'), person.passports?.join(' · ')],
        [L('Driving license', 'رخصة القيادة'), person.drivingLicense],
      ], L('Personal details', 'البيانات الشخصية'))}
      {rows('languages', [
        [L('Mother tongue', 'اللغة الأم'), languageLabel(person.motherTongue, lang) + (motherLevel ? ' · ' + levels[motherLevel] : '')],
        [L('Language 1', 'اللغة الأولى'), extras[0] ? languageLabel(extras[0].language, lang) + ' · ' + levels[extras[0].level] : undefined],
        [L('Language 2', 'اللغة الثانية'), extras[1] ? languageLabel(extras[1].language, lang) + ' · ' + levels[extras[1].level] : undefined],
      ], L('Languages', 'اللغات'))}
      {rows('contactsInfo', [
        [L('Mobile', 'المحمول'), person.contacts.mobile],
        [L('Email', 'البريد الإلكتروني'), person.contacts.email],
        [L('Landline', 'الهاتف الأرضي'), person.contacts.landline],
        [L('LinkedIn', 'لينكدإن'), person.contacts.linkedIn],
        [L('Facebook', 'فيسبوك'), person.contacts.facebook],
        [L('WhatsApp', 'واتساب'), person.contacts.whatsApp],
      ], L('Contact details', 'بيانات الاتصال'))}
      {rows('education', [
        [L('School', 'المدرسة'), person.education?.school],
        [L('University', 'الجامعة'), person.education?.university],
        [L('Postgraduate', 'الدراسات العليا'), person.education?.postgraduate],
        [L('PhD', 'الدكتوراه'), person.education?.phd],
        [L('Training and certifications', 'التدريب والشهادات'), person.career?.trainingCertifications],
      ], L('Education', 'التعليم'))}
      {rows('career', [
        [L('Title', 'المسمى'), person.career?.title],
        [L('Profession', 'المهنة'), person.career?.profession],
        [L('Field', 'التخصص'), person.career?.field],
        [L('Industry', 'المجال'), person.career?.industry],
        [L('Specialties & skills', 'التخصصات والمهارات'), person.career?.specialtiesSkills],
        [L('Project experience', 'خبرة المشاريع'), person.career?.projectExperience],
        [L('Career history', 'السجل المهني'), person.career?.history],
        [L('Target job', 'الوظيفة المستهدفة'), person.career?.targetJob],
        [L('CV', 'السيرة الذاتية'), person.career?.cv?.name],
      ], L('Career', 'المسار المهني'))}
      {profileSectionVisible(person, 'career', context) && <section className="space-y-3" aria-label={L('Virtual accounts', 'الحسابات الافتراضية')}>
        <h3 className="text-sm font-semibold text-slate-800">{L('Virtual accounts', 'الحسابات الافتراضية')}</h3>
        {talentRoles(person, context).length ? talentRoles(person, context).map(({ virtual, link, organization }) => <Card key={virtual.id} className="min-w-0 space-y-2 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0 flex-1 [overflow-wrap:anywhere]"><p className="text-sm font-semibold text-slate-800">{virtual.positionName}</p><p className="mt-1 text-xs text-slate-500">{organization?.commercialName}</p></div>
            <Badge tone={link.status === 'active' ? 'green' : 'slate'}>{link.status === 'active' ? L('Present', 'حالي') : link.status === 'blocked' ? L('Blocked', 'محظور') : L('Unlinked', 'غير مرتبط')}</Badge>
          </div>
          <p className="text-xs text-slate-500">{formatDate(link.connectedAt ?? virtual.createdAt, lang)} · {link.status === 'active' ? L('Present', 'حتى الآن') : link.disconnectedAt ? formatDate(link.disconnectedAt, lang) : '—'}</p>
          {!CONCEPT_18_ENABLED && (person.id === context.normalId || virtual.delegationDisplay) && (link.delegations ?? (link.delegation ? [link.delegation] : [])).map((grant, index) => <p key={index} className="text-xs text-slate-600 [overflow-wrap:anywhere]">{grant.subject}{grant.limit ? ' · ' + grant.limit : ''}{grant.limitAmount != null ? ' · ' + grant.limitAmount.toLocaleString() : ''}</p>)}
        </Card>) : <p className="text-sm text-slate-500">{L('No visible linked positions.', 'لا توجد مناصب مرتبطة ظاهرة.')}</p>}
      </section>}
    </div>}
  </Sheet></div>
}
