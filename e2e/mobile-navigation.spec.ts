import { test, expect, type Page } from '@playwright/test'

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

async function bindStore(page: Page) {
  await page.evaluate(async () => {
    const module = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/store/index.ts')).at(-1) ?? '/src/store/index.ts'
    ;(window as any).mobileNavigationStore = (await import(module)).useStore
  })
}

async function go(page: Page, route: string) {
  await page.evaluate(route => { location.hash = '#' + route }, route)
  await expect(page.locator('main')).toHaveAttribute('data-route', route)
}

async function fits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
}

async function mailboxes(page: Page) {
  await page.getByRole('button', { name: 'Choose mailbox', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: 'Mailboxes', exact: true })
  await expect(sheet).toBeVisible()
  return sheet
}

async function chooseBox(page: Page, name: string) {
  const sheet = await mailboxes(page)
  await sheet.getByRole('button', { name: new RegExp('^' + name + '(?:\\s|$)') }).click()
  await expect(sheet).toHaveCount(0)
  await expect(page.locator('.classic-mail-mobile-folder-title')).toHaveText(name)
}

async function seedStatements(page: Page) {
  await page.evaluate(() => {
    const store = (window as any).mobileNavigationStore
    const me = { kind: 'normal', normalId: 'n_hossam' }, other = { kind: 'normal', normalId: 'n_sara' }
    const note = (id: string, subject: string, status: string, sent = false, frozen = false) => ({
      id, kind: 'task', from: sent ? me : other, to: [sent ? other : me], subject, body: 'Please review the mobile project.',
      createdAt: '2026-06-03T10:00:00Z', targetDate: '2099-12-31', targetVenue: 'Cairo office', needsResponse: true,
      status, frozen, history: [], recipients: [{ ref: sent ? other : me, status, thread: [] }],
    })
    store.setState({ notifications: [
      note('mobile-note-pending', 'Received task', 'pending'),
      note('mobile-note-sent', 'Sent request', 'pending', true),
      note('mobile-note-accepted', 'Accepted request', 'accepted'),
      note('mobile-note-rejected', 'Rejected request', 'rejected'),
      note('mobile-note-closed', 'Closed request', 'closed'),
      note('mobile-note-frozen', 'Frozen request', 'pending', false, true),
    ], vacancies: [] })
  })
}

test.beforeEach(async ({ page }) => {
  // Every API is isolated before startup: these records never reach a shared workspace.
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    return route.fulfill({ status: path === '/api/state' ? 404 : 200, json: path === '/api/presence' ? { now: Date.now(), people: {} } : path === '/api/egypt-news' ? { items: [] } : {} })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor()
  await bindStore(page)
  await page.evaluate(() => {
    const store = (window as any).mobileNavigationStore
    store.getState().signIn('n_hossam')
    const me = { kind: 'normal', normalId: 'n_hossam' }, other = { kind: 'normal', normalId: 'n_sara' }
    const message = (id: string, subject: string, overrides = {}) => ({
      id, threadId: id, from: other, to: [me], subject, body: 'Project launch discussion and logistics.',
      createdAt: '2026-06-03T10:00:00Z', readBy: [], savedBy: [], ...overrides,
    })
    const state = store.getState(), sara = state.normals.find((person: any) => person.id === 'n_sara')
    store.setState({
      active: me, quickAccessByNormal: {}, notifications: [], contactRequests: [], linkRequests: [], follows: [], followHistory: [], posts: [],
      inboxScopeByNormal: { ...state.inboxScopeByNormal, n_hossam: 'active' },
      newsFeedByNormal: { ...state.newsFeedByNormal, n_hossam: { enabled: false, scope: 'all' } },
      normals: [...state.normals, { ...sara, id: 'qa-mobile-follow', fullName: 'QA Follow Contact', searchName: 'QA Follow Contact', internalCode: 'QAMOBILEFOLLOW', followMe: true }],
      messages: [
        message('mobile-inbox', 'Meeting details', { starredBy: ['n:n_hossam'] }),
        message('mobile-read', 'Travel update', { createdAt: '2026-06-02T10:00:00Z', readBy: ['n:n_hossam'], body: 'Hotel booking confirmation.' }),
        message('mobile-sent', 'Budget sent', { from: me, to: [other], readBy: ['n:n_hossam'] }),
        message('mobile-scheduled', 'Next meeting', { from: me, to: [other], scheduledAt: '2099-12-31T10:00:00Z' }),
        message('mobile-trash', 'Old planning', { deletedBy: ['n:n_hossam'] }),
        message('mobile-labeled', 'Project reference', { labelIds: ['mobile-projects'] }),
      ],
      drafts: [{ id: 'mobile-draft', owner: me, to: [other], subject: 'Draft proposal', body: 'Draft proposal details.', updatedAt: '2026-06-03T10:00:00Z' }],
      labels: [{ id: 'mobile-projects', ownerNormalId: 'n_hossam', name: 'Projects' }],
    })
  })
  await go(page, '/home')
})

