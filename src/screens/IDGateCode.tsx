import { useShallow } from 'zustand/react/shallow'
import { activeAuthorizedRole } from '@/lib/roleAccess'
import { useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { ArrowLeft, ArrowLeftRight, ScanLine, Wallet } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '@/store'
import { useLang } from '@/i18n'
import { personalAddress, virtualAddress } from '@/lib/identity'
import { addToWallet, walletEnabled } from '@/lib/wallet'
import { Button, Card } from '@/ui/primitives'
import { AccountSwitcher } from '@/components/AccountSwitcher'
import { hostFor } from '@/components/identity'
import './classic-workspace.css'

/**
 * The IDGate Code content as a standalone card — the QR badge for an active
 * virtual (position) identity that is LINKED (status 'active') to a personal
 * account. For a personal account, or an unlinked/blocked virtual, it renders
 * nothing. Reused by the dedicated identity page and Settings → Identity & access.
 */
export function IDGateCodeCard() {
  const { t, isRtl } = useLang()
  const L = (en: string, ar: string) => (isRtl ? ar : en)

  const active = useStore((s) => s.active)
  const can = useStore((s) => s.can)
  const virtual = useStore((s) => s.virtual)
  const entity = useStore((s) => s.entity)
  const normals = useStore((s) => s.normals)
  const [adding, setAdding] = useState(false)
  const [walletErr, setWalletErr] = useState<string | null>(null)

  const vc = active?.kind === 'virtual' ? virtual(active.virtualId) : undefined
  const ent = vc ? entity(vc.entityId) : undefined
  const viewer = useStore((s) => s.normalId)
  // A shared virtual entity shows the SIGNED-IN holder's address, not the first linked person's.
  const hostId = vc ? hostFor(vc, {}, viewer) : null
  const host = hostId ? normals.find((n) => n.id === hostId) : undefined
  const context = useStore(useShallow(s => ({ normalId: s.normalId, active: s.active, virtual: s.virtual, entity: s.entity, can: s.can, virtuals: s.virtuals, entities: s.entities, profiles: s.profiles })))
  const eligible = !!activeAuthorizedRole(context, 'tool.idgateCode') && !!host && host.id === viewer

  // Personal accounts, and unlinked/blocked virtuals, show nothing here.
  if (!eligible) return null

  const address = virtualAddress({ ...vc!, linkedNormalId: host?.id ?? null }, ent!, host)
  const accent = ent!.logoColor

  const showWallet = walletEnabled && can('tool.idgatePass')

  const onAddToWallet = async () => {
    setWalletErr(null)
    setAdding(true)
    try {
      await addToWallet({
        address,
        name: host?.fullName ?? ent!.commercialName,
        position: vc!.positionName,
        org: ent!.commercialName,
        color: accent,
        code: vc!.positionCode,
        serial: `idgate-${vc!.id}`,
      })
    } catch (e) {
      setWalletErr((e as Error).message)
    } finally {
      setAdding(false)
    }
  }

  return (
    <Card className="overflow-hidden">
      <div className="px-5 py-4 text-light" style={{ backgroundColor: accent }}>
        <div className="text-xs uppercase tracking-wide opacity-80">{t('idgateCode')}</div>
        <div className="text-lg font-bold">{ent!.commercialName}</div>
        <div className="text-sm opacity-90">{vc!.positionName}</div>
      </div>

      <div className="flex flex-col items-center gap-3 px-5 py-6">
        <div className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-100">
          <QRCodeSVG value={address} size={180} level="M" />
        </div>
        <div dir="ltr" className="text-center font-address text-xs text-slate-700 break-all">
          {address}
        </div>
        <div className="text-xs text-slate-400">{t('scanToVerify')}</div>

        {showWallet && (
          <div className="flex flex-col items-center gap-1.5 pt-1">
            <button
              type="button"
              onClick={onAddToWallet}
              disabled={adding}
              className="inline-flex items-center gap-2 rounded-xl bg-black px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition active:scale-[0.97] disabled:opacity-50"
            >
              <Wallet size={18} />
              {adding
                ? L('Preparing…', 'جارٍ التحضير…')
                : L('Add to Apple Wallet', 'أضف إلى Apple Wallet')}
            </button>
            {walletErr && (
              <p className="max-w-[16rem] text-center text-xs text-rose-500">{walletErr}</p>
            )}
          </div>
        )}
      </div>

      <div className="divide-y divide-slate-100 border-t border-slate-100 text-sm">
        {host && (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-2.5">
            <span className="text-slate-500">{t('linkedTo')}</span>
            <span className="min-w-0 break-words font-semibold text-slate-800">{host.fullName}</span>
          </div>
        )}
        {host && (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-2.5">
            <span className="text-slate-500">{L('Personal account code', 'كود الحساب الشخصي')}</span>
            <span dir="ltr" className="min-w-0 break-all font-address text-slate-800">{personalAddress(host)}</span>
          </div>
        )}
        {vc!.positionCode && (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-2.5">
            <span className="text-slate-500">{L('Position code', 'كود المنصب')}</span>
            <span dir="ltr" className="min-w-0 break-all font-mono text-slate-800">{vc!.positionCode}</span>
          </div>
        )}
        {vc!.additionalCodes && vc!.additionalCodes.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-2.5">
            <span className="text-slate-500">{L('Additional codes', 'أكواد إضافية')}</span>
            <span dir="ltr" className="min-w-0 break-all font-mono text-slate-800">{vc!.additionalCodes.join(', ')}</span>
          </div>
        )}
      </div>
    </Card>
  )
}

