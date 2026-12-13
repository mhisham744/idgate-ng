import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.route('**/api/state**', (route) => route.fulfill({ status: 404, json: { isolated: true } }))
  await page.route('**/api/egypt-news**', (route) => route.fulfill({ json: { items: [] } }))
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(async () => {
    const { useStore } = await import('/src/store/index.ts')
    useStore.setState({ notifications: [] })
    useStore.getState().signIn('n_hossam')
  })
})

test('personal accounts create every Notification kind and Other Note remains actionable', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { useStore } = await import('/src/store/index.ts')
    const { noteNeedsAttention } = await import('/src/lib/notifications.ts')
    const kinds = ['task', 'calendar', 'offer', 'event', 'training', 'tender', 'other'] as const
    for (const kind of kinds) useStore.getState().createNotification({ kind, to: [{ kind: 'normal', normalId: 'n_mohamed' }], subject: kind, body: 'Test note', targetDate: '2099-12-31' })
    const notes = useStore.getState().notifications
    return {
      kinds: notes.map((note) => note.kind).sort(),
      actionable: notes.every((note) => note.needsResponse && noteNeedsAttention(note, new Set(['n:n_mohamed']))),
      unsigned: notes.every((note) => !note.requiresSignature),
    }
  })
  expect(result.kinds).toEqual(['calendar', 'event', 'offer', 'other', 'task', 'tender', 'training'])
  expect(result.actionable).toBe(true)
  expect(result.unsigned).toBe(true)
})

test('sender updates remain unread for the recipient until the private thread is opened', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { useStore } = await import('/src/store/index.ts')
    const { noteHasUnseen, noteNeedsAttention } = await import('/src/lib/notifications.ts')
    const get = () => useStore.getState()
    const recipient = { kind: 'normal' as const, normalId: 'n_mohamed' }
    const key = 'n:n_mohamed'
    get().createNotification({ kind: 'other', to: [recipient], subject: 'Updates', body: 'Original', targetDate: '2099-12-31' })
    const id = get().notifications[0].id
    const note = () => get().notifications.find((n) => n.id === id)!
    get().signIn('n_mohamed')
    get().markNoteThreadRead(id, key, recipient)
    get().respondNotification(id, key, 'accepted')
    const steps: { event: string; before: boolean; after: boolean; noReply: boolean }[] = []
    for (const event of ['freeze', 'unfreeze', 'edit', 'broadcast', 'cancel']) {
      get().signIn('n_hossam')
      if (event === 'freeze') get().freezeNotification(id)
      if (event === 'unfreeze') get().unfreezeNotification(id)
      if (event === 'edit') get().editNotification(id, { subject: 'Updated', targetVenue: 'Room 2' })
      if (event === 'broadcast') get().messageAllRecipients(id, 'Update for everyone')
      if (event === 'cancel') get().cancelNotification(id)
      const before = noteHasUnseen(note(), new Set([key]))
      const noReply = note().recipients![0].thread.at(-1)?.noReply === true
      get().signIn('n_mohamed')
      get().markNoteThreadRead(id, key, recipient)
      steps.push({ event, before, after: noteHasUnseen(note(), new Set([key])), noReply })
    }
    return { steps, cancelled: note().cancelled, attentionAfterRead: noteNeedsAttention(note(), new Set([key])) }
  })
  expect(result.steps).toHaveLength(5)
  for (const step of result.steps) {
    expect(step.before, step.event).toBe(true)
    expect(step.after, step.event).toBe(false)
    expect(step.noReply, step.event).toBe(step.event !== 'broadcast')
  }
  expect(result.cancelled).toBe(true)
  expect(result.attentionAfterRead).toBe(false)
})