test('mobile activity belongs only to Home while desktop retains it on every workspace page', async ({ page }) => {
  await expect(page.locator('.classic-activity')).toBeVisible()
  await page.locator('.classic-activity').getByRole('button', { name: /Calendar/ }).click()
  await expect(page.getByRole('dialog', { name: 'Calendar', exact: true })).toBeVisible()
  // Navigating from an open activity sheet also closes the now-hidden activity view.
  await go(page, '/messages')
  await expect(page.getByRole('dialog', { name: 'Calendar', exact: true })).toHaveCount(0)
  for (const route of ['/messages', '/notifications', '/tools', '/settings', '/directory']) {
    await go(page, route)
    await expect(page.locator('.classic-activity')).toBeHidden()
    await fits(page)
  }
  await go(page, '/home')
  await expect(page.locator('.classic-activity')).toBeVisible()
  await page.setViewportSize({ width: 1440, height: 900 })
  for (const route of ['/messages', '/notifications', '/tools', '/settings']) {
    await go(page, route)
    await expect(page.locator('.classic-activity')).toBeVisible()
  }
})

test('Home uses each person’s saved shortcuts in order, preserves unavailable choices and exposes extras only on demand', async ({ page }) => {
  const shortcuts = page.getByTestId('home-quick-access')
  await expect(shortcuts).toHaveCount(0)
  await expect(page.locator('.cw-home-heading')).toBeHidden()
  await page.evaluate(() => (window as any).mobileNavigationStore.getState().setQuickAccess(['wallet', 'directory']))
  await expect(shortcuts).toBeVisible()
  expect(await shortcuts.locator('[data-shortcut-id]').evaluateAll(items => items.map(item => item.getAttribute('data-shortcut-id')))).toEqual(['wallet', 'directory'])
  await page.reload({ waitUntil: 'domcontentloaded' })
  await bindStore(page)
  expect(await shortcuts.locator('[data-shortcut-id]').evaluateAll(items => items.map(item => item.getAttribute('data-shortcut-id')))).toEqual(['wallet', 'directory'])
  const saved = ['create-vacancy', 'directory', 'wallet', 'note-store', 'organizations', 'find-vacancy']
  await page.evaluate(ids => (window as any).mobileNavigationStore.getState().setQuickAccess(ids), saved)
  await expect(shortcuts.locator('[data-shortcut-id="create-vacancy"]')).toBeDisabled()
  await expect(shortcuts.locator('[data-shortcut-id="create-vacancy"]')).toHaveAttribute('title', 'Not available in this workspace')
  expect(await shortcuts.locator('[data-shortcut-id]').evaluateAll(items => items.map(item => item.getAttribute('data-shortcut-id')))).toEqual(saved.slice(0, 3))
  await shortcuts.getByRole('button', { name: 'All shortcuts (6)', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: 'Your shortcuts', exact: true })
  expect(await sheet.locator('[data-shortcut-id]').evaluateAll(items => items.map(item => item.getAttribute('data-shortcut-id')))).toEqual(saved)
  await expect(sheet.locator('[data-shortcut-id="create-vacancy"]')).toBeDisabled()
  await sheet.locator('[data-shortcut-id="note-store"]').click()
  await expect(page.locator('main')).toHaveAttribute('data-route', '/settings/note-store')
  await expect(page.getByRole('dialog', { name: 'Your shortcuts', exact: true })).toHaveCount(0)
  await go(page, '/home')
  await page.evaluate(() => (window as any).mobileNavigationStore.getState().signIn('n_sara'))
  await expect(shortcuts).toHaveCount(0)
  await page.evaluate(() => (window as any).mobileNavigationStore.getState().setQuickAccess(['personal-account']))
  expect(await shortcuts.locator('[data-shortcut-id]').evaluateAll(items => items.map(item => item.getAttribute('data-shortcut-id')))).toEqual(['personal-account'])
  await page.evaluate(() => (window as any).mobileNavigationStore.getState().signIn('n_hossam'))
  expect(await page.evaluate(() => (window as any).mobileNavigationStore.getState().selectedQuickAccess())).toEqual(saved)
  await expect(shortcuts.getByRole('button', { name: 'All shortcuts (6)', exact: true })).toBeVisible()
  await page.evaluate(() => (window as any).mobileNavigationStore.getState().setQuickAccess([]))
  await expect(shortcuts).toHaveCount(0)
  await fits(page)
})

