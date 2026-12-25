import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, BookOpenText, Check, Download, Eye, FileText, ImagePlus, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import { useStore } from '@/store'
import { useLang } from '@/i18n'
import { useDirectory } from '@/lib/userScope'
import { useResolveActor } from '@/components/identity'
import { RecipientPicker } from '@/components/RecipientPicker'
import { actorKey, formatDate } from '@/lib/identity'
import { CONCEPT_19_ENABLED } from '@/lib/concept19'
import { canUseNoteStore, ownsStoredNote, NOTE_FILE_ACCEPT, NOTE_FILE_COUNT, NOTE_FILE_LIMIT, NOTE_TEXT_LIMIT, noteFileType, uploadNoteFile, readNoteFile } from '@/lib/storedNotes'
import type { ActorRef } from '@/types'
import type { StoredNote, StoredNoteAttachment } from '@/types/storedNotes'
import { Button, EmptyState, Field, Input, Sheet, Textarea, cx } from '@/ui/primitives'
import './note-store.css'

type PendingFile = { key: string; file: File; uploaded?: StoredNoteAttachment }

export function NoteStore() {
  const state = useStore(), navigate = useNavigate(), { isRtl } = useLang()
  const L = (en: string, ar: string) => isRtl ? ar : en
  return <div className="note-store-page cw-page min-w-0 space-y-5">
    <Button variant="ghost" size="sm" onClick={() => navigate('/settings')}><ArrowLeft size={16} className={isRtl ? 'rotate-180' : ''} />{L('Settings', 'الإعدادات')}</Button>
    <header className="note-store-heading"><span><BookOpenText size={24} /></span><div><p>{L('A place for the details', 'مساحة للتفاصيل')}</p><h1>{L('Note Store', 'مخزن الملاحظات')}</h1><p>{L('Keep notes and files about accounts in your directory.', 'احفظ ملاحظات وملفات حول الحسابات في دليلك.')}</p></div></header>
    {!CONCEPT_19_ENABLED || !canUseNoteStore(state) ? <EmptyState icon={<BookOpenText size={28} />} title={L('Note Store is unavailable for this account', 'مخزن الملاحظات غير متاح لهذا الحساب')} subtitle={L('Choose your personal account or an active virtual account.', 'اختر حسابك الشخصي أو حسابًا افتراضيًا نشطًا.')} />
      : <Notebook key={state.normalId + ':' + actorKey(state.active!)} />}
  </div>
}