export function IDGateCode() {
  const navigate = useNavigate()
  const { t, isRtl } = useLang()
  const L = (en: string, ar: string) => (isRtl ? ar : en)
  const active = useStore((s) => s.active)
  const vc = useStore((s) => active?.kind === 'virtual' ? s.virtual(active.virtualId) : undefined)
  const ent = useStore((s) => vc ? s.entity(vc.entityId) : undefined)
  const context = useStore(useShallow(s => ({ normalId: s.normalId, active: s.active, virtual: s.virtual, entity: s.entity, can: s.can, virtuals: s.virtuals, entities: s.entities, profiles: s.profiles })))
  const eligible = !!activeAuthorizedRole(context, 'tool.idgateCode')
  const [switcherOpen, setSwitcherOpen] = useState(false)

  const unavailableReason = active?.kind !== 'virtual'
    ? L(
        'IDGate codes identify your organization roles. Switch from your personal account to an active, linked role to view its code.',
        'تُعرّف أكواد IDGate أدوارك في المؤسسات. انتقل من حسابك الشخصي إلى دور نشط ومرتبط لعرض الكود الخاص به.',
      )
    : vc?.status !== 'active'
      ? L(
          'This organization role is not active or linked. Choose an active, linked role to display its IDGate code.',
          'هذا الدور المؤسسي غير نشط أو غير مرتبط. اختر دورًا نشطًا ومرتبطًا لعرض كود IDGate الخاص به.',
        )
      : L(
          'An IDGate code is not available for this role. Switch to an organization identity with permission to display its code.',
          'كود IDGate غير متاح لهذا الدور. انتقل إلى هوية مؤسسية لديها صلاحية عرض الكود الخاص بها.',
        )

  return (
    <div className="cw-page cw-idgate">
      <Button variant="ghost" size="sm" className="mb-4" onClick={() => navigate(-1)}>
        <ArrowLeft size={16} className={isRtl ? 'rotate-180 me-1.5' : 'me-1.5'} />
        {t('back')}
      </Button>
      <header className="cw-page-heading">
        <div>
          <p className="cw-eyebrow">{L('IDENTITY & ACCESS', 'الهوية والوصول')}</p>
          <h1>{t('idgateCode')}</h1>
          <p>{L('Your organization identity, ready to scan.', 'هويتك المؤسسية، جاهزة للمسح.')}</p>
        </div>
        {eligible && <Button variant="secondary" onClick={() => setSwitcherOpen(true)}><ArrowLeftRight size={16} />{L('Switch identity', 'تبديل الهوية')}</Button>}
      </header>
      <div className="mx-auto w-full max-w-xl">
        {eligible ? <IDGateCodeCard /> : (
          <Card className="cw-idgate-empty flex flex-col items-center px-5 py-9 text-center sm:px-8 sm:py-12">
            <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-gate-50 text-gate-700"><ScanLine size={28} aria-hidden /></div>
            <h2 className="text-lg font-semibold text-slate-800">{L('Choose an organization identity', 'اختر هوية مؤسسية')}</h2>
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-500">{unavailableReason}</p>
            <Button className="mt-6" onClick={() => setSwitcherOpen(true)}><ArrowLeftRight size={16} />{L('Switch identity', 'تبديل الهوية')}</Button>
          </Card>
        )}
      </div>
      <AccountSwitcher open={switcherOpen} onClose={() => setSwitcherOpen(false)} />
    </div>
  )
}