test('clarifications and replies are private, unread independently, and reject cross-recipient writes', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { useStore } = await import('/src/store/index.ts')
    const { noteHasUnseen } = await import('/src/lib/notifications.ts')
    const get = () => useStore.getState()
    get().createNotification({ kind: 'task', to: [{ kind: 'normal', normalId: 'n_mohamed' }, { kind: 'normal', normalId: 'n_sara' }], subject: 'Private threads', body: 'Body', targetDate: '2099-12-31' })
    const id = get().notifications[0].id
    const note = () => get().notifications.find((n) => n.id === id)!
    for (const person of ['n_mohamed', 'n_sara']) { get().signIn(person); get().markNoteThreadRead(id, `n:${person}`) }
    get().signIn('n_mohamed')
    get().respondNotification(id, 'n:n_mohamed', 'clarify', 'Please clarify the date')
    const senderUnread = noteHasUnseen(note(), new Set(['n:n_hossam']))
    const saraUnread = noteHasUnseen(note(), new Set(['n:n_sara']))
    get().respondNotification(id, 'n:n_sara', 'closed')
    get().postNoteMessage(id, 'n:n_sara', 'Unauthorized message')
    get().signIn('n_hossam')
    get().markNoteThreadRead(id, 'n:n_mohamed')
    get().postNoteMessage(id, 'n:n_mohamed', 'The date is confirmed')
    const recipientUnread = noteHasUnseen(note(), new Set(['n:n_mohamed']))
    const threads = note().recipients!.map((rc) => ({ key: rc.ref.kind === 'normal' ? rc.ref.normalId : '', status: rc.status, text: rc.thread.map((e) => e.text).filter(Boolean) }))
    get().signIn('n_mohamed')
    get().markNoteThreadRead(id, 'n:n_mohamed')
    return { senderUnread, saraUnread, recipientUnread, recipientRead: !noteHasUnseen(note(), new Set(['n:n_mohamed'])), threads }
  })
  expect(result.senderUnread).toBe(true)
  expect(result.saraUnread).toBe(false)
  expect(result.recipientUnread).toBe(true)
  expect(result.recipientRead).toBe(true)
  expect(result.threads.find((rc) => rc.key === 'n_sara')).toEqual({ key: 'n_sara', status: 'pending', text: [] })
  expect(result.threads.find((rc) => rc.key === 'n_mohamed')?.text).toEqual(['Please clarify the date', 'The date is confirmed'])
})

for (const kind of ['valuation', 'voting', 'election'] as const) {
  test(`${kind}: deadline closes unfinished recipients as Not Respond, keeps submitted results, and is idempotent`, async ({ page }) => {
    const result = await page.evaluate(async (kind) => {
      const { useStore } = await import('/src/store/index.ts')
      const { isNotResponded, noteHasUnseen } = await import('/src/lib/notifications.ts')
      const get = () => useStore.getState()
      get().createNotification({ kind, to: [{ kind: 'normal', normalId: 'n_mohamed' }, { kind: 'normal', normalId: 'n_sara' }], subject: 'Assessment', body: 'Body', targetDate: '2099-12-31', ballot: kind === 'voting' ? ['Approve'] : undefined, sections: kind === 'election' ? [{ name: 'Board', max: 1, options: ['Alex', 'Sam'] }] : undefined })
      const id = get().notifications[0].id
      const note = () => get().notifications.find((n) => n.id === id)!
      get().signIn('n_mohamed')
      if (kind === 'valuation') get().rateNotification(id, 'n:n_mohamed', 'good')
      if (kind === 'voting') get().setBallotChoice(id, 'n:n_mohamed', 0, 'agree')
      if (kind === 'election') get().toggleSectionChoice(id, 'n:n_mohamed', 0, 'Alex')
      get().respondNotification(id, 'n:n_mohamed', 'closed')
      get().signIn('n_sara')
      get().markNoteThreadRead(id, 'n:n_sara')
      // A saved draft result is not a submitted/closed response.
      if (kind === 'valuation') get().rateNotification(id, 'n:n_sara', 'outstanding')
      useStore.setState({ notifications: get().notifications.map((n) => n.id === id ? { ...n, targetDate: '2000-01-01' } : n) })
      get().sweepDeadlines()
      const after = JSON.stringify(note())
      get().sweepDeadlines()
      return { unchanged: JSON.stringify(note()) === after, closed: note().recipients!.map((rc) => rc.status), outcomes: note().recipients!.map((rc) => isNotResponded(rc)), deadlineUnread: noteHasUnseen(note(), new Set(['n:n_sara'])) }
    }, kind)
    expect(result.closed).toEqual(['closed', 'closed'])
    expect(result.outcomes).toEqual([false, true])
    expect(result.deadlineUnread).toBe(true)
    expect(result.unchanged).toBe(true)
  })
}