function Notebook() {
  const state = useStore(), { lang, isRtl } = useLang(), resolve = useResolveActor(), directory = useDirectory()
  const L = (en: string, ar: string) => isRtl ? ar : en
  const [tab, setTab] = useState<'compose' | 'log'>('compose'), [query, setQuery] = useState('')
  const [account, setAccount] = useState<ActorRef | null>(null), [subject, setSubject] = useState(''), [note, setNote] = useState('')
  const [editing, setEditing] = useState<string | undefined>(), [attachments, setAttachments] = useState<StoredNoteAttachment[]>([]), [pending, setPending] = useState<PendingFile[]>([])
  const [displayId, setDisplayId] = useState<string | null>(null), [deleteId, setDeleteId] = useState<string | null>(null)
  const [error, setError] = useState(''), [saved, setSaved] = useState(false), [busy, setBusy] = useState(false), [formKey, setFormKey] = useState(0)
  const fileInput = useRef<HTMLInputElement>(null), controller = useRef<AbortController>(), disposed = useRef(false), saving = useRef(false)
  useEffect(() => { disposed.current = false; return () => { disposed.current = true; controller.current?.abort() } }, [])
  const all = (state.storedNotes ?? []).filter(item => ownsStoredNote(item, state.normalId, state.active)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const needle = query.trim().toLocaleLowerCase()
  const visible = all.filter(item => !needle || [item.accountName, item.accountAddress, item.subject, resolve(item.account).displayName, resolve(item.account).searchName, resolve(item.account).address].some(value => value?.toLocaleLowerCase().includes(needle)))
  const display = all.find(item => item.id === displayId), deleting = all.find(item => item.id === deleteId)
  const reset = () => { setAccount(null); setSubject(''); setNote(''); setAttachments([]); setPending([]); setEditing(undefined); setError(''); setFormKey(key => key + 1) }
  const problemText = (code: string) => ({
    'note-account-unavailable': L('This account is no longer in your directory. Choose another account.', 'لم يعد هذا الحساب في دليلك. اختر حسابًا آخر.'),
    'note-account-required': L('Choose an account from your directory.', 'اختر حسابًا من دليلك.'),
    'note-store-not-authorized': L('Your account access changed. The note was not saved.', 'تغيّر وصولك إلى الحساب. لم تُحفظ الملاحظة.'),
    'note-file-not-authorized': L('Your account access changed. The attachment was not uploaded.', 'تغيّر وصولك إلى الحساب. لم يُرفع المرفق.'),
    'note-file-too-large': L('Choose a non-empty file up to 3 MB.', 'اختر ملفًا غير فارغ بحجم لا يتجاوز ٣ ميغابايت.'),
    'note-file-type': L('Choose an image, PDF, text, CSV, ZIP or Office document.', 'اختر صورة أو ملف PDF أو نص أو CSV أو ZIP أو مستند Office.'),
    'note-file-storage-full': L('Attachment storage is full. Remove the attachment to save your note as text.', 'مساحة المرفقات ممتلئة. احذف المرفق لحفظ ملاحظتك كنص.'),
    'invalid-stored-note': L('Add a subject and note text or an attachment. You can attach up to five files.', 'أضف موضوعًا ونصًا للملاحظة أو مرفقًا. يمكنك إرفاق خمسة ملفات كحد أقصى.'),
  }[code] ?? L('Your changes could not be saved. The draft is still here; please try again.', 'تعذّر حفظ التغييرات. ما زالت المسودة هنا؛ يرجى المحاولة مرة أخرى.'))
  const chooseFiles = (files: File[]) => {
    setError(''); setSaved(false)
    if (attachments.length + pending.length + files.length > NOTE_FILE_COUNT) { setError(problemText('invalid-stored-note')); return }
    for (const file of files) {
      if (!file.size || file.size > NOTE_FILE_LIMIT) { setError(problemText('note-file-too-large')); return }
      if (!noteFileType(file)) { setError(problemText('note-file-type')); return }
    }
    setPending(previous => [...previous, ...files.map(file => ({ key: crypto.randomUUID(), file }))])
  }
  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    if (saving.current || !account) return
    saving.current = true; setBusy(true); setError(''); setSaved(false)
    const owner = state.active!, normalId = state.normalId!, localPending = [...pending]
    try {
      const uploaded = [...attachments]
      for (let index = 0; index < localPending.length; index++) {
        let file = localPending[index].uploaded
        if (!file) {
          controller.current = new AbortController(); const abort = controller.current
          const timer = window.setTimeout(() => abort.abort(), 30000)
          try { file = await uploadNoteFile(localPending[index].file, normalId, owner, localPending[index].key, abort.signal) }
          finally { window.clearTimeout(timer) }
          if (disposed.current) return
          localPending[index] = { ...localPending[index], uploaded: file }; setPending([...localPending])
        }
        uploaded.push(file)
      }
      const latest = useStore.getState()
      if (disposed.current || latest.normalId !== normalId || !latest.active || actorKey(latest.active) !== actorKey(owner)) return
      latest.saveStoredNote({ id: editing, account, subject, note, attachments: uploaded })
      reset(); setSaved(true); setTab('log')
    } catch (cause) { if (!disposed.current) setError(problemText(cause instanceof Error ? cause.message : '')) }
    finally { saving.current = false; if (!disposed.current) setBusy(false) }
  }
  const edit = (item: StoredNote) => { if (saving.current) return; setEditing(item.id); setAccount(item.account); setSubject(item.subject); setNote(item.note); setAttachments(item.attachments); setPending([]); setSaved(false); setError(''); setDisplayId(null); setTab('compose'); setFormKey(key => key + 1) }
  const remove = () => {
    if (!deleting || saving.current) return
    try { state.deleteStoredNote(deleting.id); if (editing === deleting.id) reset(); setDisplayId(null); setDeleteId(null); setError('') }
    catch (cause) { setError(problemText(cause instanceof Error ? cause.message : '')); setDeleteId(null) }
  }
  return <>
    <div className="note-store-tabs" role="tablist" aria-label={L('Note Store views', 'عروض مخزن الملاحظات')}>
      <button type="button" role="tab" disabled={busy} aria-selected={tab === 'compose'} onClick={() => setTab('compose')}><Pencil size={16} />{editing ? L('Edit note', 'تعديل الملاحظة') : L('New note', 'ملاحظة جديدة')}</button>
      <button type="button" role="tab" disabled={busy} aria-selected={tab === 'log'} onClick={() => setTab('log')}><BookOpenText size={16} />{L('Log', 'السجل')}<span>{all.length}</span></button>
    </div>
    {saved && <p className="note-store-success" role="status"><Check size={17} />{L('Note saved.', 'تم حفظ الملاحظة.')}</p>}
    {error && <p className="text-sm text-red-600 dark:text-red-400" role="alert">{error}</p>}
    {tab === 'compose' ? <form onSubmit={save} className="note-store-editor space-y-4" aria-label={L('Save a note', 'حفظ ملاحظة')}>
      <fieldset disabled={busy} className="min-w-0 space-y-4">
        <RecipientPicker key={formKey} label={L('Account', 'الحساب')} required options={directory.people} groups={[]} refs={account ? [account] : []} groupIds={[]} onChangeRefs={refs => { setAccount(refs.at(-1) ?? null); setSaved(false) }} onChangeGroupIds={() => {}} resolveName={ref => resolve(ref).displayName} resolveLabel={ref => { const who = resolve(ref); return [who.displayName, who.searchName, who.address].filter(Boolean).join(' · ') }} placeholder={L('Search your directory…', 'ابحث في دليلك…')} isRtl={isRtl} suggestionsInline />
        <Field label={L('Subject', 'الموضوع')} required><Input required maxLength={240} value={subject} onChange={event => setSubject(event.target.value)} placeholder={L('Give this note a title', 'أضف عنوانًا للملاحظة')} /></Field>
        <Field label={L('Note', 'الملاحظة')} hint={L('Text and numbers', 'نص وأرقام')}><Textarea rows={7} maxLength={NOTE_TEXT_LIMIT} value={note} onChange={event => setNote(event.target.value)} placeholder={L('Write the details you want to keep…', 'اكتب التفاصيل التي تريد الاحتفاظ بها…')} /></Field>
        <div className="note-store-attachments space-y-2">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2"><strong className="text-sm">{L('Files', 'الملفات')}</strong><Button type="button" size="sm" variant="secondary" disabled={attachments.length + pending.length >= NOTE_FILE_COUNT} onClick={() => fileInput.current?.click()}><ImagePlus size={16} />{L('Add files', 'إضافة ملفات')}</Button></div>
          <p className="text-xs text-slate-500">{L('Images, PDF, text or documents. Up to five files, 3 MB each.', 'صور أو ملفات PDF أو نصوص أو مستندات. حتى خمسة ملفات بحجم ٣ ميغابايت لكل ملف.')}</p>
          <input ref={fileInput} type="file" multiple accept={NOTE_FILE_ACCEPT} className="sr-only" aria-label={L('Upload note files', 'رفع ملفات الملاحظة')} onChange={event => { chooseFiles(Array.from(event.target.files ?? [])); event.target.value = '' }} />
          {[...attachments.map(file => ({ key: file.id, name: file.name, size: file.size, remove: () => setAttachments(current => current.filter(item => item.id !== file.id)) })), ...pending.map(item => ({ key: item.key, name: item.file.name, size: item.file.size, remove: () => setPending(current => current.filter(file => file.key !== item.key)) }))].map(file => <div key={file.key} className="note-store-file"><FileText size={17} /><span><strong>{file.name}</strong><small>{Math.ceil(file.size / 1024)} KB</small></span><button type="button" aria-label={L('Remove ', 'إزالة ') + file.name} onClick={file.remove}><X size={16} /></button></div>)}
        </div>
        <div className="flex flex-wrap gap-2"><Button type="submit" disabled={!account || !subject.trim() || (!note.trim() && !attachments.length && !pending.length) || busy}>{busy ? L('Saving…', 'جارٍ الحفظ…') : L('Save', 'حفظ')}</Button>{editing && <Button type="button" variant="secondary" onClick={() => { reset(); setTab('log') }}>{L('Cancel edit', 'إلغاء التعديل')}</Button>}</div>
      </fieldset>
    </form> : <section className="space-y-4" aria-label={L('Saved notes', 'الملاحظات المحفوظة')}>
      <div className="flex min-w-0 flex-wrap items-center gap-3"><div className="relative min-w-0 flex-1"><Search size={16} className="pointer-events-none absolute start-3 top-3 text-slate-400" /><Input className="ps-9" aria-label={L('Search notes by account name', 'بحث الملاحظات باسم الحساب')} placeholder={L('Search by account name or subject…', 'ابحث باسم الحساب أو الموضوع…')} value={query} onChange={event => setQuery(event.target.value)} /></div><Button size="sm" variant="secondary" onClick={() => { reset(); setSaved(false); setTab('compose') }}><Plus size={16} />{L('New note', 'ملاحظة جديدة')}</Button></div>
      {!visible.length ? <EmptyState icon={<BookOpenText size={26} />} title={needle ? L('No matching notes', 'لا توجد ملاحظات مطابقة') : L('Your notebook starts here', 'ابدأ مخزن ملاحظاتك هنا')} subtitle={needle ? L('Try another account name or subject.', 'جرّب اسم حساب أو موضوع آخر.') : L('Save your first note about someone in your directory.', 'احفظ أول ملاحظة حول أحد الحسابات في دليلك.')} /> : <div className="note-store-log">{visible.map(item => <article key={item.id} className="note-store-card" data-testid="stored-note" onDoubleClick={() => setDisplayId(item.id)}>
        <button type="button" className="note-store-open" onClick={() => setDisplayId(item.id)}><span>{resolve(item.account).displayName === '—' ? item.accountName : resolve(item.account).displayName}</span><h2>{item.subject}</h2><p>{item.note || L('Attached files', 'ملفات مرفقة')}</p></button>
        <div className="note-store-card-meta"><time>{formatDate(item.updatedAt, lang)}</time>{item.attachments.length > 0 && <span><FileText size={12} />{item.attachments.length}</span>}</div>
        <div className="note-store-actions"><Button size="sm" variant="ghost" onClick={() => setDisplayId(item.id)}><Eye size={14} />{L('Display', 'عرض')}</Button><Button size="sm" variant="ghost" onClick={() => edit(item)}><Pencil size={14} />{L('Edit', 'تعديل')}</Button><Button size="sm" variant="ghost" onClick={() => setDeleteId(item.id)}><Trash2 size={14} />{L('Delete', 'حذف')}</Button></div>
      </article>)}</div>}
    </section>}
    {display && <Sheet open onClose={() => setDisplayId(null)} title={display.subject} footer={<div className="flex gap-2"><Button size="sm" variant="secondary" onClick={() => edit(display)}><Pencil size={14} />{L('Edit', 'تعديل')}</Button><Button size="sm" variant="danger" onClick={() => setDeleteId(display.id)}><Trash2 size={14} />{L('Delete', 'حذف')}</Button></div>}><div className="space-y-4 min-w-0"><div className="note-store-related"><strong>{display.accountName}</strong><span dir="ltr">{display.accountAddress}</span></div><p className="whitespace-pre-wrap break-words text-sm [overflow-wrap:anywhere]">{display.note}</p>{display.attachments.map(file => <SavedFile key={file.id} file={file} normalId={state.normalId!} owner={state.active!} />)}</div></Sheet>}
    {deleting && <Sheet open onClose={() => setDeleteId(null)} title={L('Delete note', 'حذف الملاحظة')} footer={<div className="flex gap-2"><Button variant="danger" onClick={remove}>{L('Delete note', 'حذف الملاحظة')}</Button><Button variant="secondary" onClick={() => setDeleteId(null)}>{L('Cancel', 'إلغاء')}</Button></div>}><p className="break-words text-sm">{L('Delete this saved note?', 'هل تريد حذف هذه الملاحظة المحفوظة؟')} <strong>{deleting.subject}</strong></p></Sheet>}
  </>
}

