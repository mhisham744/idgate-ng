import { test, expect, type Page } from '@playwright/test'

type Beat = { normalId: string; sessionId: string; sequence: number; open: boolean; idleMs: number; ids: string[] }
async function bind(page: Page, url: string) {
  await page.evaluate(async url => {
    ;(window as any).presence17Store = (await import(url)).useStore
  }, url)
}
async function boot(page: Page, handler?: (beat: Beat) => { status?: number; now?: number; people?: Record<string, any> }) {
  const requests: Beat[] = []
  let storeModule = '/src/store/index.ts'
  page.on('response', response => { if (response.url().includes('/src/store/index.ts')) storeModule = response.url() })
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/presence') {
      const beat = route.request().postDataJSON() as Beat; requests.push(beat)
      const result = handler?.(beat) ?? {}
      return route.fulfill({ status: result.status ?? 200, json: { now: result.now ?? Date.now(), people: result.people ?? {} } })
    }
    return route.fulfill({ status: path === '/api/state' ? 404 : 200, json: path === '/api/egypt-news' ? { items: [] } : {} })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('button', { name: 'Sign in', exact: true }).or(page.locator('main'))).toBeVisible()
  await bind(page, storeModule)
  await page.evaluate(() => (window as any).presence17Store.getState().signIn('n_hossam'))
  await expect.poll(() => requests.some(beat => beat.open && beat.normalId === 'n_hossam')).toBe(true)
  return requests
}
const status = (page: Page) => page.locator('.classic-activity [data-presence]')
async function hide(page: Page, hidden: boolean) {
  await page.evaluate(hidden => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: hidden ? 'hidden' : 'visible' })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
}

test('automatic Active → Busy → Away timing, activity reset and read-only status sheet', async ({ page }) => {
  await page.clock.install()
  const requests = await boot(page)
  await expect(status(page)).toHaveAttribute('data-presence', 'active')
  await page.clock.fastForward(5 * 60_000 + 1000)
  await expect(status(page)).toHaveAttribute('data-presence', 'busy')
  await page.clock.fastForward(5 * 60_000)
  await expect(status(page)).toHaveAttribute('data-presence', 'away')
  expect(requests.some(beat => beat.idleMs >= 300_000)).toBe(true)
  await page.keyboard.press('Shift')
  await expect(status(page)).toHaveAttribute('data-presence', 'active')
  await page.locator('.classic-activity').getByRole('button', { name: /Status/ }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Your status updates automatically')
  for (const label of ['Active', 'Busy', 'Away', 'Closed']) await expect(dialog.getByRole('button', { name: new RegExp('^' + label) })).toBeDisabled()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('idgate.app')!).state.presenceByNormal)).toEqual({ n_hossam: 'active', n_mohamed: 'busy', n_sara: 'away' })
})

test('hidden, offline, resume, person switching and logout produce ordered separate sessions', async ({ page }) => {
  const requests = await boot(page)
  await hide(page, true)
  await expect(status(page)).toHaveAttribute('data-presence', 'closed')
  await expect.poll(() => requests.some(beat => !beat.open)).toBe(true)
  const first = requests.find(beat => beat.open)!
  await hide(page, false)
  await expect(status(page)).toHaveAttribute('data-presence', 'active')
  await expect.poll(() => requests.some(beat => beat.open && beat.sequence > first.sequence)).toBe(true)
  await page.evaluate(() => { Object.defineProperty(navigator, 'onLine', { configurable: true, value: false }); window.dispatchEvent(new Event('offline')) })
  await expect(status(page)).toHaveAttribute('data-presence', 'closed')
  await page.evaluate(() => { Object.defineProperty(navigator, 'onLine', { configurable: true, value: true }); window.dispatchEvent(new Event('online')) })
  await expect(status(page)).toHaveAttribute('data-presence', 'active')
  await page.evaluate(() => (window as any).presence17Store.getState().signIn('n_sara'))
  await expect.poll(() => requests.some(beat => beat.normalId === 'n_sara' && beat.open)).toBe(true)
  const sara = requests.find(beat => beat.normalId === 'n_sara')!
  expect(sara.sessionId).not.toBe(first.sessionId)
  await page.evaluate(() => (window as any).presence17Store.getState().logout())
  await expect.poll(() => requests.some(beat => beat.normalId === 'n_sara' && !beat.open)).toBe(true)
  const sequences = requests.filter(beat => beat.sessionId === first.sessionId).map(beat => beat.sequence)
  expect(new Set(sequences).size).toBe(sequences.length)
  expect([...sequences].sort((a, b) => a - b)).toEqual(sequences)
})