test('Follow people shares the feed heading instead of consuming a separate mobile row', async ({ page }) => {
  const heading = page.locator('.cw-home-network-heading')
  const follow = heading.getByRole('button', { name: 'Find people to follow', exact: true })
  await expect(follow).toBeVisible()
  const headingBox = await heading.getByRole('heading', { name: 'Your network', exact: true }).boundingBox()
  const buttonBox = await follow.boundingBox()
  expect(Math.abs(headingBox!.y + headingBox!.height / 2 - buttonBox!.y - buttonBox!.height / 2)).toBeLessThan(12)
  expect((await page.locator('.cw-feed-compose').boundingBox())!.y).toBeLessThan(260)
  await follow.click()
  const sheet = page.getByRole('dialog', { name: 'Follow people', exact: true })
  await sheet.getByPlaceholder('Search by name…', { exact: true }).fill('QA Follow Contact')
  await sheet.getByRole('button', { name: 'Follow', exact: true }).click()
  await expect(sheet.getByRole('button', { name: 'Following', exact: true })).toBeVisible()
  expect(await page.evaluate(() => (window as any).mobileNavigationStore.getState().follows.some((item: any) => item.followerNormalId === 'n_hossam' && item.followeeNormalId === 'qa-mobile-follow'))).toBe(true)
  await sheet.getByRole('button', { name: 'Close', exact: true }).click()
  await fits(page)
})

test('compact Messages starts with the list and switches all six mailboxes without a persistent folder or label panel', async ({ page }, testInfo) => {
  await go(page, '/messages')
  await expect(page.locator('.classic-communication-heading')).toBeHidden()
  await expect(page.locator('.classic-mail-sidebar')).toBeHidden()
  await expect(page.locator('.classic-mail-section-heading')).toBeHidden()
  await expect(page.locator('.classic-mail-row')).toHaveCount(2)
  expect((await page.locator('.classic-mail-row').first().boundingBox())!.y).toBeLessThan(240)
  await page.screenshot({ path: testInfo.outputPath('mobile-messages.png') })
  const boxes = [
    ['Sent', 'Budget sent'], ['Starred', 'Meeting details'], ['Scheduled', 'Next meeting'],
    ['Drafts', 'Draft proposal'], ['Trash', 'Old planning'], ['Inbox', 'Meeting details'],
  ]
  for (const [box, subject] of boxes) {
    await chooseBox(page, box)
    await expect(page.locator('.classic-mail-list')).toContainText(subject)
    await fits(page)
  }
  await page.getByRole('button', { name: 'New Message', exact: true }).click()
  await expect(page.locator('.classic-mail-compose-dialog')).toBeVisible()
  await page.locator('.classic-mail-compose-dialog').getByRole('textbox', { name: /Subject/ }).fill('A mobile draft')
  await page.locator('.classic-mail-compose-dialog').getByRole('button', { name: /Save draft/ }).click()
  await expect(page.locator('.classic-mail-compose-dialog')).toHaveCount(0)
  await chooseBox(page, 'Drafts')
  await expect(page.locator('.classic-mail-list')).toContainText('A mobile draft')
})

