import { test, expect, type Page } from '@playwright/test'

async function attach(page: Page) {
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map(item => item.name).filter(name => name.includes('/src/store/index.ts')).at(-1) ?? '/src/store/index.ts'
    ;(window as any).note16 = (await import(url)).useStore
  })
}
test.beforeEach(async ({ page }) => {
  await page.route('**/api/state**', route => route.fulfill({ status: 404, json: {} }))
  await page.route('**/api/egypt-news**', route => route.fulfill({ json: { items: [] } }))
  await page.bringToFront()
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor()
  await attach(page)
  await page.evaluate(() => {
    const store = (window as any).note16, get = () => store.getState()
    get().signIn('n_hossam')
    const role = get().virtuals.find((v: any) => v.entityId === 'e_nestle' && v.positionName === 'CEO')
    const permission = { create: true, change: true, display: true, delete: true }
    store.setState({ notifications: [],
      entities: get().entities.map((e: any) => e.id === role.entityId ? { ...e, status: 'active', communicationAreaId: 'note-area' } : e),
      profiles: [...get().profiles, { id: 'note-profile', entityId: role.entityId, name: 'Note QA', permissions: { 'tool.idgateNote': permission, 'tool.idgateCode': permission } }],
      virtuals: [...get().virtuals.map((v: any) => v.id === role.id ? { ...v, status: 'active', profileIds: ['note-profile'], linkedNormalId: 'n_hossam', links: [{ normalId: 'n_hossam', status: 'active' }] } : v),
        { ...role, id: 'note-recipient', positionName: 'Communications QA', entityClass: 'com-admin', linkedNormalId: 'n_sara', links: [{ normalId: 'n_sara', status: 'active' }], status: 'active', profileIds: ['note-profile'] },
        { ...role, id: 'note-regular', entityClass: 'regular', linkedNormalId: 'n_mohamed', links: [{ normalId: 'n_mohamed', status: 'active' }], status: 'active' },
        { ...role, id: 'note-blocked', entityClass: 'com-admin', linkedNormalId: 'n_mohamed', links: [{ normalId: 'n_mohamed', status: 'blocked' }], status: 'active' }],
    })
    ;(window as any).noteSender = role.id
    get().setActive({ kind: 'virtual', virtualId: role.id })
    location.hash = '#/tools/idgate-note'
  })
  await expect(page.getByTestId('idgate-note-page')).toBeVisible()
})

test('sends to active Com. Admin. accounts and follows task-note accept, reply and closure with persistence', async ({ page }) => {
  await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeDisabled()
  await page.getByLabel('Type', { exact: true }).selectOption('requirements')
  await page.getByLabel('Description', { exact: true }).fill('Please confirm the event arrangements.')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('1 Com. Admin. accounts received this note.')
  await page.getByRole('button', { name: 'View sent notes', exact: true }).click()
  await expect(page.locator('.classic-note-card')).toHaveCount(1)
  await expect(page.locator('.classic-note-card')).toContainText('Requirements')
  const saved = await page.evaluate(() => (window as any).note16.getState().notifications[0])
  expect(saved.kind).toBe('idgate'); expect(saved.idgateType).toBe('requirements')
  expect(saved.needsResponse).toBe(true)
  expect(saved.to).toEqual([{ kind: 'virtual', virtualId: 'note-recipient' }])
  await page.reload(); await attach(page)
  const result = await page.evaluate(() => {
    const store = (window as any).note16, get = () => store.getState(), note = () => get().notifications[0]
    get().signIn('n_sara'); get().setActive({ kind: 'virtual', virtualId: 'note-recipient' })
    get().respondNotification(note().id, 'v:note-recipient', 'accepted')
    get().postNoteMessage(note().id, 'v:note-recipient', 'Arrangements confirmed.', undefined, { kind: 'virtual', virtualId: 'note-recipient' })
    get().respondNotification(note().id, 'v:note-recipient', 'closed')
    return note()
  })
  expect(result.recipients[0].status).toBe('closed')
  expect(result.recipients[0].thread.map((entry: any) => entry.text).filter(Boolean)).toContain('Arrangements confirmed.')
  await page.reload(); await attach(page)
  await page.goto('/#/notifications?folder=closed')
  await expect(page.locator('.classic-note-card')).toHaveCount(1)
  await page.locator('.classic-note-card').click()
  await expect(page.getByRole('dialog').last()).toContainText('Arrangements confirmed.')
})

