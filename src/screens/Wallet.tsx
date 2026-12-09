import { useState } from 'react'
import { ArrowLeft, Plus, WalletCards } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { ActorRef } from '@/types'
import { useStore } from '@/store'
import { useLang } from '@/i18n'
import { CredentialCard } from '@/components/CredentialCard'
import { IssueCredentialSheet } from '@/components/IssueCredentialSheet'
import { Button, Chip, EmptyState } from '@/ui/primitives'
import './classic-resources.css'

export function Wallet() {
  const navigate = useNavigate()
  const { t, isRtl } = useLang()
  const L = (en: string, ar: string) => (isRtl ? ar : en)
  const active = useStore((s) => s.active)
  const canIssue = useStore((s) => !!s.active && s.can('tool.issueCredential') && s.isVerifiedIssuer(s.active))
  const myCredentials = useStore((s) => s.myCredentials)
  const credentialsIssuedBy = useStore((s) => s.credentialsIssuedBy)
  const revokeCredential = useStore((s) => s.revokeCredential)
  // The selector functions read live state. Subscribe to the records and identity
  // membership they use, then derive the lists on each render.
  useStore((s) => s.credentials)
  useStore((s) => s.normalId)
  useStore((s) => s.virtuals)

  const [tab, setTab] = useState<'held' | 'issued'>('held')
  const [issueOpen, setIssueOpen] = useState(false)

  const held = myCredentials()
  const issued = active ? credentialsIssuedBy(active as ActorRef) : []

  const list = tab === 'held' ? held : issued

  return (
    <div className="resource-page resource-wallet">
      <Button variant="ghost" size="sm" className="resource-back" onClick={() => navigate(-1)}>
        <ArrowLeft size={16} className={isRtl ? 'rotate-180 me-1.5' : 'me-1.5'} />
        {t('back')}
      </Button>

      <header className="resource-heading">
        <div>
          <h1>{t('wallet')}</h1>
          <p>{t('walletDesc')}</p>
        </div>

        {tab === 'issued' && canIssue && (
          <Button onClick={() => setIssueOpen(true)}>
            <Plus size={16} /> {t('issueCredential')}
          </Button>
        )}
      </header>

      <div className="resource-wallet-toolbar">
        <div className="resource-tabs resource-tabs-two" role="group" aria-label={t('wallet')}>
          <Chip active={tab === 'held'} onClick={() => setTab('held')}>
            <span>{t('heldByMe')}</span><span className="resource-tab-count">{held.length}</span>
          </Chip>
          <Chip active={tab === 'issued'} onClick={() => setTab('issued')}>
            <span>{t('issuedByMe')}</span><span className="resource-tab-count">{issued.length}</span>
          </Chip>
        </div>
        <span className="resource-wallet-scope">
          <WalletCards size={16} aria-hidden />
          {tab === 'held' ? L('Across your identities', 'عبر هوياتك') : L('From your active identity', 'من هويتك الحالية')}
        </span>
      </div>

      {list.length === 0 ? (
        <div className="resource-empty">
          <EmptyState icon={<WalletCards size={24} />} title={t('noCredentials')} subtitle={tab === 'issued' && !canIssue ? t('issuerNotVerified') : undefined} />
        </div>
      ) : (
        <div className="resource-grid resource-wallet-grid">
          {list.map((c) => (
            <div key={c.id} className="resource-wallet-item">
              <CredentialCard
                cred={c}
                onRevoke={tab === 'issued' ? () => revokeCredential(c.id) : undefined}
              />
            </div>
          ))}
        </div>
      )}

      <IssueCredentialSheet open={issueOpen} onClose={() => setIssueOpen(false)} />
    </div>
  )
}