test('labels stay inside the mailbox sheet and retain create, rename, select and delete behavior', async ({ page }) => {
  await go(page, '/messages')
  let sheet = await mailboxes(page)
  await expect(sheet.getByRole('button', { name: /^Projects/ })).toBeHidden()
  await sheet.locator('.classic-mail-labels > summary').click()
  await sheet.getByRole('button', { name: /^Projects/ }).click()
  await expect(page.locator('.classic-mail-list')).toContainText('Project reference')
  await expect(page.locator('.classic-mail-mobile-folder-title')).toHaveText('Projects')
  sheet = await mailboxes(page)
  await sheet.locator('.classic-mail-labels > summary').click()
  await sheet.getByRole('button', { name: 'New label', exact: true }).click()
  const labelForm = page.locator('form').filter({ has: page.getByRole('textbox', { name: 'Label name', exact: false }) })
  await labelForm.getByRole('textbox', { name: 'Label name', exact: false }).fill('Mobile review')
  await labelForm.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(sheet.getByRole('button', { name: 'Mobile review', exact: true })).toBeVisible()
  await sheet.getByRole('button', { name: 'Rename Mobile review', exact: true }).click()
  await labelForm.getByRole('textbox', { name: 'Label name', exact: false }).fill('Mobile approved')
  await labelForm.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(sheet.getByRole('button', { name: 'Mobile approved', exact: true })).toBeVisible()
  await sheet.getByRole('button', { name: 'Delete label Mobile approved', exact: true }).click()
  await expect(sheet.getByRole('button', { name: 'Mobile approved', exact: true })).toHaveCount(0)
  await sheet.getByRole('button', { name: 'Delete label Projects', exact: true }).click()
  await sheet.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.locator('.classic-mail-mobile-folder-title')).toHaveText('Inbox')
  await expect(page.locator('.classic-mail-list')).toContainText('Project reference')
  await fits(page)
})

test('compact search and filter sheet keep unread, advanced fields and independent clearing usable', async ({ page }) => {
  await go(page, '/messages')
  const search = page.getByRole('textbox', { name: 'Search by subject…', exact: true })
  await search.fill('Travel')
  await expect(page.locator('.classic-mail-row')).toHaveCount(1)
  await page.getByRole('button', { name: 'Message filters', exact: true }).click()
  const filters = page.getByRole('dialog', { name: 'Message filters', exact: true })
  await filters.getByRole('switch', { name: 'Show unread messages only', exact: true }).click()
  await filters.getByRole('button', { name: /^Show results/ }).click()
  await expect(page.locator('.classic-mail-row')).toHaveCount(0)
  await page.getByRole('button', { name: 'Clear message filters', exact: true }).click()
  await expect(search).toHaveValue('Travel')
  await expect(page.locator('.classic-mail-row')).toHaveCount(1)
  await page.getByRole('button', { name: 'Clear subject search', exact: true }).click()
  await expect(page.locator('.classic-mail-row')).toHaveCount(2)
  await page.getByRole('button', { name: 'Message filters', exact: true }).click()
  await filters.getByRole('textbox', { name: 'From', exact: true }).fill('Sara')
  await filters.getByRole('textbox', { name: 'Subject', exact: true }).fill('Meeting')
  await filters.getByRole('textbox', { name: 'Has the words', exact: true }).fill('launch')
  await filters.getByLabel('From date', { exact: true }).fill('2026-06-03')
  await filters.getByLabel('To date', { exact: true }).fill('2026-06-03')
  await filters.getByRole('button', { name: /^Show results/ }).click()
  await expect(page.locator('.classic-mail-row')).toHaveCount(1)
  await expect(page.locator('.classic-mail-list')).toContainText('Meeting details')
  await page.getByRole('button', { name: 'Message filters', exact: true }).click()
  await expect(filters.getByRole('textbox', { name: 'Has the words', exact: true })).toHaveValue('launch')
  await filters.getByRole('button', { name: 'Clear filters', exact: true }).click()
  await filters.getByRole('button', { name: /^Show results/ }).click()
  await expect(page.locator('.classic-mail-row')).toHaveCount(2)
  await fits(page)
})

