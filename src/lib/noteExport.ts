import type { Workbook, Worksheet } from 'exceljs'
import type { ActorRef, NoteRecipient, NoteStatus, Notification } from '@/types'
import { NOTE_KIND_LABELS, assessmentTypeLabel, RATING_LABELS, RATING_ORDER } from '@/data/reference'
import { actorKey } from '@/lib/identity'
import { isAssessmentNote, isNoteClosed, isNotResponded } from '@/lib/notifications'

type Lang = 'en' | 'ar'
type ResolveActor = (actor: ActorRef) => { displayName: string; address?: string }
const text = (lang: Lang, en: string, ar: string) => lang === 'ar' ? ar : en

export function recipientStatusLabel(recipient: NoteRecipient, lang: Lang): string {
  if (isNotResponded(recipient)) return text(lang, 'Not Respond', 'لم يرد')
  return noteStatusLabel(recipient.status, lang)
}

function noteStatusLabel(status: NoteStatus, lang: Lang): string {
  const labels: Record<NoteStatus, [string, string]> = {
    pending: ['Pending', 'قيد الانتظار'], accepted: ['Accepted', 'مقبول'],
    rejected: ['Rejected', 'مرفوض'], clarify: ['Clarify', 'توضيح'], closed: ['Closed', 'مغلق'],
  }
  return labels[status][lang === 'ar' ? 1 : 0]
}

export interface AssessmentSummaryRow {
  groupId: string
  group: string
  outcome: string
  count: number
  total: number
  share: number
}

/** All percentages use the full recipient list, including deadline non-responses. */
export function assessmentSummary(note: Notification, lang: Lang): AssessmentSummaryRow[] {
  const recipients = note.recipients ?? []
  const total = recipients.length
  const notResponded = recipients.filter(isNotResponded)
  const eligible = recipients.filter(recipient => !isNotResponded(recipient))
  const submitted = eligible.filter(recipient => recipient.status === 'closed')
  const rows: AssessmentSummaryRow[] = []
  let groupId = 'valuation'
  const add = (group: string, outcome: string, count: number) => rows.push({ groupId, group, outcome, count, total, share: total ? count / total : 0 })
  const missing = (group: string, responded: number) => {
    add(group, text(lang, 'Pending', 'قيد الانتظار'), eligible.length - responded)
    add(group, text(lang, 'Not Respond', 'لم يرد'), notResponded.length)
  }
  if (note.kind === 'valuation') {
    const group = text(lang, 'Valuation', 'التقييم')
    for (const rating of RATING_ORDER) add(group, RATING_LABELS[rating][lang], submitted.filter(recipient => recipient.rating === rating).length)
    missing(group, submitted.filter(recipient => recipient.rating).length)
  } else if (note.sections?.length) {
    note.sections.forEach((section, index) => {
      groupId = 'section-' + index
      const group = section.name || text(lang, 'Section ' + (index + 1), 'القسم ' + (index + 1))
      section.options.forEach(option => add(group, option, submitted.filter(recipient => recipient.sectionChoices?.[index]?.includes(option)).length))
      missing(group, submitted.filter(recipient => (recipient.sectionChoices?.[index]?.length ?? 0) > 0).length)
    })
  } else {
    for (const [index, item] of (note.ballot ?? []).entries()) {
      groupId = 'ballot-' + index
      const agree = submitted.filter(recipient => recipient.ballotChoices?.[index] === 'agree').length
      const disagree = submitted.filter(recipient => recipient.ballotChoices?.[index] === 'disagree').length
      add(item, text(lang, 'Agree', 'موافق'), agree)
      add(item, text(lang, 'Disagree', 'غير موافق'), disagree)
      missing(item, agree + disagree)
    }
  }
  return rows
}

