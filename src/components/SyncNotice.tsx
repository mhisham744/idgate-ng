import { useRef, useState } from 'react'
import { CloudOff, Download, RefreshCw, Upload } from 'lucide-react'
import { useLang } from '@/i18n'
import { Button, Sheet } from '@/ui/primitives'
import { downloadSyncBackup, loadSharedData, readBackup, restoreSharedData, retrySync, sharedSnapshot, useSyncStatus } from '@/lib/sync'
import type { SharedWorld } from '@/lib/syncMerge'

/** Outages and recovery must be visible; the saved local workspace stays intact. */
export function SyncNotice() {
  const { isRtl } = useLang()
  const L = (en: string, ar: string) => isRtl ? ar : en
  const { phase, canRestore } = useSyncStatus()
  const fileInput = useRef<HTMLInputElement>(null)
  const [review, setReview] = useState<{ data: SharedWorld; source: string } | null>(null)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  if (['local', 'synced', 'pending', 'connecting'].includes(phase)) return null
  const recovery = phase === 'needs-recovery'
  const reviewLocal = phase === 'review-local'
  const storageError = phase === 'storage-error'
  const title = recovery ? L('Restore the shared workspace', 'استعادة مساحة العمل المشتركة') : phase === 'conflict' ? L('Changes need review', 'تغييرات تحتاج إلى مراجعة') : phase === 'update-required' ? L('Refresh to reconnect', 'حدّث الصفحة لإعادة الاتصال') : L('Shared updates are unavailable', 'التحديثات المشتركة غير متاحة')
  const description = recovery ? L('The shared database is empty. Restore a saved copy from the device with your latest test data. Nothing is replaced automatically.', 'قاعدة البيانات المشتركة فارغة. استعد نسخة محفوظة من الجهاز الذي يحتوي على أحدث بياناتك. لن يتم استبدال شيء تلقائيًا.') : phase === 'conflict' ? L('This device and another device changed the same record. Your local changes are preserved. Download them before loading the shared version.', 'عدّل هذا الجهاز وجهاز آخر السجل نفسه. تغييراتك المحلية محفوظة. نزّلها قبل تحميل النسخة المشتركة.') : L('Your work is saved on this device. Shared updates will retry when the connection is available.', 'عملك محفوظ على هذا الجهاز. ستتم إعادة محاولة التحديثات المشتركة عند توفر الاتصال.')
  return <section role="status" className="mb-4 min-w-0 rounded-xl border border-amber-300 bg-amber-50 p-4 text-slate-800" aria-label={L('Shared workspace status', 'حالة مساحة العمل المشتركة')}>
    <div className="flex items-start gap-3"><CloudOff size={20} className="mt-0.5 shrink-0" /><div className="min-w-0"><h2 className="text-sm font-semibold">{storageError ? L('Device storage needs attention', 'تخزين الجهاز يحتاج إلى مراجعة') : reviewLocal ? L('Review your saved workspace', 'راجع مساحة عملك المحفوظة') : title}</h2><p className="mt-1 text-xs leading-relaxed">{storageError ? L('This browser could not save the latest workspace. Shared updates are paused. Download a backup now before closing or refreshing this tab, then free device space and retry.', 'تعذّر حفظ أحدث مساحة عمل في هذا المتصفح. تم إيقاف التحديثات المشتركة مؤقتًا. نزّل نسخة احتياطية الآن قبل إغلاق الصفحة أو تحديثها، ثم وفر مساحة على الجهاز وحاول مجددًا.') : reviewLocal ? L('This device’s saved copy needs review before shared updates can resume. Download your local backup before loading the shared version.', 'تحتاج النسخة المحفوظة على هذا الجهاز إلى مراجعة قبل استئناف التحديثات المشتركة. نزّل نسختك المحلية قبل تحميل النسخة المشتركة.') : description}</p></div></div>
    <div className="mt-3 flex flex-wrap gap-2">
      <Button size="sm" variant="secondary" onClick={downloadSyncBackup}><Download size={14} />{L('Download local backup', 'تنزيل النسخة المحلية')}</Button>
      {recovery && canRestore && <Button size="sm" onClick={() => { setError(''); setReview({ data: sharedSnapshot(), source: L('This device', 'هذا الجهاز') }) }}>{L('Restore from this device', 'الاستعادة من هذا الجهاز')}</Button>}
      {recovery && <Button size="sm" variant="secondary" onClick={() => fileInput.current?.click()}><Upload size={14} />{L('Import backup', 'استيراد نسخة')}</Button>}
      {phase === 'conflict' || reviewLocal ? <Button size="sm" variant="secondary" disabled={working} onClick={async () => { setWorking(true); const ok = await loadSharedData(); if (!ok) setError(L('Could not load the shared copy. Please try again.', 'تعذر تحميل النسخة المشتركة. حاول مجددًا.')); setWorking(false) }}>{L('Download local copy & load shared', 'تنزيل النسخة المحلية وتحميل المشتركة')}</Button> : <Button size="sm" variant="ghost" onClick={phase === 'update-required' ? () => location.reload() : retrySync}><RefreshCw size={14} />{phase === 'update-required' ? L('Refresh', 'تحديث') : L('Retry', 'إعادة المحاولة')}</Button>}
    </div>
    <input type="file" ref={fileInput} accept="application/json,.json" className="hidden" aria-label={L('Select workspace backup', 'اختر نسخة مساحة العمل')} onChange={async event => {
      const file = event.target.files?.[0]; event.target.value = ''; if (!file) return
      try { if (file.size > 4_000_000) throw new Error('large'); setReview({ data: readBackup(JSON.parse(await file.text())), source: file.name }); setError('') }
      catch { setError(L('Choose a valid IDGate JSON backup smaller than 4 MB.', 'اختر نسخة IDGate صالحة بصيغة JSON أصغر من ٤ ميغابايت.')) }
    }} />
    {error && <p role="alert" className="mt-2 text-xs text-rose-700">{error}</p>}
    <Sheet open={!!review} onClose={() => { if (!working) setReview(null) }} title={L('Review workspace recovery', 'مراجعة استعادة مساحة العمل')}>
      {review && <div className="space-y-4 text-sm">
        <p className="break-words [overflow-wrap:anywhere]">{review.source}</p>
        <p>{L('This copy will become the shared workspace for every tester. Check these counts and confirm this is the latest copy.', 'ستصبح هذه النسخة مساحة العمل المشتركة لكل المختبرين. راجع الأعداد وتأكد أنها أحدث نسخة.')}</p>
        <dl className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4">
          {[[L('People', 'الأشخاص'), 'normals'], [L('Organizations', 'المؤسسات'), 'entities'], [L('Messages', 'الرسائل'), 'messages'], [L('Statements', 'الإفادات'), 'notifications'], [L('Vacancies', 'الوظائف'), 'vacancies'], [L('Delegation shares', 'مشاركات التفويض'), 'delegationShares']].map(([label, key]) => <div key={key}><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-1 font-semibold">{review.data[key]?.length ?? 0}</dd></div>)}
        </dl>
        <Button full disabled={working} onClick={async () => { setWorking(true); const ok = await restoreSharedData(review.data); setWorking(false); if (ok) setReview(null); else { setError(L('Recovery did not finish. Your local copy is safe; retry after checking the shared connection.', 'لم تكتمل الاستعادة. نسختك المحلية آمنة؛ حاول بعد التحقق من الاتصال.')); setReview(null) } }}>{working ? L('Restoring…', 'جارٍ الاستعادة…') : L('Restore this copy for everyone', 'استعادة هذه النسخة للجميع')}</Button>
      </div>}
    </Sheet>
  </section>
}