function SavedFile({ file, normalId, owner }: { file: StoredNoteAttachment; normalId: string; owner: ActorRef }) {
  const { isRtl } = useLang(), L = (en: string, ar: string) => isRtl ? ar : en
  const [url, setUrl] = useState(''), [error, setError] = useState(false), [busy, setBusy] = useState(false)
  const objectUrl = useRef(''), controller = useRef<AbortController>(), disposed = useRef(false), inflight = useRef<Promise<string>>()
  const load = (): Promise<string> => {
    if (objectUrl.current) return Promise.resolve(objectUrl.current)
    if (inflight.current) return inflight.current
    const abort = new AbortController(); controller.current = abort
    const request = readNoteFile(file, normalId, owner, abort.signal).then(response => {
      if (disposed.current || abort.signal.aborted) return ''
      const next = URL.createObjectURL(response); objectUrl.current = next; setUrl(next); setError(false); return next
    }).finally(() => { if (inflight.current === request) inflight.current = undefined })
    inflight.current = request
    return request
  }
  useEffect(() => {
    disposed.current = false
    if (file.kind === 'image') void load().catch(cause => { if (!disposed.current && !(cause instanceof DOMException && cause.name === 'AbortError')) setError(true) })
    return () => { disposed.current = true; controller.current?.abort(); inflight.current = undefined; if (objectUrl.current) URL.revokeObjectURL(objectUrl.current); objectUrl.current = '' }
  }, [])
  const download = async () => {
    setBusy(true); setError(false)
    try { const href = await load(); if (!href || disposed.current) return; const a = document.createElement('a'); a.href = href; a.download = file.name; a.click() }
    catch { if (!disposed.current) setError(true) }
    finally { if (!disposed.current) setBusy(false) }
  }
  return <div className="note-store-saved-file space-y-2">{file.kind === 'image' && url && <img src={url} alt={file.name} className="max-h-64 w-full rounded-xl object-contain" />}<div className="note-store-file"><FileText size={18} /><span><strong>{file.name}</strong><small>{Math.ceil(file.size / 1024)} KB</small></span><Button variant="secondary" size="sm" onClick={() => void download()} disabled={busy} aria-label={L('Download ', 'تنزيل ') + file.name}><Download size={15} />{L('Download', 'تنزيل')}</Button></div>{error && <p role="alert" className="text-xs text-red-600 dark:text-red-400">{L('The file could not be loaded. Use Download to retry.', 'تعذّر تحميل الملف. استخدم تنزيل للمحاولة مرة أخرى.')}</p>}</div>
}
