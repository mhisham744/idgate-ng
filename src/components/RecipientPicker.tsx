import { useId, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import { X, UsersRound, User, Search, Network, AtSign, Building2 } from 'lucide-react'
import type { ActorRef } from '@/types'
import { actorKey } from '@/lib/identity'
import { cx } from '@/ui/primitives'
import './recipient-picker.css'
import { PresenceIndicator } from './PresenceIndicator'

export interface PickerGroup {
  id: string
  name: string
  count: number
  /** True for structure-node pseudo-groups (id `node:<id>`) — rendered with a Network icon. */
  node?: boolean
}

/** Result of resolving a manually typed address (internal code / full virtual address). */
export type AddressLookup = { ref: ActorRef } | { error: string } | null

/**
 * A typeahead that selects PEOPLE, GROUPS and STRUCTURE NODES together.
 *
 *  • Suggestions appear only AFTER the user starts typing (never a full list on focus).
 *  • Arrow keys + Enter pick a suggestion; Backspace on an empty field removes the last chip.
 *  • With `resolveAddress`, an exact internal code (personal account) or full virtual
 *    address can be typed to reach an account that is not in the directory.
 *
 * Purely controlled: the parent owns `refs` and `groupIds` and expands groups to
 * concrete recipients at send time.
 */
export function RecipientPicker({
  label,
  required,
  options,
  groups,
  refs,
  groupIds,
  onChangeRefs,
  onChangeGroupIds,
  resolveName,
  resolveLabel,
  placeholder,
  isRtl,
  variant = 'stacked',
  resolveAddress,
  trailing,
  autoFocus,
  exclude,
  suggestionsInline = false,
}: {
  label: string
  required?: boolean
  options: ActorRef[]
  groups: PickerGroup[]
  refs: ActorRef[]
  groupIds: string[]
  onChangeRefs: (next: ActorRef[]) => void
  onChangeGroupIds: (next: string[]) => void
  resolveName: (r: ActorRef) => string
  resolveLabel: (r: ActorRef) => string
  placeholder?: string
  isRtl: boolean
  /** 'stacked' = label above the field; 'inline' = compact mail-style row (label · chips · input). */
  variant?: 'stacked' | 'inline'
  resolveAddress?: (text: string) => AddressLookup
  /** Extra controls rendered at the end of an inline row (e.g. Cc / Bcc toggles). */
  trailing?: ReactNode
  autoFocus?: boolean
  /** actorKeys already chosen in a sibling field (To/Cc/Bcc) — never suggested again. */
  exclude?: Set<string>
  /** Keep stacked suggestions in the layout so a sheet footer cannot cover them. */
  suggestionsInline?: boolean
}) {
  const L = (en: string, ar: string) => (isRtl ? ar : en)
  const inputId = useId()
  const listId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [query, setQueryState] = useState('')
  // Mirror of `query` that updates synchronously — onBlur right after a Tab/Enter pick must see ''.
  const queryRef = useRef('')
  const setQuery = (v: string) => {
    queryRef.current = v
    setQueryState(v)
  }
  const [focused, setFocused] = useState(false)
  const [highlight, setHighlight] = useState(0)
  const [error, setError] = useState<string | null>(null)

  const selectedKeys = useMemo(() => new Set(refs.map(actorKey)), [refs])
  const selectedGroups = useMemo(() => new Set(groupIds), [groupIds])

  const q = query.trim().toLowerCase()
  const typing = q.length > 0

  const matchingGroups = useMemo(
    () => (typing ? groups.filter((g) => !selectedGroups.has(g.id) && g.name.toLowerCase().includes(q)).slice(0, 6) : []),
    [groups, selectedGroups, q, typing],
  )
  const matchingPeople = useMemo(
    () => (typing ? options.filter((r) => !selectedKeys.has(actorKey(r)) && !exclude?.has(actorKey(r)) && resolveLabel(r).toLowerCase().includes(q)).slice(0, 8) : []),
    [options, selectedKeys, q, typing, resolveLabel, exclude],
  )
  type Item = { kind: 'group'; g: PickerGroup } | { kind: 'person'; r: ActorRef }
  const items: Item[] = [
    ...matchingGroups.map((g) => ({ kind: 'group' as const, g })),
    ...matchingPeople.map((r) => ({ kind: 'person' as const, r })),
  ]
  // An exact typed address that resolves to someone OUTSIDE the suggestions.
  const lookup = typing && resolveAddress ? resolveAddress(query.trim()) : null
  const addressRef = lookup && 'ref' in lookup && !selectedKeys.has(actorKey(lookup.ref)) && !exclude?.has(actorKey(lookup.ref)) && !items.some((it) => it.kind === 'person' && actorKey(it.r) === actorKey(lookup.ref)) ? lookup.ref : null
  const total = items.length + (addressRef ? 1 : 0)
  const showList = focused && typing
  const hi = Math.min(highlight, Math.max(0, total - 1))

  const reset = () => {
    setQuery('')
    setHighlight(0)
    setError(null)
    inputRef.current?.focus()
  }
  const addRef = (r: ActorRef) => {
    if (!selectedKeys.has(actorKey(r))) onChangeRefs([...refs, r])
    reset()
  }
  const addGroup = (id: string) => {
    if (!selectedGroups.has(id)) onChangeGroupIds([...groupIds, id])
    reset()
  }
  const removeRef = (k: string) => onChangeRefs(refs.filter((r) => actorKey(r) !== k))
  const removeGroup = (id: string) => onChangeGroupIds(groupIds.filter((g) => g !== id))

  const pick = (index: number) => {
    if (index < items.length) {
      const it = items[index]
      if (it.kind === 'group') addGroup(it.g.id)
      else addRef(it.r)
    } else if (addressRef) addRef(addressRef)
  }

  /** Try to add the typed text as an address (Enter / comma / blur with no suggestion). */
  const commitTyped = (): boolean => {
    if (!typing || !resolveAddress) return false
    const res = resolveAddress(query.trim())
    if (res && 'ref' in res) {
      if (exclude?.has(actorKey(res.ref))) {
        setError(isRtl ? 'هذا المستلم مضاف بالفعل في حقل آخر.' : 'This recipient is already added in another field.')
        return false
      }
      addRef(res.ref)
      return true
    }
    if (res && 'error' in res) setError(res.error)
    return false
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    // Cmd/Ctrl+Enter belongs to the composer (send). Commit what is typed first is impossible in the
    // same event (the send closure holds the old chips), so block the send while text is pending.
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      if (typing) {
        e.preventDefault()
        e.stopPropagation()
        if (showList && total) pick(hi)
        else if (!commitTyped()) setError((prev) => prev ?? L('No matching account in your directory.', 'لا يوجد حساب مطابق في دليلك.'))
      }
      return
    }
    if (e.key === 'Tab' && typing) {
      // Accept the highlighted suggestion (or typed address); focus then moves on normally.
      if (showList && total) pick(hi)
      else commitTyped()
      return
    }
    if (e.key === 'ArrowDown' && showList && total) {
      e.preventDefault()
      setHighlight((h) => (h + 1) % total)
    } else if (e.key === 'ArrowUp' && showList && total) {
      e.preventDefault()
      setHighlight((h) => (h - 1 + total) % total)
    } else if (e.key === 'Enter' || (e.key === ',' && typing) || (e.key === ';' && typing)) {
      if (!typing) return
      e.preventDefault()
      if (showList && total) pick(hi)
      else if (!commitTyped()) setError((prev) => prev ?? L('No matching account in your directory.', 'لا يوجد حساب مطابق في دليلك.'))
    } else if (e.key === 'Backspace' && !query) {
      if (refs.length) removeRef(actorKey(refs[refs.length - 1]))
      else if (groupIds.length) removeGroup(groupIds[groupIds.length - 1])
    } else if (e.key === 'Escape' && (typing || error)) {
      // Close the suggestion list without closing the whole dialog.
      e.stopPropagation()
      setQuery('')
      setError(null)
    }
  }

  const chips = (
    <>
      {groupIds.map((id) => {
        const g = groups.find((x) => x.id === id)
        return (
          <span key={id} className="rp-chip rp-chip-group" title={g?.name}>
            {g?.node ? <Network size={12} aria-hidden /> : <UsersRound size={12} aria-hidden />}
            <span className="rp-chip-text">{g?.name ?? id}</span>
            {g && <span className="rp-chip-count">{g.count}</span>}
            <button type="button" onClick={() => removeGroup(id)} aria-label={`${L('Remove', 'إزالة')} ${g?.name ?? ''}`}>
              <X size={12} />
            </button>
          </span>
        )
      })}
      {refs.map((r) => (
        <span key={actorKey(r)} className={cx('rp-chip', r.kind === 'virtual' ? 'rp-chip-virtual' : 'rp-chip-person')} title={resolveLabel(r)}>
          {r.kind === 'virtual' ? <Building2 size={12} aria-hidden /> : <User size={12} aria-hidden />}
          <PresenceIndicator actor={r} />
          <span className="rp-chip-text">{resolveName(r)}</span>
          <button type="button" onClick={() => removeRef(actorKey(r))} aria-label={`${L('Remove', 'إزالة')} ${resolveName(r)}`}>
            <X size={12} />
          </button>
        </span>
      ))}
    </>
  )

  const input = (
    <input
      ref={inputRef}
      id={inputId}
      value={query}
      autoFocus={autoFocus}
      autoComplete="off"
      role="combobox"
      aria-expanded={showList}
      aria-controls={listId}
      aria-autocomplete="list"
      onChange={(e) => {
        setQuery(e.target.value)
        setHighlight(0)
        setError(null)
      }}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false)
        const pendingText = queryRef.current.trim()
        if (pendingText && resolveAddress) {
          const res = resolveAddress(pendingText)
          if (res && 'ref' in res && !exclude?.has(actorKey(res.ref))) {
            if (!selectedKeys.has(actorKey(res.ref))) onChangeRefs([...refs, res.ref])
            setQuery('')
          } else if (res && 'ref' in res) {
            setError(isRtl ? 'هذا المستلم مضاف بالفعل في حقل آخر.' : 'This recipient is already added in another field.')
          } else if (res && 'error' in res) {
            setError(res.error)
          } else {
            setError(L('Not added — pick a suggestion or type a full address.', 'لم يُضف — اختر اقتراحًا أو اكتب عنوانًا كاملًا.'))
          }
        } else if (pendingText) {
          setError(L('Not added — pick a suggestion from the list.', 'لم يُضف — اختر اقتراحًا من القائمة.'))
        }
      }}
      onKeyDown={onKeyDown}
      placeholder={refs.length || groupIds.length ? '' : placeholder}
      className="rp-input"
    />
  )

  const list = showList && (
    <div id={listId} role="listbox" className={cx('rp-list thin-scroll', suggestionsInline && variant === 'stacked' && 'rp-list-flow')}>
      {items.map((it, i) =>
        it.kind === 'group' ? (
          <button
            key={`g:${it.g.id}`}
            type="button"
            role="option"
            tabIndex={-1}
            aria-selected={i === hi}
            onMouseDown={(e) => e.preventDefault()}
            onMouseEnter={() => setHighlight(i)}
            onClick={() => pick(i)}
            className={cx('rp-option', i === hi && 'rp-option-active')}
          >
            {it.g.node ? <Network size={15} className="rp-option-icon rp-icon-group" /> : <UsersRound size={15} className="rp-option-icon rp-icon-group" />}
            <span className="rp-option-text">{it.g.name}</span>
            <span className="rp-option-meta">{it.g.count}</span>
          </button>
        ) : (
          <button
            key={`p:${actorKey(it.r)}`}
            type="button"
            role="option"
            tabIndex={-1}
            aria-selected={i === hi}
            onMouseDown={(e) => e.preventDefault()}
            onMouseEnter={() => setHighlight(i)}
            onClick={() => pick(i)}
            className={cx('rp-option', i === hi && 'rp-option-active')}
          >
            {it.r.kind === 'virtual' ? <Building2 size={15} className="rp-option-icon" /> : <User size={15} className="rp-option-icon" />}
            <span className="rp-option-text">{resolveLabel(it.r)}</span>
            <PresenceIndicator actor={it.r} />
          </button>
        ),
      )}
      {addressRef && (
        <button
          type="button"
          role="option"
          tabIndex={-1}
          aria-selected={hi === items.length}
          onMouseDown={(e) => e.preventDefault()}
          onMouseEnter={() => setHighlight(items.length)}
          onClick={() => pick(items.length)}
          className={cx('rp-option', hi === items.length && 'rp-option-active')}
        >
          <AtSign size={15} className="rp-option-icon" />
          <span className="rp-option-text">{resolveLabel(addressRef)}</span>
          <PresenceIndicator actor={addressRef} />
          <span className="rp-option-meta">{L('by address', 'بالعنوان')}</span>
        </button>
      )}
      {total === 0 && (
        <div className="rp-empty">
          {resolveAddress
            ? L('No match in your directory. Type the full internal code or virtual address, then press Enter.', 'لا يوجد تطابق في دليلك. اكتب الكود الداخلي أو العنوان الافتراضي كاملًا ثم اضغط Enter.')
            : L('No match in your directory.', 'لا يوجد تطابق في دليلك.')}
        </div>
      )}
    </div>
  )

  if (variant === 'inline') {
    return (
      <div className="rp rp-inline">
        <label htmlFor={inputId} className="rp-inline-label">
          {label}
          {required && <span className="text-rose-500">*</span>}
        </label>
        <div className="rp-inline-field" onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); inputRef.current?.focus() } }}>
          {chips}
          {input}
          {list}
        </div>
        {trailing && <div className="rp-inline-trailing">{trailing}</div>}
        {error && <p className="rp-error" role="alert">{error}</p>}
      </div>
    )
  }

  return (
    <div className="rp rp-stacked">
      <label htmlFor={inputId} className="mb-1.5 flex items-center gap-1.5">
        <span className="text-xs font-semibold text-slate-700">{label}</span>
        {required && <span className="text-rose-500">*</span>}
      </label>
      {(refs.length > 0 || groupIds.length > 0) && <div className="mb-2 flex flex-wrap gap-1.5">{chips}</div>}
      <div className="relative">
        <Search size={15} className="pointer-events-none absolute inset-y-0 start-3 my-auto text-slate-400" />
        {input}
        {!suggestionsInline && list}
      </div>
      {suggestionsInline && list}
      {error && <p className="rp-error" role="alert">{error}</p>}
    </div>
  )
}
