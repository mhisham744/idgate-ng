import { useState } from 'react'
import { Building2, Check, Layers, Users, UsersRound, X, Network, Search, UserMinus, UserPlus, Rss } from 'lucide-react'
import { useStore } from '@/store'
import { useLang, bl } from '@/i18n'
import { ORG_TYPE_LABELS, LEGAL_TYPE_LABELS, INDUSTRY_LABELS, STRUCTURE_LABELS } from '@/data/reference'
import { sameActor, actorKey } from '@/lib/identity'
import { ActorLine, useResolveActor } from '@/components/identity'
import { useDirectory } from '@/lib/userScope'
import { directoryAdminClass } from '@/lib/relationDirectory'
import { CONCEPT_19_ENABLED } from '@/lib/concept19'
import { GroupMembersSheet } from '@/components/GroupMembers'
import type { ActorRef, Group, StructureKind } from '@/types'
import { Avatar, Badge, Button, Card, Chip, EmptyState, Input } from '@/ui/primitives'
import './classic-resources.css'

type Seg = 'orgs' | 'people' | 'groups' | 'followers' | 'followed' | StructureKind
const STRUCTURE_KINDS: StructureKind[] = ['corporate', 'relation', 'organization', 'geographical']

/**
 * Directory — display-only view of what the ACTIVE account can see: linked
 * organizations, people it may reach (contacts + same-area virtuals), the groups
 * it belongs to, and (for a virtual) the structure nodes across its communication
 * area, split into four structure kinds. Also where incoming requests are accepted.
 */