const palette = { navy: 'FF203E56', pale: 'FFEDF6FB', ink: 'FF202F3B', white: 'FFFFFFFF', line: 'FFDCE5EB' }
function setup(sheet: Worksheet, widths: number[], rtl: boolean) {
  sheet.properties.defaultRowHeight = 21
  sheet.views = [{ showGridLines: false, rightToLeft: rtl, state: 'frozen', ySplit: 3 }]
  sheet.columns = widths.map(width => ({ width }))
  sheet.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 }
}
function title(sheet: Worksheet, value: string, columns: number) {
  sheet.mergeCells(1, 1, 1, columns)
  sheet.getCell('A1').value = value
  sheet.getRow(1).height = 36
  sheet.getCell('A1').font = { name: 'Calibri', size: 18, bold: true, color: { argb: palette.white } }
  sheet.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: palette.navy } }
  sheet.getCell('A1').alignment = { vertical: 'middle', wrapText: true }
}
function tableHeader(sheet: Worksheet, values: string[], row = sheet.rowCount + 1) {
  const target = sheet.getRow(row)
  target.values = values
  target.height = 30
  target.eachCell(cell => {
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: palette.navy } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: palette.pale } }
    cell.alignment = { vertical: 'middle', wrapText: true }
    cell.border = { bottom: { style: 'thin', color: { argb: palette.line } } }
  })
}
function finish(sheet: Worksheet) {
  sheet.eachRow((row, index) => {
    if (index === 1) return
    let maxLines = 1
    row.eachCell((cell, column) => {
      cell.font = { name: 'Calibri', size: 11, color: { argb: palette.ink }, ...cell.font }
      cell.alignment = { vertical: 'top', wrapText: true, ...cell.alignment }
      const width = cell.isMerged && column > 1 ? 96 : (sheet.getColumn(column).width ?? 20)
      const contents = typeof cell.value === 'string' ? cell.value : ''
      maxLines = Math.max(maxLines, ...contents.split('\n').map(line => Math.ceil(line.length / Math.max(10, width - 3))))
    })
    row.height = Math.min(409, Math.max(row.height ?? 21, maxLines * 16 + 8))
  })
}
function dateValue(value?: string): Date | string {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date
}
function systemLabel(code: string | undefined, lang: Lang): string {
  const labels: Record<string, [string, string]> = {
    edited: ['Note updated', 'تم تحديث الإفادة'], frozen: ['Frozen (no reply)', 'تم التجميد (بلا رد)'],
    unfrozen: ['Unfrozen (no reply)', 'تم إلغاء التجميد (بلا رد)'], cancelled: ['Cancelled', 'تم الإلغاء'],
    'deadline-open': ['Target date passed; note remains open', 'تجاوز الموعد المستهدف والإفادة لا تزال مفتوحة'],
    'deadline-closed': ['Target date passed; closed automatically', 'تجاوز الموعد المستهدف وأُغلقت الإفادة تلقائيًا'],
  }
  return code && labels[code] ? labels[code][lang === 'ar' ? 1 : 0] : code ?? ''
}