test('Statements share compact mailbox switching, retain filters and open threads and Tools', async ({ page }, testInfo) => {
  await seedStatements(page)
  await go(page, '/notifications')
  await expect(page.locator('.classic-note-folders')).toBeHidden()
  await expect(page.locator('.classic-activity')).toBeHidden()
  await expect(page.locator('.classic-note-card')).toHaveCount(5)
  expect((await page.locator('.classic-note-card').first().boundingBox())!.y).toBeLessThan(240)
  await page.screenshot({ path: testInfo.outputPath('mobile-statements.png') })
  const boxes = [
    ['Sent', 'Sent request', 1], ['Received', 'Received task', 5], ['Pending', 'Received task', 3],
    ['Accepted', 'Accepted request', 1], ['Rejected', 'Rejected request', 1],
    ['Closed', 'Closed request', 1], ['Freeze', 'Frozen request', 1], ['Inbox', 'Received task', 5],
  ] as const
  for (const [box, subject, count] of boxes) {
    await chooseBox(page, box)
    await expect(page.locator('.classic-note-card')).toHaveCount(count)
    await expect(page.locator('.classic-note-list')).toContainText(subject)
    await fits(page)
  }
  await chooseBox(page, 'Vacancy Log')
  await expect(page.locator('.classic-note-vacancy-log')).toBeVisible()
  await fits(page)
  await chooseBox(page, 'Inbox')
  const search = page.getByRole('textbox', { name: 'Search by subject…', exact: true })
  await search.fill('request')
  await expect(page.locator('.classic-note-card')).toHaveCount(4)
  await page.getByRole('button', { name: 'Advanced search', exact: true }).click()
  const filters = page.getByRole('dialog', { name: 'Advanced search', exact: true })
  await filters.getByRole('combobox', { name: 'Tool', exact: true }).selectOption('notification')
  await filters.getByRole('combobox', { name: 'Tool type', exact: true }).selectOption('kind:task')
  await filters.getByRole('textbox', { name: 'From', exact: true }).fill('Sara')
  await filters.getByRole('textbox', { name: 'Subject', exact: true }).fill('Accepted')
  await filters.getByRole('textbox', { name: 'Target venue', exact: true }).fill('Cairo')
  await filters.getByLabel('Target date', { exact: true }).fill('2099-12-31')
  await filters.getByLabel('From date', { exact: true }).fill('2099-12-31')
  await filters.getByLabel('To date', { exact: true }).fill('2099-12-31')
  await filters.getByRole('button', { name: 'Search', exact: true }).click()
  await expect(page.locator('.classic-note-card')).toHaveCount(1)
  await expect(page.locator('.classic-note-card')).toContainText('Accepted request')
  await page.getByRole('button', { name: 'Clear statement filters', exact: true }).click()
  await expect(search).toHaveValue('request')
  await expect(page.locator('.classic-note-card')).toHaveCount(4)
  await page.getByRole('button', { name: 'Clear statement search', exact: true }).click()
  await expect(page.locator('.classic-note-card')).toHaveCount(5)
  await page.locator('.classic-note-card').filter({ hasText: 'Received task' }).click()
  const thread = page.locator('.classic-note-thread-dialog')
  await expect(thread).toBeVisible()
  await expect(thread).toContainText('Received task')
  await fits(page)
  await thread.getByRole('button', { name: 'Close', exact: true }).and(thread.locator('[aria-label="Close"]')).click()
  await page.getByRole('button', { name: 'Create statement in Tools', exact: true }).click()
  await expect(page.locator('main')).toHaveAttribute('data-route', '/tools')
  await expect(page.getByRole('button', { name: /^Notification(?:\s|$)/ }).first()).toBeVisible()
})