test('send-time recipient selection ignores a forged To list and rechecks class, links, permission and active organization', async ({ page }) => {
  const result = await page.evaluate(() => {
    const store = (window as any).note16, get = () => store.getState()
    const input = { kind: 'idgate', idgateType: 'notification', subject: 'forged', body: 'Valid note', to: [{ kind: 'normal', normalId: 'n_mohamed' }] }
    const first = get().createNotification(input), recipients = get().notifications[0].to
    store.setState({ virtuals: get().virtuals.map((v: any) => v.id === 'note-recipient' ? { ...v, entityClass: 'regular' } : v) })
    const noComAdmin = get().createNotification(input)
    store.setState({ virtuals: get().virtuals.map((v: any) => v.id === 'note-recipient' ? { ...v, entityClass: 'com-admin' } : v) })
    const sender = get().virtual(get().active.virtualId)
    store.setState({ virtuals: get().virtuals.map((v: any) => v.id === sender.id ? { ...v, links: [{ normalId: 'n_hossam', status: 'blocked' }, { normalId: 'n_sara', status: 'active' }] } : v) })
    const blockedHost = get().createNotification(input)
    store.setState({ virtuals: get().virtuals.map((v: any) => v.id === sender.id ? sender : v), profiles: get().profiles.map((p: any) => p.id === 'note-profile' ? { ...p, permissions: {} } : p) })
    const denied = get().createNotification(input)
    get().setActive({ kind: 'normal', normalId: 'n_hossam' })
    const personal = get().createNotification(input)
    return { first, recipients, noComAdmin, blockedHost, denied, personal, count: get().notifications.length }
  })
  expect(result.first).toBeTruthy(); expect(result.recipients).toEqual([{ kind: 'virtual', virtualId: 'note-recipient' }])
  expect([result.noComAdmin, result.blockedHost, result.denied, result.personal]).toEqual(['', '', '', ''])
  expect(result.count).toBe(1)
})

test('invalid types/descriptions and browser storage failure leave no partial note', async ({ page }) => {
  const result = await page.evaluate(() => {
    const store = (window as any).note16, get = () => store.getState()
    const input = { kind: 'idgate', idgateType: 'complaint', subject: '', body: 'Description', to: [] }
    const invalid = [{ ...input, idgateType: 'bad' }, { ...input, body: ' ' }, { ...input, body: 'a'.repeat(10001) }].map(value => get().createNotification(value))
    const original = Storage.prototype.setItem
    let threw = false
    try { Storage.prototype.setItem = () => { throw new Error('full') }; get().createNotification(input) } catch { threw = true } finally { Storage.prototype.setItem = original }
    return { invalid, threw, count: get().notifications.length }
  })
  expect(result).toEqual({ invalid: ['', '', ''], threw: true, count: 0 })
})

test('IDGate Code appears after the address in Settings, is removed from Tools, and old links remain usable', async ({ page }) => {
  await page.goto('/#/tools')
  await expect(page.locator('.cw-tools-identity')).toHaveCount(0)
  await expect(page.locator('.cw-tool-item').filter({ hasText: 'Publishing Note' })).toHaveCount(0)
  for (const name of ['IDGate Pass', 'IDGate Note', 'Advertising']) await expect(page.locator('.cw-tool-item').filter({ hasText: name })).toContainText('Open tool')
  await page.goto('/#/settings')
  await expect(page.getByTestId('settings-idgate-code').locator('svg').first()).toBeVisible()
  expect(await page.locator('.cw-settings-account').evaluate(section => {
    const identity = section.querySelector('.cw-settings-identity')!, code = section.querySelector('[data-testid="settings-idgate-code"]')!, menu = section.querySelector('.cw-settings-menu')!
    return !!(identity.compareDocumentPosition(code) & Node.DOCUMENT_POSITION_FOLLOWING) && !!(code.compareDocumentPosition(menu) & Node.DOCUMENT_POSITION_FOLLOWING)
  })).toBe(true)
  await page.goto('/#/tools/idgate')
  await expect(page.locator('main')).toHaveAttribute('data-route', '/settings/idgate')
})

for (const lang of ['en', 'ar']) test('phone note and identity screens fit at 320px in ' + lang, async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 })
  await page.evaluate(async language => {
    const { useI18n } = await import('/src/i18n/index.ts')
    useI18n.setState({ lang: language, ui: language })
    const { useTheme } = await import('/src/theme.ts')
    useTheme.setState({ theme: language === 'ar' ? 'dark' : 'light' })
  }, lang)
  for (const path of ['/tools/idgate-note', '/settings', '/tools']) {
    await page.goto('/#' + path)
    await expect(page.locator('main')).toHaveAttribute('data-route', path)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
})
