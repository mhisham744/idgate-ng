import { Building2, ChevronRight, Layers, Plus, Users, Briefcase } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useStore } from '@/store'
import { useLang, bl } from '@/i18n'
import { ORG_TYPE_LABELS, LEGAL_TYPE_LABELS } from '@/data/reference'
import { Avatar, Badge, Button, EmptyState, Modal } from '@/ui/primitives'
import { useState } from 'react'
import { EntityVerificationBadge } from '@/components/VerificationBadge'
import type { LegalEntity } from '@/types'
import './classic-resources.css'

export function MyEntities() {
  const navigate = useNavigate()
  const { t, lang, isRtl } = useLang()
  const L = (en: string, ar: string) => (isRtl ? ar : en)

  const normalId = useStore((s) => s.normalId)
  const active = useStore((s) => s.active)
  const entities = useStore((s) => s.entities)
  const positions = useStore((s) => s.positions)
  const virtuals = useStore((s) => s.virtuals)
  const structures = useStore((s) => s.structures)
  const discardDraftEntity = useStore((s) => s.discardDraftEntity)
  const [discardId, setDiscardId] = useState<string | null>(null)

  const mine = entities.filter(
    (e) => e.adminNormalId === normalId || e.managingDirectorNormalId === normalId,
  )

  // A draft the signed-in person started in the wizard but never activated has no
  // Administrator account yet, so its management page is unreachable — resume the
  // wizard instead (Settings › Organizations › Continue setup).
  const resumable = (e: LegalEntity) =>
    e.status === 'draft' &&
    e.adminNormalId === normalId &&
    // Only an ACTIVE, linked Administrator account makes the management page reachable.
    !virtuals.some((v) => v.entityId === e.id && v.positionName === 'Administrator' && v.status === 'active' && !!v.linkedNormalId)

  const statusOf = (e: LegalEntity): { text: string; tone: 'green' | 'amber' | 'red' } => {
    if (e.status === 'active') return { text: t('entityStatusActive'), tone: 'green' }
    if (e.status === 'pending') return { text: t('entityStatusPending'), tone: 'amber' }
    if (e.status === 'rejected') return { text: L('Rejected', 'مرفوض'), tone: 'red' }
    return { text: t('entityStatusDraft'), tone: 'amber' }
  }

  return (
    <div className="resource-page resource-organizations">
      <header className="resource-heading">
        <div>
          <h1>{t('myEntities')}</h1>
          <p>{L('Manage the organizations you administer or lead.', 'إدارة المؤسسات التي تتولى إدارتها أو قيادتها.')}</p>
        </div>
        {active?.kind === 'normal' && (
          <Button onClick={() => navigate('/settings/entities/new')}>
            <Plus size={16} /> {t('registerEntity')}
          </Button>
        )}
      </header>

      {mine.length === 0 ? (
        <div className="resource-empty">
          <EmptyState
            icon={<Building2 size={40} />}
            title={L('No organizations yet', 'لا توجد مؤسسات بعد')}
            subtitle={L(
              'Register a company, ministry, university or club to issue virtual identities.',
              'سجّل شركة أو وزارة أو جامعة أو نادٍ لإصدار هويات افتراضية.',
            )}
          />
        </div>
      ) : (
        <div className="resource-grid resource-organization-grid">
          {mine.map((e) => {
            const st = statusOf(e)
            const posCount = positions.filter((p) => p.entityId === e.id).length
            const virCount = virtuals.filter((v) => v.entityId === e.id).length
            const strCount = structures.filter((n) => n.entityId === e.id).length
            return (
              <Link key={e.id} to={resumable(e) ? '/settings/entities/new?draft=' + e.id : '/settings/entity/' + e.id} className="glass-card resource-entity-card">
                <div className="resource-entity-heading">
                  <Avatar name={e.commercialName} color={e.logoColor} size={44} square icon={<Building2 size={20} />} />
                  <div className="min-w-0 flex-1">
                    <h2 className="resource-item-title">{e.commercialName}</h2>
                    <div className="resource-item-detail">{e.formalName}</div>
                  </div>
                </div>

                <div className="resource-tags">
                  <Badge tone={st.tone}>{st.text}</Badge>
                  <EntityVerificationBadge entity={e} />
                  <Badge tone="gate">{bl(ORG_TYPE_LABELS[e.orgType], lang)}</Badge>
                  <Badge tone="slate">{bl(LEGAL_TYPE_LABELS[e.legalEntityType], lang)}</Badge>
                </div>

                <div className="resource-address resource-entity-address" dir="ltr">
                  {e.domain}.{e.orgType}.{e.legalEntityType}
                </div>

                <dl className="resource-entity-stats">
                  <div>
                    <dt><Briefcase size={14} aria-hidden /> {t('positions')}</dt>
                    <dd>{posCount}</dd>
                  </div>
                  <div>
                    <dt><Users size={14} aria-hidden /> {t('virtualAccountsMd')}</dt>
                    <dd>{virCount}</dd>
                  </div>
                  <div>
                    <dt><Layers size={14} aria-hidden /> {L('Structure nodes', 'عناصر الهيكل')}</dt>
                    <dd>{strCount}</dd>
                  </div>
                </dl>
                <div className="resource-entity-footer">
                  <span>{resumable(e) ? L('Continue setup', 'متابعة الإعداد') : L('Manage organization', 'إدارة المؤسسة')}</span>
                  {resumable(e) && (
                    <button
                      type="button"
                      className="ms-auto me-2 rounded-lg px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50"
                      onClick={(ev) => {
                        ev.preventDefault()
                        ev.stopPropagation()
                        setDiscardId(e.id)
                      }}
                    >
                      {L('Discard draft', 'تجاهل المسودة')}
                    </button>
                  )}
                  <ChevronRight size={16} className="rtl:rotate-180" aria-hidden />
                </div>
              </Link>
            )
          })}
        </div>
      )}
      <Modal open={!!discardId} onClose={() => setDiscardId(null)}>
        <div className="space-y-4">
          <div className="text-base font-semibold text-slate-800">{L('Discard this draft organization?', 'تجاهل مسودة المؤسسة هذه؟')}</div>
          <p className="text-sm text-slate-500">{L('Its structures, profiles, positions and virtual entities are removed. This cannot be undone.', 'ستُحذف هياكلها وبروفايلاتها ووظائفها وكياناتها الافتراضية. لا يمكن التراجع.')}</p>
          <div className="flex gap-2">
            <Button variant="ghost" full onClick={() => setDiscardId(null)}>{t('cancel')}</Button>
            <Button variant="danger" full onClick={() => { if (discardId) discardDraftEntity(discardId); setDiscardId(null) }}>{L('Discard draft', 'تجاهل المسودة')}</Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