test('unavailable API backs off while local status remains accurate and no snapshot is rewritten', async ({ page }) => {
  await page.clock.install()
  const requests = await boot(page, () => ({ status: 503 }))
  await page.clock.runFor(1000)
  const first = requests.length
  await page.clock.fastForward(25_000)
  expect(requests.length).toBe(first)
  await page.clock.fastForward(6000)
  await expect.poll(() => requests.length).toBeGreaterThan(first)
  await page.clock.runFor(1000)
  const second = requests.length
  await page.clock.fastForward(55_000)
  expect(requests.length).toBe(second)
  await page.clock.fastForward(6000)
  await expect.poll(() => requests.length).toBeGreaterThan(second)
  await expect(status(page)).toHaveAttribute('data-presence', 'active')
  const data = await page.evaluate(() => JSON.parse(localStorage.getItem('idgate.app')!).state)
  expect(data).not.toHaveProperty('presenceSessions')
  expect(data).not.toHaveProperty('people')
})

test('closing one browser session preserves another live session; late close cannot replace a newer resume', async ({ page }) => {
  const sessions = new Map<string, Beat & { at: number; expires: number }>()
  let deferredClose: Beat | undefined
  const server = (beat: Beat) => {
    const now = Date.now(), key = beat.normalId + ':' + beat.sessionId, previous = sessions.get(key)
    if (!previous || previous.sequence < beat.sequence) sessions.set(key, { ...beat, at: now - beat.idleMs, expires: beat.open ? now + 75_000 : now })
    const people: Record<string, any> = {}
    for (const session of sessions.values()) {
      if (session.expires <= now || (session.normalId === beat.normalId && session.sessionId === beat.sessionId) || !beat.ids.includes(session.normalId)) continue
      const before = people[session.normalId] ?? { activeUntil: 0, busyUntil: 0, awayUntil: 0 }
      people[session.normalId] = {
        activeUntil: Math.max(before.activeUntil, Math.min(session.at + 300_000, session.expires)),
        busyUntil: Math.max(before.busyUntil, Math.min(session.at + 600_000, session.expires)),
        awayUntil: Math.max(before.awayUntil, session.expires),
      }
    }
    return { people }
  }
  const firstRequests = await boot(page, beat => { if (!beat.open) deferredClose = beat; return server(beat) })
  const other = await page.context().newPage()
  try {
    const secondRequests = await boot(other, server)
    await expect(status(other)).toHaveAttribute('data-presence', 'active')
    expect(firstRequests[0].sessionId).not.toBe(secondRequests[0].sessionId)
    await hide(page, true)
    await expect.poll(() => !!deferredClose).toBe(true)
    const olderClose = deferredClose!
    await expect(status(other)).toHaveAttribute('data-presence', 'active')
    await hide(page, false)
    await expect.poll(() => firstRequests.some(beat => beat.open && beat.sequence > olderClose.sequence)).toBe(true)
    server(olderClose)
    expect(sessions.get(olderClose.normalId + ':' + olderClose.sessionId)?.open).toBe(true)
    await other.close()
    await expect(status(page)).toHaveAttribute('data-presence', 'active')
  } finally { if (!other.isClosed()) await other.close() }
})

test('Directory and message/tool recipient suggestions show live person status', async ({ page }) => {
  await boot(page, () => {
    const now = Date.now()
    return { people: { n_sara: { activeUntil: now - 1, busyUntil: now + 60_000, awayUntil: now + 75_000 }, n_mohamed: { activeUntil: now + 60_000, busyUntil: now + 60_000, awayUntil: now + 75_000 } } }
  })
  await page.evaluate(() => {
    const store = (window as any).presence17Store, s = store.getState()
    store.setState({ contactRequests: [...s.contactRequests, { id: 'qa17-sara', status: 'accepted', from: { kind: 'normal', normalId: 'n_hossam' }, to: { kind: 'normal', normalId: 'n_sara' }, createdAt: new Date().toISOString() }] })
    location.hash = '#/directory'
  })
  await page.getByRole('button', { name: /^People/ }).click()
  await expect(page.locator('main [data-presence="busy"]').first()).toBeVisible()
  await page.evaluate(() => { location.hash = '#/messages' })
  await page.getByRole('button', { name: /New message/i }).first().click()
  const input = page.getByRole('combobox').first()
  await input.fill('Sara')
  const option = page.getByRole('option').filter({ hasText: 'Sara' }).first()
  await expect(option.locator('[data-presence]')).toHaveAttribute('data-presence', 'busy')
  await option.click()
  await expect(page.locator('.rp-chip [data-presence]').first()).toHaveAttribute('data-presence', 'busy')
  await page.evaluate(() => { location.hash = '#/tools' })
  await page.locator('.cw-tool-item').filter({ hasText: 'Create an official communication' }).click()
  await page.getByRole('combobox').last().fill('Sara')
  await expect(page.getByRole('option').filter({ hasText: 'Sara' }).first().locator('[data-presence]')).toHaveAttribute('data-presence', 'busy')
})