export function Directory() {
  const { t, lang, isRtl } = useLang()
  const L = (en: string, ar: string) => (isRtl ? ar : en)

  const normalId = useStore((s) => s.normalId)
  const active = useStore((s) => s.active)
  const entities = useStore((s) => s.entities)
  const virtuals = useStore((s) => s.virtuals)
  const contactRequests = useStore((s) => s.contactRequests)
  const linkRequests = useStore((s) => s.linkRequests)
  const respondContactRequest = useStore((s) => s.respondContactRequest)
  const respondLinkRequest = useStore((s) => s.respondLinkRequest)
  const disconnectContact = useStore((s) => s.disconnectContact)
  const resolve = useResolveActor()
  const dir = useDirectory()
  const normals = useStore((s) => s.normals)
  const follows = useStore((s) => s.follows)
  const follow = useStore((s) => s.follow)
  const unfollow = useStore((s) => s.unfollow)
  const removeFollower = useStore((s) => s.removeFollower)

  const isVirtual = active?.kind === 'virtual'
  const restricted = active?.kind === 'virtual' && !!directoryAdminClass(virtuals.find(role => role.id === active.virtualId))
  const [seg, setSeg] = useState<Seg>('orgs')
  const [q, setQ] = useState('')
  const [membersOf, setMembersOf] = useState<Group | null>(null)
  const [followFailed, setFollowFailed] = useState(false)
  const [linkFailed, setLinkFailed] = useState(false)
  const respondToLink = (id: string, status: 'accepted' | 'rejected') => {
    try { setLinkFailed(!respondLinkRequest(id, status)) } catch { setLinkFailed(true) }
  }
  const changeFollow = (action: () => void) => {
    setFollowFailed(false)
    try { action() } catch { setFollowFailed(true) }
  }
  const query = q.trim().toLowerCase()

  // incoming requests targeted at the active account / signed-in person
  const incomingContacts = active
    ? contactRequests.filter((c) => c.status === 'pending' && sameActor(c.to, active as ActorRef))
    : []
  const incomingLinks = !CONCEPT_19_ENABLED || active?.kind === 'normal' ? linkRequests.filter((l) => l.status === 'pending' && l.targetNormalId === normalId) : []

  const orgs = dir.orgs.filter((e) => !query || e.commercialName.toLowerCase().includes(query) || e.formalName.toLowerCase().includes(query))
  const people = dir.people.filter((r) => !query || resolve(r).displayName.toLowerCase().includes(query))
  const groups = dir.groups.filter((g) => !query || g.name.toLowerCase().includes(query))
  // Follow relations are personal (normal → normal) — shown on the personal account only.
  const nameOf = (id: string) => { const n = normals.find((x) => x.id === id); return n ? n.searchName || n.fullName : id }
  const followerIds = follows.filter((f) => f.followeeNormalId === normalId).map((f) => f.followerNormalId)
  const followedIds = follows.filter((f) => f.followerNormalId === normalId).map((f) => f.followeeNormalId)
  const followers = followerIds.filter((id) => !query || nameOf(id).toLowerCase().includes(query))
  const followed = followedIds.filter((id) => !query || nameOf(id).toLowerCase().includes(query))

  const tabs: { key: Seg; label: string; count: number }[] = restricted ? [
    { key: 'people', label: L('People', 'الأشخاص'), count: dir.people.length },
  ] : [
    { key: 'orgs', label: L('Organizations', 'المؤسسات'), count: dir.orgs.length },
    { key: 'people', label: L('People', 'الأشخاص'), count: dir.people.length },
    { key: 'groups', label: t('groups'), count: dir.groups.length },
    ...(!isVirtual ? [
      { key: 'followers' as Seg, label: t('followers'), count: followerIds.length },
      { key: 'followed' as Seg, label: t('followed'), count: followedIds.length },
    ] : []),
    ...(isVirtual ? STRUCTURE_KINDS.map((k) => ({ key: k as Seg, label: bl(STRUCTURE_LABELS[k], lang), count: dir.structureNodes[k].length })) : []),
  ]
  // Fall back to the first tab if the current segment isn't available (e.g. after
  // switching from a virtual to a normal account, where the structure tabs disappear).
  const activeSeg: Seg = tabs.some((tb) => tb.key === seg) ? seg : tabs[0].key
  const selectedTab = tabs.find((tb) => tb.key === activeSeg)!
  const structureNodes = STRUCTURE_KINDS.includes(activeSeg as StructureKind)
    ? dir.structureNodes[activeSeg as StructureKind].filter((n) => !query || n.name.toLowerCase().includes(query))
    : []
  const resultCount = activeSeg === 'orgs' ? orgs.length : activeSeg === 'people' ? people.length : activeSeg === 'groups' ? groups.length : activeSeg === 'followers' ? followers.length : activeSeg === 'followed' ? followed.length : structureNodes.length
  const requestCount = incomingContacts.length + incomingLinks.length

  return (
    <div className="resource-page resource-directory">
      <header className="resource-heading">
        <div>
          <h1>{t('directory')}</h1>
          <p>{restricted ? L('Administrators available to this account.', 'المسؤولون المتاحون لهذا الحساب.') : L('People, organizations and groups connected to your active identity.', 'الأشخاص والمؤسسات والمجموعات المتصلة بهويتك الحالية.')}</p>
        </div>
        <div className="resource-context">
          <Users size={16} aria-hidden />
          <span>{resolve(active).displayName}</span>
        </div>
      </header>
      {followFailed && (activeSeg === 'followers' || activeSeg === 'followed') && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{L('We couldn’t save this change on your device. Please try again.', 'تعذّر حفظ هذا التغيير على جهازك. يُرجى المحاولة مرة أخرى.')}</p>}
      {linkFailed && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{L('This link request could not be saved. Check that it is still pending and try again.', 'تعذّر حفظ طلب الربط. تأكد من أنه لا يزال قيد الانتظار وحاول مرة أخرى.')}</p>}

      {/* incoming requests */}
      {(incomingContacts.length > 0 || incomingLinks.length > 0) && (
        <Card className="resource-requests">
          <div className="resource-section-heading">
            <h2>{L('Requests', 'الطلبات')}</h2>
            <span className="resource-request-count">{requestCount}</span>
          </div>
          <div className="resource-request-list">
            {incomingLinks.map((l) => {
              const v = virtuals.find((x) => x.id === l.virtualId)
              const e = entities.find((x) => x.id === l.entityId)
              return (
                <div key={l.id} className="resource-request">
                  <div className="min-w-0 flex-1">
                    <div className="resource-item-title">
                      {t('linkRequest')}: {v?.positionName}
                    </div>
                    <div className="resource-item-detail">{e?.commercialName}</div>
                  </div>
                  <div className="resource-request-actions">
                    <Button size="sm" onClick={() => respondToLink(l.id, 'accepted')}>
                      <Check size={13} /> {t('accept')}
                    </Button>
                    <Button size="sm" variant="subtle" onClick={() => respondToLink(l.id, 'rejected')}>
                      <X size={13} /> {t('reject')}
                    </Button>
                  </div>
                </div>
              )
            })}
            {incomingContacts.map((c) => (
              <div key={c.id} className="resource-request">
                <div className="min-w-0 flex-1">
                  <ActorLine actor={c.from} size={34} />
                </div>
                <div className="resource-request-actions">
                  <Button size="sm" onClick={() => respondContactRequest(c.id, 'accepted')}>
                    <Check size={13} /> {t('accept')}
                  </Button>
                  <Button size="sm" variant="subtle" onClick={() => respondContactRequest(c.id, 'rejected')}>
                    <X size={13} /> {t('reject')}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* tabs + search */}
      <div className="resource-browse-controls">
        <div className={restricted ? 'resource-tabs resource-tabs-one' : 'resource-tabs resource-tabs-three'} role="group" aria-label={t('directory')}>
          {tabs.slice(0, 3).map((tb) => (
            <Chip key={tb.key} active={activeSeg === tb.key} onClick={() => setSeg(tb.key)}>
              <span>{tb.label}</span><span className="resource-tab-count">{tb.count}</span>
            </Chip>
          ))}
        </div>
        {!isVirtual && (
          <div className="resource-tabs resource-tabs-two" role="group" aria-label={L('Follow', 'المتابعة')}>
            {tabs.slice(3).map((tb) => (
              <Chip key={tb.key} active={activeSeg === tb.key} onClick={() => setSeg(tb.key)}>
                <span>{tb.label}</span><span className="resource-tab-count">{tb.count}</span>
              </Chip>
            ))}
          </div>
        )}
        {isVirtual && !restricted && (
          <div className="resource-tabs resource-tabs-structures" role="group" aria-label={L('Communication structures', 'هياكل الاتصال')}>
            {tabs.slice(3).map((tb) => (
              <Chip key={tb.key} active={activeSeg === tb.key} onClick={() => setSeg(tb.key)}>
                <span>{tb.label}</span><span className="resource-tab-count">{tb.count}</span>
              </Chip>
            ))}
          </div>
        )}
      </div>
      <div className="resource-toolbar">
        <div className="resource-section-heading">
          <h2>{selectedTab.label}</h2>
          <span className="resource-result-count" aria-live="polite">{resultCount}</span>
        </div>
        <div className="resource-search">
          <Search size={17} aria-hidden />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('search')} aria-label={L('Search directory', 'البحث في الدليل')} />
        </div>
      </div>

      {activeSeg === 'orgs' && (
        <div className="resource-grid">
          {orgs.length === 0 ? (
            <div className="resource-empty"><EmptyState icon={<Building2 size={36} />} title={t('empty')} /></div>
          ) : (
            orgs.map((e) => (
              <Card key={e.id} className="resource-card">
                <div className="flex items-center gap-3">
                  <Avatar name={e.commercialName} color={e.logoColor} size={44} square icon={<Building2 size={20} />} />
                  <div className="min-w-0 flex-1">
                    <div className="resource-item-title">{e.commercialName}</div>
                    <div className="resource-address" dir="ltr">
                      {e.domain}.{e.orgType}.{e.legalEntityType}
                    </div>
                  </div>
                </div>
                <div className="resource-tags">
                  <Badge tone="gate">{bl(ORG_TYPE_LABELS[e.orgType], lang)}</Badge>
                  <Badge tone="slate">{bl(LEGAL_TYPE_LABELS[e.legalEntityType], lang)}</Badge>
                  <Badge tone="teal">{bl(INDUSTRY_LABELS[e.mainIndustry], lang)}</Badge>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {activeSeg === 'people' && (
        <div className="resource-grid">
          {people.length === 0 ? (
            <div className="resource-empty"><EmptyState icon={<Users size={36} />} title={t('empty')} /></div>
          ) : (
            people.map((r) => {
              const origin = dir.peopleOrigin.get(actorKey(r)) ?? 'auto'
              return (
                <Card key={actorKey(r)} className="resource-card resource-person">
                  <ActorLine actor={r} size={42} />
                  <div className="resource-card-bottom">
                    <Badge tone={origin === 'manual' ? 'gate' : 'teal'}>{origin === 'manual' ? t('connManual') : t('connAuto')}</Badge>
                    {origin === 'manual' && (
                      <Button
                        size="sm"
                        variant="subtle"
                        onClick={() =>
                          disconnectContact(r, {
                            subject: L('Connection ended', 'انتهى الاتصال'),
                            body: L(
                              `${resolve(active as ActorRef).displayName} has ended the connection. This is an automated no-reply notice.`,
                              `${resolve(active as ActorRef).displayName} أنهى الاتصال. هذه رسالة تلقائية بلا رد.`,
                            ),
                          })
                        }
                      >
                        <X size={13} /> {t('disconnect')}
                      </Button>
                    )}
                  </div>
                </Card>
              )
            })
          )}
        </div>
      )}

      {activeSeg === 'groups' && (
        <div className="resource-grid">
          {groups.length === 0 ? (
            <div className="resource-empty"><EmptyState icon={<UsersRound size={36} />} title={t('empty')} /></div>
          ) : (
            groups.map((g) => (
              <Card key={g.id} className="resource-card">
                <div className="flex items-center gap-2.5">
                  <Avatar name={g.name} color="#0d9488" size={38} square icon={<UsersRound size={16} />} />
                  <div className="min-w-0 flex-1">
                    <div className="resource-item-title">{g.name}</div>
                    {g.positionNames && g.positionNames.length > 0 && (
                      <div className="resource-item-detail">{g.positionNames.join(', ')}</div>
                    )}
                  </div>
                </div>
                <div className="resource-card-bottom resource-card-bottom-end">
                  <Button size="sm" variant="secondary" onClick={() => setMembersOf(g)}>
                    <Users size={13} /> {L('Members', 'الأعضاء')}
                  </Button>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {STRUCTURE_KINDS.includes(activeSeg as StructureKind) &&
        (() => {
          const list = structureNodes
          return (
            <div className="resource-grid">
              {list.length === 0 ? (
                <div className="resource-empty"><EmptyState icon={<Layers size={36} />} title={t('empty')} /></div>
              ) : (
                list.map((n) => {
                  const ent = entities.find((e) => e.id === n.entityId)
                  return (
                    <Card key={n.id} className="resource-card resource-structure">
                      <Avatar name={n.name} color="#4f46e5" size={38} square icon={<Network size={16} />} />
                      <div className="min-w-0 flex-1">
                        <div className="resource-item-title">{n.name}</div>
                        <div className="resource-item-detail">
                          {ent?.commercialName} · <span dir="ltr" className="font-mono">{n.code}</span>
                        </div>
                      </div>
                    </Card>
                  )
                })
              )}
            </div>
          )
        })()}

      {(activeSeg === 'followers' || activeSeg === 'followed') && (() => {
        const list = activeSeg === 'followers' ? followers : followed
        return (
          <div className="resource-grid">
            {list.length === 0 ? (
              <div className="resource-empty">
                <EmptyState
                  icon={<Rss size={36} />}
                  title={activeSeg === 'followers' ? L('No followers yet', 'لا يوجد متابِعون بعد') : L('You are not following anyone', 'لا تتابع أحدًا')}
                  subtitle={activeSeg === 'followers' ? L('Turn on “Follow Me” in Settings › Preferences so people can find you.', 'فعّل «تابعني» من الإعدادات › التفضيلات ليتمكن الآخرون من إيجادك.') : L('Use the follow search on Home to find people.', 'استخدم بحث المتابعة في الرئيسية لإيجاد الأشخاص.')}
                />
              </div>
            ) : (
              list.map((id) => {
                const ref: ActorRef = { kind: 'normal', normalId: id }
                const iFollow = followedIds.includes(id)
                const target = normals.find((n) => n.id === id)
                return (
                  <Card key={id} className="resource-card resource-person">
                    <ActorLine actor={ref} size={42} />
                    <div className="resource-card-bottom resource-card-bottom-end gap-2">
                      {activeSeg === 'followers' && !iFollow && target?.followMe && (
                        <Button size="sm" variant="secondary" onClick={() => changeFollow(() => follow(id))}><UserPlus size={13} /> {L('Follow back', 'تابعه أيضًا')}</Button>
                      )}
                      {activeSeg === 'followers' ? (
                        <Button size="sm" variant="subtle" onClick={() => changeFollow(() => removeFollower(id))}><X size={13} /> {L('Remove follower', 'إزالة المتابِع')}</Button>
                      ) : (
                        <Button size="sm" variant="subtle" onClick={() => changeFollow(() => unfollow(id))}><UserMinus size={13} /> {L('Unfollow', 'إلغاء المتابعة')}</Button>
                      )}
                    </div>
                  </Card>
                )
              })
            )}
          </div>
        )
      })()}

      <GroupMembersSheet group={membersOf} onClose={() => setMembersOf(null)} />
    </div>
  )
}