for (const lang of ['en', 'ar']) test('320px ' + lang + ' dark layouts fit Messages, Statements, mailbox/filter sheets, Home shortcuts and follow action', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.evaluate(async lang => {
    const i18nModule = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/i18n/index.ts')).at(-1) ?? '/src/i18n/index.ts'
    const { useI18n } = await import(i18nModule), { useTheme } = await import('/src/theme.ts')
    useI18n.getState().setLang(lang); useTheme.getState().setTheme('dark')
    ;(window as any).mobileNavigationStore.getState().setQuickAccess(['wallet', 'create-vacancy', 'directory', 'note-store', 'personal-account', 'organizations'])
  }, lang)
  await fits(page)
  await page.screenshot({ path: testInfo.outputPath('home-' + lang + '-320.png') })
  await page.getByTestId('home-quick-access').getByRole('button', { name: lang === 'ar' ? 'كل الاختصارات (6)' : 'All shortcuts (6)', exact: true }).click()
  await fits(page)
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
  await go(page, '/messages')
  await expect(page.locator('.classic-mail-row')).toHaveCount(2)
  expect((await page.locator('.classic-mail-row').first().boundingBox())!.y).toBeLessThan(280)
  await fits(page)
  await page.screenshot({ path: testInfo.outputPath('messages-' + lang + '-320.png') })
  await page.locator('.classic-mail-mailbox-switch').click()
  await expect(page.locator('.classic-mail-mailboxes-dialog')).toBeVisible()
  await page.locator('.classic-mail-mailboxes-dialog .classic-mail-labels > summary').click()
  await fits(page)
  await page.screenshot({ path: testInfo.outputPath('mailboxes-' + lang + '-320.png') })
  await page.locator('.classic-mail-mailboxes-dialog').getByRole('button', { name: 'Close', exact: true }).click()
  await page.locator('.classic-mail-mobile-filter').click()
  await expect(page.locator('.classic-mail-filters-dialog')).toBeVisible()
  await fits(page)
  await page.screenshot({ path: testInfo.outputPath('filters-' + lang + '-320.png') })
  await page.locator('.classic-mail-filters-dialog').getByRole('button', { name: 'Close', exact: true }).click()
  await seedStatements(page)
  await go(page, '/notifications')
  await expect(page.locator('.classic-note-card')).toHaveCount(5)
  expect((await page.locator('.classic-note-card').first().boundingBox())!.y).toBeLessThan(280)
  await fits(page)
  await page.screenshot({ path: testInfo.outputPath('statements-' + lang + '-320.png') })
  await page.locator('.classic-mail-mailbox-switch').click()
  await expect(page.locator('.classic-mail-mailboxes-dialog .classic-mail-folder')).toHaveCount(9)
  await fits(page)
  await page.screenshot({ path: testInfo.outputPath('statement-mailboxes-' + lang + '-320.png') })
  await page.locator('.classic-mail-mailboxes-dialog').getByRole('button', { name: 'Close', exact: true }).click()
  await page.locator('.classic-mail-mobile-filter').click()
  await expect(page.locator('.classic-note-search-dialog')).toBeVisible()
  await fits(page)
  await page.screenshot({ path: testInfo.outputPath('statement-filters-' + lang + '-320.png') })
})
