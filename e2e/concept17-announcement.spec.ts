import { test, expect, type Page } from '@playwright/test'

async function bindStore(page: Page) {
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/store/index.ts')).at(-1) ?? '/src/store/index.ts'
    const { useStore } = await import(url)
    ;(window as any).announcement17Store = useStore
  })
}

test.beforeEach(async ({ page }) => {
  // Nothing in this suite reaches shared data, presence, messages or external services.
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    return route.fulfill({ status: path === '/api/state' ? 404 : 200, json: path === '/api/presence' ? { now: Date.now(), people: {} } : path === '/api/egypt-news' ? { items: [] } : {} })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor()
  await bindStore(page)
  await page.evaluate(() => {
    const store = (window as any).announcement17Store
    store.getState().signIn('n_hossam')
    const state = store.getState(), person = state.normals.find((item: any) => item.id === 'n_hossam')
    const full = { create: true, change: true, display: true, delete: true }
    const alpha = { ...person, id: 'an-alpha', fullName: 'Alpha Tester', firstName: 'Alpha', surname: 'Tester', internalCode: 'Alpha.Tester@IDGate.30000000000001' }
    const beta = { ...alpha, id: 'an-beta', fullName: 'Beta Tester', firstName: 'Beta', internalCode: 'Beta.Tester@IDGate.30000000000002' }
    const outside = { ...alpha, id: 'an-outside', fullName: 'Outside Tester', firstName: 'Outside', internalCode: 'Outside.Tester@IDGate.30000000000003' }
    const template = state.virtuals.find((item: any) => item.entityId === 'e_nestle' && item.positionName === 'CEO')
    const role = { ...template, id: 'an-sender', entityClass: 'com-admin', profileIds: ['an-profile'], positionName: 'Communications Lead', linkedNormalId: 'n_hossam', status: 'active', links: [{ normalId: 'n_hossam', status: 'active' }], validity: undefined, delegation: undefined, delegations: undefined, structure: { corporate: 'an-root' } }
    const recipient = { ...role, id: 'an-target', positionName: 'Recipient Virtual', linkedNormalId: 'an-beta', links: [{ normalId: 'an-beta', status: 'active' }], structure: { corporate: 'an-child' } }
    const ref = (id: string) => ({ kind: 'normal', normalId: id })
    store.setState({ normals: [person, alpha, beta, outside], virtuals: [role, recipient], active: { kind: 'virtual', virtualId: role.id }, messages: [], notifications: [],
      profiles: [{ id: 'an-profile', entityId: role.entityId, name: 'Announcement QA', permissions: Object.fromEntries(['tool.announcement', 'msg.send', 'msg.reply', 'msg.replyAll', 'msg.forward'].map(key => [key, full])) }],
      contactRequests: ['an-alpha', 'an-beta'].map((id, index) => ({ id: 'an-contact-' + index, status: 'accepted', from: { kind: 'virtual', virtualId: role.id }, to: ref(id), createdAt: new Date().toISOString() })),
      groups: [{ id: 'an-group', entityId: role.entityId, ownerVirtualId: role.id, name: 'Announcement Group', explicitNormalIds: ['an-alpha', 'an-outside'], explicitMemberIds: [recipient.id] }],
      structures: [{ id: 'an-root', entityId: role.entityId, kind: 'corporate', name: 'Announcement Root' }, { id: 'an-child', entityId: role.entityId, kind: 'corporate', parentId: 'an-root', name: 'Announcement Child' }],
    })
    ;(window as any).announcementRole = role
    ;(window as any).announcementInput = { type: 'statement', description: 'A private official announcement', to: [ref('an-alpha')], groupIds: [] }
    location.hash = '#/tools/announcement'
  })
  await expect(page.getByRole('heading', { name: 'Announcement', exact: true })).toBeVisible()
})

async function chooseRecipient(page: Page, query: string, name: RegExp | string, lang = 'en') {
  const search = page.getByRole('combobox', { name: lang === 'en' ? /^To/ : /^إلى/ })
  await search.fill(query)
  await page.getByRole('option', { name }).click()
}

async function fillAnnouncement(page: Page, lang = 'en') {
  await page.getByRole('combobox', { name: lang === 'en' ? 'Type' : 'النوع', exact: true }).selectOption('statement')
  await chooseRecipient(page, 'Alpha', /Alpha Tester/, lang)
  await page.getByRole('textbox', { name: lang === 'en' ? 'Description' : 'الوصف', exact: true }).fill('A private official announcement')
}