/** Build a real XLSX workbook. The Excel library is loaded only on Download. */
export async function buildNoteWorkbook(note: Notification, resolve: ResolveActor, lang: Lang = 'en'): Promise<Workbook> {
  const ExcelJS = await import('exceljs')
  const workbook = new ExcelJS.default.Workbook()
  workbook.creator = 'IDGate'
  workbook.created = new Date()
  workbook.modified = workbook.created
  const rtl = lang === 'ar'
  const recipients = note.recipients ?? []
  const summary = workbook.addWorksheet(text(lang, 'Summary', 'الملخص'))
  setup(summary, [28, 48, 18, 18, 18], rtl)
  summary.views = [{ showGridLines: false, rightToLeft: rtl }]
  title(summary, text(lang, 'IDGate statement report', 'تقرير إفادة IDGate'), 5)
  const metadata: [string, string | Date][] = [
    [text(lang, 'Type', 'النوع'), NOTE_KIND_LABELS[note.kind][lang]],
    ...(note.evalType ? [[text(lang, 'Assessment type', 'نوع التقييم'), assessmentTypeLabel(note.kind, note.evalType)[lang]] as [string, string]] : []),
    [text(lang, 'Subject', 'الموضوع'), note.subject],
    [text(lang, 'Message', 'الرسالة'), note.body],
    [text(lang, 'Sender', 'المرسل'), resolve(note.from).displayName],
    [text(lang, 'Note state', 'حالة الإفادة'), note.cancelled ? text(lang, 'Cancelled', 'ملغى') : isNoteClosed(note) ? text(lang, 'Closed', 'مغلق') : note.frozen ? text(lang, 'Frozen', 'مجمّد') : text(lang, 'Open', 'مفتوح')],
    [text(lang, 'Created (UTC)', 'تاريخ الإنشاء (UTC)'), dateValue(note.createdAt)],
    [text(lang, 'Target date', 'التاريخ المستهدف'), dateValue(note.targetDate)],
    [text(lang, 'Target time', 'الوقت المستهدف'), note.targetTime ?? ''],
    [text(lang, 'Target venue', 'المكان المستهدف'), note.targetVenue ?? ''],
    [text(lang, 'Statement ID', 'معرف الإفادة'), note.id],
  ]
  for (const [label, value] of metadata) {
    const row = summary.addRow([label, value])
    summary.mergeCells(row.number, 2, row.number, 5)
    row.getCell(1).font = { bold: true, color: { argb: palette.navy } }
    if (value instanceof Date) row.getCell(2).numFmt = label === text(lang, 'Target date', 'التاريخ المستهدف') ? 'yyyy-mm-dd' : 'yyyy-mm-dd hh:mm'
  }
  summary.addRow([])
  tableHeader(summary, [text(lang, 'Recipient status', 'حالة المستلم'), text(lang, 'Count', 'العدد'), text(lang, 'Share of recipients', 'نسبة المستلمين')])
  const statusCounts = new Map<string, number>()
  recipients.forEach(recipient => { const status = recipientStatusLabel(recipient, lang); statusCounts.set(status, (statusCounts.get(status) ?? 0) + 1) })
  for (const [status, count] of statusCounts) {
    const row = summary.addRow([status, count, recipients.length ? count / recipients.length : 0])
    row.getCell(3).numFmt = '0.0%'
  }
  summary.addRow([text(lang, 'Total recipients', 'إجمالي المستلمين'), recipients.length, recipients.length ? 1 : 0]).getCell(3).numFmt = '0.0%'
  if (isAssessmentNote(note)) {
    summary.addRow([])
    tableHeader(summary, [text(lang, 'Result group', 'مجموعة النتائج'), text(lang, 'Result', 'النتيجة'), text(lang, 'Count', 'العدد'), text(lang, 'Total recipients', 'إجمالي المستلمين'), text(lang, 'Share of recipients', 'نسبة المستلمين')])
    for (const result of assessmentSummary(note, lang)) {
      const row = summary.addRow([result.group, result.outcome, result.count, result.total, result.share])
      row.getCell(5).numFmt = '0.0%'
    }
    if (note.sections?.some(section => section.max > 1)) {
      const row = summary.addRow([text(lang, 'Multiple selections', 'اختيارات متعددة'), text(lang, 'Recipients may select more than one option; option percentages can add to more than 100%.', 'يمكن للمستلم اختيار أكثر من خيار، لذلك قد يتجاوز مجموع نسب الخيارات ١٠٠٪.')])
      summary.mergeCells(row.number, 2, row.number, 5)
    }
  }

  const detail = workbook.addWorksheet(text(lang, 'Recipients', 'المستلمون'))
  const resultHeaders = note.kind === 'valuation'
    ? [text(lang, 'Rating', 'التقييم')]
    : note.sections?.length ? note.sections.map((section, index) => section.name || text(lang, 'Section ' + (index + 1), 'القسم ' + (index + 1))) : note.ballot ?? []
  setup(detail, [32, 45, 20, ...resultHeaders.map(() => 36)], rtl)
  title(detail, text(lang, 'Recipient details', 'تفاصيل المستلمين'), 3 + resultHeaders.length)
  const headers = [text(lang, 'Recipient', 'المستلم'), text(lang, 'Account', 'الحساب'), text(lang, 'Status', 'الحالة'), ...resultHeaders]
  tableHeader(detail, headers, 3)
  for (const recipient of recipients) {
    const actor = resolve(recipient.ref)
    const noResponse = isNotResponded(recipient)
    const unpublished = noResponse || recipient.status !== 'closed'
    const missing = text(lang, noResponse ? 'Not Respond' : 'Pending', noResponse ? 'لم يرد' : 'قيد الانتظار')
    const results = note.kind === 'valuation' ? [unpublished ? missing : recipient.rating ? RATING_LABELS[recipient.rating][lang] : missing]
      : note.sections?.length ? note.sections.map((_, index) => unpublished ? missing : recipient.sectionChoices?.[index]?.join(', ') || missing)
      : (note.ballot ?? []).map((_, index) => unpublished ? missing : recipient.ballotChoices?.[index] ? text(lang, recipient.ballotChoices[index] === 'agree' ? 'Agree' : 'Disagree', recipient.ballotChoices[index] === 'agree' ? 'موافق' : 'غير موافق') : missing)
    detail.addRow([actor.displayName, actor.address || actorKey(recipient.ref), recipientStatusLabel(recipient, lang), ...results])
  }
  detail.autoFilter = { from: { row: 3, column: 1 }, to: { row: Math.max(3, detail.rowCount), column: headers.length } }

  const history = workbook.addWorksheet(text(lang, 'Status history', 'سجل الحالات'))
  setup(history, [32, 45, 23, 32, 24, 54], rtl)
  title(history, text(lang, 'Recipient status history', 'سجل حالات المستلمين'), 6)
  tableHeader(history, [text(lang, 'Recipient', 'المستلم'), text(lang, 'Account', 'الحساب'), text(lang, 'Date and time (UTC)', 'التاريخ والوقت (UTC)'), text(lang, 'Changed by', 'بواسطة'), text(lang, 'Status', 'الحالة'), text(lang, 'Activity', 'النشاط')], 3)
  for (const recipient of recipients) {
    const actor = resolve(recipient.ref)
    history.addRow([actor.displayName, actor.address || actorKey(recipient.ref), dateValue(note.createdAt), resolve(note.from).displayName, noteStatusLabel('pending', lang), text(lang, 'Created', 'تم الإنشاء')])
    for (const entry of recipient.thread.filter(entry => entry.type === 'status' || entry.type === 'system')) {
      history.addRow([actor.displayName, actor.address || actorKey(recipient.ref), dateValue(entry.at), resolve(entry.by).displayName, entry.status ? noteStatusLabel(entry.status, lang) : entry.text === 'deadline-closed' && isNotResponded(recipient) ? text(lang, 'Not Respond', 'لم يرد') : '', entry.type === 'system' ? systemLabel(entry.text, lang) : entry.text ?? text(lang, 'Status changed', 'تم تغيير الحالة')])
    }
  }
  history.getColumn(3).numFmt = 'yyyy-mm-dd hh:mm:ss'
  history.autoFilter = { from: { row: 3, column: 1 }, to: { row: Math.max(3, history.rowCount), column: 6 } }
  workbook.eachSheet(finish)
  return workbook
}

export async function downloadNoteWorkbook(note: Notification, resolve: ResolveActor, lang: Lang = 'en'): Promise<void> {
  const workbook = await buildNoteWorkbook(note, resolve, lang)
  const data = await workbook.xlsx.writeBuffer()
  const blob = new Blob([new Uint8Array(data)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'IDGate-' + (note.subject.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').slice(0, 70) || note.id) + '.xlsx'
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}