test('assessment edits change only the target date and fully closed sender actions are no-ops', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { useStore } = await import('/src/store/index.ts')
    const get = () => useStore.getState()
    get().createNotification({ kind: 'valuation', to: [{ kind: 'normal', normalId: 'n_mohamed' }], subject: 'Original', body: 'Body', targetDate: '2099-12-30', targetTime: '10:00', targetVenue: 'Room 1' })
    const id = get().notifications[0].id
    const note = () => get().notifications.find((n) => n.id === id)!
    get().editNotification(id, { subject: 'Tampered', body: 'Changed', targetDate: '2099-12-31', targetTime: '16:00', targetVenue: 'Room 2' })
    const edited = { subject: note().subject, body: note().body, targetDate: note().targetDate, targetTime: note().targetTime, targetVenue: note().targetVenue }
    get().signIn('n_mohamed')
    get().rateNotification(id, 'n:n_mohamed', 'good')
    get().respondNotification(id, 'n:n_mohamed', 'closed')
    get().signIn('n_hossam')
    const before = JSON.stringify(note())
    get().editNotification(id, { targetDate: '2100-01-01' }); get().freezeNotification(id); get().unfreezeNotification(id); get().messageAllRecipients(id, 'Must not send'); get().cancelNotification(id)
    return { edited, unchanged: JSON.stringify(note()) === before }
  })
  expect(result.edited).toEqual({ subject: 'Original', body: 'Body', targetDate: '2099-12-31', targetTime: '10:00', targetVenue: 'Room 1' })
  expect(result.unchanged).toBe(true)
})

test('overdue ordinary notes stay open and a revised deadline creates a fresh unread alert', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { useStore } = await import('/src/store/index.ts')
    const { noteHasUnseen } = await import('/src/lib/notifications.ts')
    const get = () => useStore.getState()
    get().createNotification({ kind: 'task', to: [{ kind: 'normal', normalId: 'n_mohamed' }], subject: 'Overdue', body: 'Body', targetDate: '2000-01-01' })
    const id = get().notifications[0].id
    const note = () => get().notifications.find((n) => n.id === id)!
    get().signIn('n_mohamed'); get().markNoteThreadRead(id, 'n:n_mohamed')
    get().sweepDeadlines()
    const firstUnread = noteHasUnseen(note(), new Set(['n:n_mohamed']))
    get().markNoteThreadRead(id, 'n:n_mohamed')
    get().signIn('n_hossam'); get().editNotification(id, { targetDate: '2000-01-02' })
    return { firstUnread, status: note().recipients![0].status, alerts: note().recipients![0].thread.filter((e) => e.text === 'deadline-open').length, unread: noteHasUnseen(note(), new Set(['n:n_mohamed'])) }
  })
  expect(result).toEqual({ firstUnread: true, status: 'pending', alerts: 2, unread: true })
})

test('new sender events record the current authorized host while retaining the original sender identity', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { useStore } = await import('/src/store/index.ts')
    const get = () => useStore.getState()
    const role = get().virtuals.find((virtual) => virtual.entityId === 'e_nestle' && virtual.positionName === 'CEO')!
    // Two natural persons are authorized hosts of the same organization identity.
    useStore.setState({ virtuals: get().virtuals.map((virtual) => virtual.id === role.id ? { ...virtual, links: [
      ...(virtual.links ?? []), { normalId: 'n_mohamed', status: 'active' as const, connectedAt: new Date().toISOString() },
    ] } : virtual) })
    get().setActive({ kind: 'virtual', virtualId: role.id })
    get().createNotification({ kind: 'task', to: [{ kind: 'normal', normalId: 'n_sara' }], subject: 'Shared role', body: 'Original', targetDate: '2099-12-31' })
    const id = get().notifications[0].id
    const note = () => get().notifications.find((notification) => notification.id === id)!
    const originalSender = { ...note().from }
    // The second host acts through the unified inbox while their personal identity is active.
    get().signIn('n_mohamed')
    get().editNotification(id, { subject: 'Updated by the second host' })
    get().freezeNotification(id)
    get().unfreezeNotification(id)
    get().messageAllRecipients(id, 'Broadcast by the second host')
    get().postNoteMessage(id, 'n:n_sara', 'Private reply by the second host', undefined, note().from)
    get().cancelNotification(id)
    return { roleId: role.id, originalSender, preservedSender: note().from, events: note().recipients![0].thread.map((entry) => ({ text: entry.text, by: entry.by })) }
  })
  expect(result.originalSender).toEqual({ kind: 'virtual', virtualId: result.roleId, hostNormalId: 'n_hossam' })
  expect(result.preservedSender).toEqual(result.originalSender)
  expect(result.events.map((event) => event.text)).toEqual(['edited', 'frozen', 'unfrozen', 'Broadcast by the second host', 'Private reply by the second host', 'cancelled'])
  for (const event of result.events) expect(event.by, event.text).toEqual({ kind: 'virtual', virtualId: result.roleId, hostNormalId: 'n_mohamed' })
})