test('only active linked Com. Admin. roles with explicit Announcement permission can send', async ({ page }) => {
  const result = await page.evaluate(() => {
    const store = (window as any).announcement17Store, get = () => store.getState(), role = (window as any).announcementRole, input = (window as any).announcementInput
    const initialProfiles = get().profiles, initialEntities = get().entities
    const send = () => get().sendAnnouncement(input)
    store.setState({ active: { kind: 'normal', normalId: 'n_hossam' } }); const personal = send()
    store.setState({ active: { kind: 'virtual', virtualId: role.id }, virtuals: get().virtuals.map((v: any) => v.id === role.id ? { ...role, entityClass: 'org-admin' } : v) }); const wrongClass = send()
    store.setState({ virtuals: get().virtuals.map((v: any) => v.id === role.id ? role : v), profiles: get().profiles.map((p: any) => ({ ...p, permissions: {} })) }); const noPermission = send()
    store.setState({ profiles: initialProfiles, virtuals: get().virtuals.map((v: any) => v.id === role.id ? { ...role, links: [{ normalId: 'n_hossam', status: 'blocked' }] } : v) }); const blockedHost = send()
    store.setState({ virtuals: get().virtuals.map((v: any) => v.id === role.id ? { ...role, status: 'unlinked' } : v) }); const inactiveRole = send()
    store.setState({ virtuals: get().virtuals.map((v: any) => v.id === role.id ? role : v), entities: get().entities.map((e: any) => e.id === role.entityId ? { ...e, status: 'draft' } : e) }); const inactiveEntity = send()
    store.setState({ entities: initialEntities })
    return { rejected: [personal, wrongClass, noPermission, blockedHost, inactiveRole, inactiveEntity], messages: get().messages }
  })
  expect(result.rejected).toEqual(Array(6).fill({ ok: false, error: 'not-authorized' }))
  expect(result.messages).toEqual([])
  await page.evaluate(() => (window as any).announcement17Store.setState({ active: { kind: 'normal', normalId: 'n_hossam' } }))
  await expect(page.getByRole('heading', { name: 'Choose an authorized Com. Admin. account', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Send', exact: true })).toHaveCount(0)
})

test('required fields and recipient scope are validated again by the store', async ({ page }) => {
  await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeDisabled()
  const result = await page.evaluate(() => {
    const state = (window as any).announcement17Store.getState(), input = (window as any).announcementInput
    const invalid = [{ type: '' }, { type: 'other' }, { description: '' }, { description: '   ' }, { description: 'x'.repeat(10001) }].map(patch => state.sendAnnouncement({ ...input, ...patch }))
    const noRecipients = state.sendAnnouncement({ ...input, to: [] })
    const outside = state.sendAnnouncement({ ...input, to: [{ kind: 'normal', normalId: 'an-outside' }] })
    const missing = state.sendAnnouncement({ ...input, to: [{ kind: 'virtual', virtualId: 'missing' }] })
    const forgedGroup = state.sendAnnouncement({ ...input, groupIds: ['missing'] })
    return { invalid, noRecipients, outside, missing, forgedGroup, count: (window as any).announcement17Store.getState().messages.length }
  })
  expect(result.invalid).toEqual(Array(5).fill({ ok: false, error: 'invalid-fields' }))
  expect(result.noRecipients).toEqual({ ok: false, error: 'no-recipients' })
  for (const item of [result.outside, result.missing, result.forgedGroup]) expect(item).toEqual({ ok: false, error: 'invalid-recipients' })
  expect(result.count).toBe(0)
})

test('groups and nodes expand at send time, deduplicate recipients and create separate no-reply envelopes', async ({ page }) => {
  const result = await page.evaluate(() => {
    const store = (window as any).announcement17Store, get = () => store.getState(), input = (window as any).announcementInput
    const sent = get().sendAnnouncement({ ...input, type: 'declaration', groupIds: ['an-group', 'node:an-child'] })
    return { sent, messages: get().messages }
  })
  expect(result.sent).toEqual({ ok: true, count: 3 })
  expect(result.messages.map((m: any) => m.to[0].normalId || m.to[0].virtualId).sort()).toEqual(['an-alpha', 'an-outside', 'an-target'])
  expect(new Set(result.messages.map((m: any) => m.threadId)).size).toBe(3)
  for (const message of result.messages) {
    expect(message.system).toBe(true)
    expect(message.to).toHaveLength(1)
    expect(message.subject).toBe('Announcement · Declaration')
    expect(message.announcementType).toBe('declaration')
    expect(message.cc ?? []).toEqual([])
    expect(message.bcc ?? []).toEqual([])
    expect(message.from).toMatchObject({ kind: 'virtual', virtualId: 'an-sender', hostNormalId: 'n_hossam' })
  }
})

test('selection is rechecked after Directory changes and blocked recipients are excluded', async ({ page }) => {
  await fillAnnouncement(page)
  await page.evaluate(() => (window as any).announcement17Store.setState({ contactRequests: [] }))
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Your Directory changed')
  await expect(page.getByRole('textbox', { name: 'Description', exact: true })).toHaveValue('A private official announcement')
  expect(await page.evaluate(() => (window as any).announcement17Store.getState().messages.length)).toBe(0)
  const result = await page.evaluate(() => {
    const store = (window as any).announcement17Store, get = () => store.getState(), input = (window as any).announcementInput
    store.setState({ virtuals: get().virtuals.map((role: any) => role.id === 'an-target' ? { ...role, links: [{ normalId: 'an-beta', status: 'blocked' }] } : role) })
    const blocked = get().sendAnnouncement({ ...input, to: [], groupIds: ['node:an-child'] })
    store.setState({ groups: get().groups.map((group: any) => ({ ...group, explicitNormalIds: ['an-beta'], explicitMemberIds: [] })) })
    const currentGroup = get().sendAnnouncement({ ...input, to: [], groupIds: ['an-group'] })
    return { blocked, currentGroup, messages: get().messages }
  })
  expect(result.blocked).toEqual({ ok: false, error: 'no-recipients' })
  expect(result.currentGroup).toEqual({ ok: true, count: 1 })
  expect(result.messages[0].to).toEqual([{ kind: 'normal', normalId: 'an-beta' }])
})

test('UI sends durably and recipient cannot reply, reply all or forward the system message', async ({ page }) => {
  await fillAnnouncement(page)
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Announcement sent')
  await expect(page.getByRole('textbox', { name: 'Description', exact: true })).toBeEmpty()
  await page.reload()
  await bindStore(page)
  const saved = await page.evaluate(() => (window as any).announcement17Store.getState().messages)
  expect(saved).toHaveLength(1)
  expect(saved[0].body).toBe('A private official announcement')
  await page.evaluate(() => {
    const store = (window as any).announcement17Store
    store.getState().signIn('an-alpha')
    location.hash = '#/messages'
  })
  await page.getByText('Announcement · Statement', { exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('button', { name: 'Reply', exact: true })).toBeDisabled()
  await expect(dialog.getByRole('button', { name: 'Reply all', exact: true })).toBeDisabled()
  await expect(dialog.getByRole('button', { name: 'Forward', exact: true })).toBeDisabled()
  await expect(dialog).toContainText('A private official announcement')
  await expect(dialog).not.toContainText('Outside Tester')
})

test('device storage failure keeps the draft and rolls back every created envelope before retry', async ({ page }) => {
  await fillAnnouncement(page)
  await page.evaluate(() => {
    const original = Storage.prototype.setItem
    ;(window as any).restoreAnnouncementStorage = () => { Storage.prototype.setItem = original }
    Storage.prototype.setItem = function () { throw new DOMException('Quota exceeded', 'QuotaExceededError') }
  })
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await page.evaluate(() => (window as any).restoreAnnouncementStorage())
  await expect(page.getByRole('alert')).toContainText('Nothing was sent')
  await expect(page.getByRole('textbox', { name: 'Description', exact: true })).toHaveValue('A private official announcement')
  expect(await page.evaluate(() => (window as any).announcement17Store.getState().messages.length)).toBe(0)
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Announcement sent')
  expect(await page.evaluate(() => (window as any).announcement17Store.getState().messages.length)).toBe(1)
})

for (const lang of ['en', 'ar']) test('announcement composer fits 320px mobile in ' + lang, async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 780 })
  if (lang === 'ar') await page.evaluate(async () => {
    const i18nUrl = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/i18n/index.ts')).at(-1) ?? '/src/i18n/index.ts'
    const { useI18n } = await import(i18nUrl); useI18n.getState().setLang('ar')
    const themeUrl = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/theme.ts')).at(-1) ?? '/src/theme.ts'
    const { useTheme } = await import(themeUrl); useTheme.getState().setTheme('dark')
  })
  await fillAnnouncement(page, lang)
  await chooseRecipient(page, 'Announcement Group', /Announcement Group/, lang)
  await chooseRecipient(page, 'Announcement Child', /Announcement Child/, lang)
  await page.getByRole('textbox', { name: lang === 'en' ? 'Description' : 'الوصف', exact: true }).scrollIntoViewIfNeeded()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: info.outputPath('announcement-' + lang + '.png') })
  await page.getByRole('button', { name: lang === 'en' ? 'Send' : 'إرسال', exact: true }).click()
  await expect(page.getByRole('status')).toContainText(lang === 'en' ? '3 accounts received' : 'استلم 3')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('Tools order, Settings destinations, old bookmarks and saved shortcuts retain access after relocation', async ({ page }) => {
  await page.goto('/#/tools')
  await expect(page.getByRole('heading', { name: 'Tools for every role', exact: true })).toBeVisible()
  const labels = await page.locator('.cw-tool-catalog button strong').allTextContents()
  expect(labels.indexOf('Announcement')).toBe(labels.indexOf('Election') + 1)
  await expect(page.getByRole('heading', { name: 'Credentials & Trust', exact: true })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Connected services', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^WhatsApp test/ })).toHaveCount(0)
  await page.getByRole('button', { name: /^Announcement/ }).click()
  await expect(page).toHaveURL(/tools\/announcement/)
  await page.goto('/#/settings')
  await expect(page.getByRole('button', { name: 'Credential Wallet', exact: true })).toBeVisible()
  const buttons = await page.getByRole('button').allTextContents()
  const wallet = buttons.findIndex(label => label.trim() === 'Credential Wallet')
  expect(wallet).toBeGreaterThan(-1)
  expect(buttons[wallet + 1].trim()).toBe('Verify with IDGate')
  await expect(page.getByRole('button', { name: 'Mandate', exact: true })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Connected services', exact: true })).toContainText('WhatsApp test')
  const preferenceBeforeServices = await page.evaluate(() => {
    const preferences = [...document.querySelectorAll('h2')].find(el => el.textContent === 'Preferences')!
    const services = document.querySelector('section[aria-label="Connected services"]')!
    return !!(preferences.compareDocumentPosition(services) & Node.DOCUMENT_POSITION_FOLLOWING)
  })
  expect(preferenceBeforeServices).toBe(true)
  await page.getByRole('button', { name: 'Credential Wallet', exact: true }).click()
  await expect(page).toHaveURL(/settings\/wallet/)
  await page.goto('/#/tools/wallet')
  await expect(page).toHaveURL(/settings\/wallet/)
  await page.goto('/#/tools/verify')
  await expect(page).toHaveURL(/settings\/verify/)
  await page.goto('/#/tools/whatsapp')
  await expect(page).toHaveURL(/settings\/whatsapp/)
  await page.goto('/#/settings/tawkeel')
  await expect(page.getByRole('heading', { name: 'Mandate', exact: true })).toBeVisible()
  const shortcuts = await page.evaluate(async () => {
    const { QUICK_ACCESS_ITEMS, DEFAULT_QUICK_ACCESS_IDS } = await import('/src/data/quickAccess.ts')
    return { defaults: DEFAULT_QUICK_ACCESS_IDS, selected: QUICK_ACCESS_ITEMS.filter((item: any) => ['wallet', 'verify-credential', 'tawkeel'].includes(item.id)).map((item: any) => ({ id: item.id, to: item.to, en: item.en })) }
  })
  expect(shortcuts).toEqual({ defaults: [], selected: [{ id: 'wallet', to: '/settings/wallet', en: 'Credential Wallet' }, { id: 'verify-credential', to: '/settings/verify', en: 'Verify with IDGate' }, { id: 'tawkeel', to: '/settings/tawkeel', en: 'Mandate' }] })
})
