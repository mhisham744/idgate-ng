import { useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { CalendarDays, TicketCheck } from 'lucide-react'
import { useStore } from '@/store'
import { useLang } from '@/i18n'
import { CONCEPT_16_ENABLED } from '@/lib/concept16'
import { canViewIdGatePass, idGatePassStatus, idGatePassStatusLabel, idGatePassTypeLabel } from '@/lib/idgatePass'
import './idgate-pass.css'

export function usePassNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const update = () => setNow(new Date())
    const timer = window.setInterval(update, 30_000)
    window.addEventListener('focus', update)
    document.addEventListener('visibilitychange', update)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', update); document.removeEventListener('visibilitychange', update) }
  }, [])
  return now
}

/** Inline received message card; QR survives reload because its text is persisted. */
export function IDGatePassCard({ passId }: { passId: string }) {
  const { isRtl } = useLang()
  const L = (en: string, ar: string) => isRtl ? ar : en
  const pass = useStore(state => state.idgatePasses.find(item => item.id === passId))
  const mayView = useStore(state => !!pass && canViewIdGatePass(pass, state))
  const now = usePassNow()
  if (!CONCEPT_16_ENABLED) return null
  if (!pass || !mayView) return <p className="idp-unavailable">{L('This pass is unavailable for the signed-in account.', 'هذا التصريح غير متاح للحساب المسجل دخوله.')}</p>
  const status = idGatePassStatus(pass, now)
  return <section className="idp-card" aria-label={L('IDGate Pass details', 'تفاصيل تصريح IDGate')}>
    <header className="idp-card-header"><div><TicketCheck size={19} /><span>{L('IDGate Pass', 'تصريح IDGate')}</span></div><span className={`idp-status idp-status-${status}`}>{idGatePassStatusLabel(status, isRtl)}</span></header>
    <div className="idp-card-content">
      <div className="idp-qr"><QRCodeSVG value={pass.qrPayload} size={196} level="M" marginSize={2} role="img" aria-label={L('Entry pass QR code', 'رمز QR لتصريح الدخول')} /></div>
      <div className="idp-card-info"><span className="idp-entry-label">{idGatePassTypeLabel(pass.entryType, isRtl)}</span><h3>{pass.recipientName}</h3><p dir="ltr" className="idp-address">{pass.recipientAddress}</p>
        <div className="idp-date-range"><CalendarDays size={16} /><time dateTime={pass.dateFrom}>{pass.dateFrom}</time><span aria-label={L('through', 'حتى')}>—</span><time dateTime={pass.dateTo}>{pass.dateTo}</time></div>
        <p className="idp-caption">{L('Both dates included', 'يشمل تاريخي البداية والنهاية')} · {pass.timeZone}</p>
      </div>
    </div>
    <dl className="idp-card-meta"><div><dt>{L('Organization', 'المؤسسة')}</dt><dd>{pass.organizationName}</dd></div><div><dt>{L('Issued by', 'جهة الإصدار')}</dt><dd dir="ltr">{pass.issuerAddress}</dd></div><div><dt>{L('Pass ID', 'رقم التصريح')}</dt><dd dir="ltr">{pass.id}</dd></div></dl>
  </section>
}
