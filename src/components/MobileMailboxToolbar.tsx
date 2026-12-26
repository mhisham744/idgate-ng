import { useId, type ReactNode } from 'react'
import { ChevronDown, Pencil, type LucideIcon } from 'lucide-react'
import { useLang } from '@/i18n'
import { Button, Sheet, cx } from '@/ui/primitives'

/** The same compact phone mailbox header for Messages and Statements. */
export function MobileMailboxToolbar({
  label, icon: Icon, count, unread = false, description, open, onOpen, action,
}: {
  label: string
  icon: LucideIcon
  count?: number
  unread?: boolean
  description: string
  open: boolean
  onOpen: () => void
  action?: { label: string; onClick: () => void }
}) {
  const { isRtl } = useLang()
  const descriptionId = useId()
  return <div className="classic-mail-mobile-toolbar">
    <button
      type="button"
      className="classic-mail-mailbox-switch"
      onClick={onOpen}
      aria-label={isRtl ? 'اختيار صندوق البريد' : 'Choose mailbox'}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-describedby={descriptionId}
    >
      <Icon size={20} aria-hidden="true" />
      <span className="classic-mail-mobile-folder-title">{label}</span>
      {count !== undefined && <span className={cx('classic-mail-mobile-count', unread && 'classic-mail-mobile-count-unread')} aria-hidden="true">{count}</span>}
      <ChevronDown size={17} aria-hidden="true" />
    </button>
    <span id={descriptionId} className="sr-only">{description}</span>
    {action && <Button className="classic-mail-mobile-compose" onClick={action.onClick} aria-label={action.label} title={action.label}>
      <Pencil size={17} aria-hidden="true" /><span>{isRtl ? 'جديدة' : 'New'}</span>
    </Button>}
  </div>
}

/** One sheet treatment, focus management and folder-row pattern on both screens. */
export function MobileMailboxSheet({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  const { isRtl } = useLang()
  return <Sheet open={open} onClose={onClose} title={isRtl ? 'صناديق البريد' : 'Mailboxes'} className="classic-mail-mailboxes-dialog">{children}</Sheet>
}

export function MailboxFolderButton({ icon: Icon, label, badge, unread = false, active, depth = 0, onClick }: {
  icon: LucideIcon
  label: string
  badge?: number
  unread?: boolean
  active?: boolean
  depth?: number
  onClick: () => void
}) {
  return <button
    type="button"
    onClick={onClick}
    aria-current={active ? 'page' : undefined}
    style={depth ? { paddingInlineStart: 12 + depth * 14 } : undefined}
    className={cx('classic-mail-folder', active && 'classic-mail-folder-active')}
  >
    <Icon size={16} className="shrink-0" aria-hidden="true" />
    <span className="classic-mail-folder-name" title={label}>{label}</span>
    {badge != null && <span className={cx('classic-mail-folder-count', unread && 'classic-mail-folder-count-unread')}>{badge}</span>}
  </button>
}
