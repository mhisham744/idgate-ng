import '@/brand.css'

/** The IDGate doorway: an open frame and an individual standing within it. */
export function BrandMark({ className = '' }: { className?: string }) {
  return (
    <svg className={`idgate-mark ${className}`} viewBox="0 0 80 80" fill="none" aria-hidden="true" focusable="false">
      <path d="M12 68V24L28 8H68V68H56V20H33L24 29V68H12Z" fill="currentColor" />
      <path d="M34 36L46 30V68H34V36Z" fill="var(--brand-accent, #B59A6A)" />
    </svg>
  )
}

export function Brand({ className = '' }: { className?: string }) {
  return (
    <span className={`idgate-brand ${className}`} dir="ltr" role="img" aria-label="IDGate">
      <BrandMark />
      <span className="idgate-wordmark" aria-hidden="true"><b>ID</b>Gate</span>
    </span>
  )
}