test('post and composer avatars react to presence changes without shared-world writes', async ({ page }) => {
  await page.clock.install()
  const leaseStart = Date.now()
  let serverNow = leaseStart
  // Sara stops heartbeating: querying her again must not renew her fixed lease.
  // Advance the mock server with the fake browser clock, independently of Node time.
  const people = { n_sara: { activeUntil: leaseStart - 1, busyUntil: leaseStart + 2000, awayUntil: leaseStart + 4000 } }
  await boot(page, () => ({ now: serverNow, people }))
  await page.evaluate(() => {
    const store = (window as any).presence17Store
    store.setState({ posts: [{ id: 'qa17-presence-post', author: { kind: 'normal', normalId: 'n_sara' }, body: 'Live post presence', createdAt: new Date().toISOString(), category: 'friend', reactionsBy: {}, comments: [], savedBy: [], audience: ['n:n_hossam'] }] })
    location.hash = '#/home'
  })
  const author = page.locator('.cw-post [data-presence]').first()
  await expect(author).toHaveAttribute('data-presence', 'busy')
  const before = await page.evaluate(() => JSON.stringify((window as any).presence17Store.getState().posts))
  serverNow += 5000
  await page.clock.fastForward(5000)
  await expect(author).toHaveAttribute('data-presence', 'closed')
  await expect(page.locator('.cw-feed-compose [data-presence]')).toHaveAttribute('data-presence', 'active')
  expect(await page.evaluate(() => JSON.stringify((window as any).presence17Store.getState().posts))).toBe(before)
})

test('top bar aggregates every owned account while inbox screens retain their chosen scope; deep links remain private', async ({ page }) => {
  await boot(page)
  await page.evaluate(() => {
    const store = (window as any).presence17Store, s = store.getState()
    const template = s.virtuals.find((v: any) => v.entityId === 'e_nestle')
    const role = { ...template, id: 'qa17-presence-role', positionName: 'Presence QA account', status: 'active', linkedNormalId: 'n_hossam', links: [{ normalId: 'n_hossam', status: 'active' }] }
    const personal = { kind: 'normal', normalId: 'n_hossam' }, virtual = { kind: 'virtual', virtualId: role.id }, sender = { kind: 'normal', normalId: 'n_sara' }
    const note = (id: string, subject: string, to: any) => ({ id, kind: 'task', from: sender, to: [to], subject, body: 'Private requirement 17 duty', needsResponse: true, createdAt: new Date().toISOString(), readBy: [], targetDate: new Date().toISOString().slice(0, 10), recipients: [{ ref: to, status: 'accepted', thread: [] }] })
    store.setState({ virtuals: [...s.virtuals, role], active: personal, inboxScopeByNormal: { n_hossam: 'active' },
      notifications: [note('qa17-personal', 'QA Personal duty', personal), note('qa17-virtual', 'QA Virtual duty', virtual), note('qa17-private', 'QA Other person secret', { kind: 'normal', normalId: 'n_mohamed' })],
      messages: [], contactRequests: [], linkRequests: [] })
    location.hash = '#/'
  })
  const duties = page.locator('.classic-activity').getByRole('button', { name: /Duties/ })
  await expect(duties).toContainText('2')
  await duties.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('QA Personal duty')
  await expect(dialog).toContainText('QA Virtual duty')
  await dialog.getByRole('button').filter({ hasText: 'QA Virtual duty' }).click()
  await expect(page).toHaveURL(/scope=all&note=qa17-virtual/)
  await expect(page.getByRole('dialog').last()).toContainText('QA Virtual duty')
  await page.getByRole('dialog').last().getByLabel('Close', { exact: true }).click()
  await expect(page).not.toHaveURL(/note=/)
  await page.evaluate(() => { location.hash = '#/notifications' })
  await expect(page.locator('.classic-note-list')).toContainText('QA Personal duty')
  await expect(page.locator('.classic-note-list')).not.toContainText('QA Virtual duty')
  await page.evaluate(() => { location.hash = '#/notifications?scope=all&note=qa17-private' })
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('main')).not.toContainText('QA Other person secret')
})

for (const lang of ['en', 'ar']) test('automatic status fits 320px in ' + lang, async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 760 })
  await boot(page)
  if (lang === 'ar') await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map(e => e.name).filter(n => n.includes('/src/i18n/index.ts')).at(-1) ?? '/src/i18n/index.ts'
    ;(await import(url)).useI18n.getState().setLang('ar')
  })
  await page.locator('.classic-activity').getByRole('button').last().click()
  await expect(page.getByRole('dialog')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(await page.getByRole('dialog').evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  await page.screenshot({ path: info.outputPath('automatic-presence-' + lang + '.png') })
})
