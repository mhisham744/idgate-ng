import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => {
 await page.route('**/api/state**', route => route.fulfill({ status: 404, json: {} }))
 await page.route('**/api/egypt-news**', route => route.fulfill({ json: { items: [] } }))
 await page.goto('/', { waitUntil: 'domcontentloaded' })
 await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor()
 await page.evaluate(async () => {
  const url = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/store/index.ts')).at(-1) ?? '/src/store/index.ts'
  const { useStore } = await import(url)
  ;(window as any).authorizationStore = useStore
  useStore.getState().signIn('n_hossam')
  const original = useStore.getState().entities.find((entity: any) => entity.id === 'e_nestle')
  useStore.setState({ entities: [...useStore.getState().entities, { ...original, id: 'qa-authorization', status: 'draft', adminNormalId: 'n_hossam', commercialName: 'Authorization QA' }] })
 })
})

test('authorization hierarchy contains requested ordered actions and inheritance honors explicit denials without escalating CRUD', async ({ page }) => {
 const result = await page.evaluate(async () => {
  const { AUTHORIZATION_SECTIONS, AUTHORIZATION_KEYS, profilePermission } = await import('/src/data/authorization.ts')
  const full = { create: true, change: true, display: true, delete: true }
  const display = { create: false, change: false, display: true, delete: false }
  const empty = { create: false, change: false, display: false, delete: false }
  const legacy: any = { permissions: { 'msg.send': display, 'tool.voting': full, 'admin.changeVirtualAccount': display } }
  const explicit = { permissions: { ...legacy.permissions, 'tool.voting.reports': empty } }
  const allDenied = { permissions: { ...legacy.permissions, ...Object.fromEntries(AUTHORIZATION_KEYS.filter((key: string) => key.startsWith('tool.voting.')).map((key: string) => [key, empty])) } }
  return {
   sections: AUTHORIZATION_SECTIONS.map((section: any) => section.label.en),
   home: AUTHORIZATION_SECTIONS[0].items.map((item: any) => item.label.en),
   messages: AUTHORIZATION_SECTIONS[1].items.map((item: any) => item.label.en),
   tools: AUTHORIZATION_SECTIONS[2].items.map((item: any) => ({ name: item.label.en, children: item.children?.map((child: any) => child.label.en) })),
   admin: AUTHORIZATION_SECTIONS[4].items.map((item: any) => item.label.en),
   keysUnique: AUTHORIZATION_KEYS.length === new Set(AUTHORIZATION_KEYS).size,
   schedule: profilePermission(legacy, 'msg.schedule'), display: profilePermission(legacy, 'admin.profile.display'), edit: profilePermission(legacy, 'admin.profile.edit'),
   reports: profilePermission(explicit, 'tool.voting.reports'), clauses: profilePermission(explicit, 'tool.voting.clauses'), parent: profilePermission(allDenied, 'tool.voting'),
  }
 })
 expect(result.sections).toEqual(['Home', 'Messages', 'Tools', 'Settings', 'Administration'])
 expect(result.home).toEqual(['Send New Post', 'Reaction', 'Comment', 'Forward', 'Save', 'Follow'])
 expect(result.messages).toEqual(['Send New Message', 'Reply', 'Reply to All', 'Forward', 'Delete', 'Save', 'Move', 'Schedule send'])
 expect(result.tools.slice(0, 4).map((group: any) => [group.name, group.children.length])).toEqual([['Notification', 7], ['Valuation', 7], ['Voting', 6], ['Election', 5]])
 expect(result.admin).toEqual(['Credential Wallet', 'Verify with IDGate', 'Issue Credential', 'Request to Pay'])
 expect(result.keysUnique).toBe(true)
 expect(result.schedule).toEqual({ create: false, change: false, display: true, delete: false })
 expect(result.display.create).toBe(true); expect(result.edit.create).toBe(false)
 expect(result.reports.create).toBe(false); expect(result.clauses.create).toBe(true); expect(result.parent.create).toBe(false)
})

test('organization draft profile saves the hierarchy, search scopes bulk selection, and unchanged legacy CRUD survives editing', async ({ page }) => {
 await page.evaluate(() => { location.hash = '#/settings/entities/new?draft=qa-authorization&step=3' })
 await page.getByRole('button', { name: 'New profile', exact: true }).click()
 const dialog = page.getByRole('dialog')
 await expect(dialog.locator('section')).toHaveCount(5)
 await page.getByLabel('Profile name').fill('Hiring communications')
 await dialog.getByRole('switch', { name: 'Messages / Move', exact: true }).click()
 await dialog.getByRole('switch', { name: 'Tools / Valuation / Subject', exact: true }).click()
 await dialog.getByLabel('Search authorizations', { exact: true }).fill('Communication Structure')
 await expect(dialog.getByRole('switch')).toHaveCount(3)
 await dialog.getByRole('button', { name: 'Select all Settings', exact: true }).click()
 await dialog.getByLabel('Search authorizations', { exact: true }).fill('')
 await expect(dialog.getByRole('switch', { name: 'Settings / Register an organization / Create Position', exact: true })).toHaveAttribute('aria-checked', 'false')
 await dialog.getByRole('button', { name: 'Create', exact: true }).click()
 const saved = await page.evaluate(() => (window as any).authorizationStore.getState().profiles.find((profile: any) => profile.name === 'Hiring communications'))
 expect(saved.entityId).toBe('qa-authorization')
 expect(saved.permissions['msg.move'].create).toBe(true)
 expect(saved.permissions['tool.valuation.subject'].create).toBe(true)
 expect(saved.permissions['admin.structure.edit'].create).toBe(true)
 expect(saved.permissions['admin.position.create']).toBeUndefined()
 expect(saved.permissions['settings.registerOrganization']).toBeUndefined()
 const legacy = await page.evaluate(() => {
  const store = (window as any).authorizationStore
  const permissions = { 'post.send': { create: false, change: false, display: true, delete: false }, 'note.voting': { create: true, change: false, display: true, delete: false }, 'msg.delete': { create: false, change: false, display: false, delete: false } }
  const id = store.getState().addProfile({ name: 'Legacy readonly', entityId: 'qa-authorization', permissions })
  return { id, permissions }
 })
 await page.getByRole('button').filter({ hasText: 'Legacy readonly' }).click()
 await expect(dialog.getByRole('switch', { name: 'Home / Send New Post', exact: true })).toHaveAttribute('aria-checked', 'true')
 await expect(dialog.getByRole('switch', { name: 'Messages / Delete', exact: true })).toHaveAttribute('aria-checked', 'false')
 await dialog.getByRole('button', { name: 'Save changes', exact: true }).click()
 expect(await page.evaluate(id => (window as any).authorizationStore.getState().profiles.find((profile: any) => profile.id === id).permissions, legacy.id)).toEqual(legacy.permissions)
 await page.reload({ waitUntil: 'domcontentloaded' })
 await page.getByRole('button').filter({ hasText: 'Hiring communications' }).click()
 await expect(page.getByRole('switch', { name: 'Messages / Move', exact: true })).toHaveAttribute('aria-checked', 'true')
})

test('new action permissions control scheduling, moving, assessment subtypes and scoped organization mutations', async ({ page }) => {
 const result = await page.evaluate(() => {
  const store = (window as any).authorizationStore
  const get = () => store.getState()
  const role = get().virtuals.find((role: any) => role.entityId === 'e_nestle' && role.positionName === 'CEO')
  const full = { create: true, change: true, display: true, delete: true }
  const empty = { create: false, change: false, display: false, delete: false }
  const permissions = { 'msg.send': full, 'msg.save': full, 'msg.move': empty, 'msg.schedule': empty, 'tool.valuation': full, 'tool.valuation.event': empty, 'admin.profile.create': full, 'admin.position.create': empty }
  store.setState({ profiles: [...get().profiles, { id: 'qa-limited', entityId: 'e_nestle', name: 'Limited', permissions }], virtuals: get().virtuals.map((item: any) => item.id === role.id ? { ...item, profileIds: ['qa-limited'] } : item), active: { kind: 'virtual', virtualId: role.id }, messages: [], notifications: [], contactRequests: [{ id: 'qa-contact', from: { kind: 'virtual', virtualId: role.id }, to: { kind: 'normal', normalId: 'n_mohamed' }, status: 'accepted', createdAt: new Date().toISOString() }] })
  const to = [{ kind: 'normal', normalId: 'n_mohamed' }]
  get().sendMessage({ to, subject: 'Denied schedule', body: 'test', scheduledAt: '2099-01-01T12:00:00.000Z' })
  const scheduledDenied = get().messages.length === 0
  get().sendMessage({ to, subject: 'Allowed now', body: 'test' })
  const message = get().messages[0]
  const label = get().addLabel('QA label')
  get().moveMessage(message.id, label)
  const moveDenied = !get().messages[0].labelIds?.includes(label)
  const base = { to, subject: 'Test valuation', kind: 'valuation', body: 'test', targetDate: '2099-01-01' }
  get().createNotification({ ...base, evalType: 'event' })
  const eventDenied = get().notifications.length === 0
  get().createNotification({ ...base, evalType: 'subject' })
  const subjectAllowed = get().notifications.length === 1
  const positionDenied = get().addPosition('e_nestle', 'Blocked position') === ''
  const profileAllowed = !!get().addProfile({ entityId: 'e_nestle', name: 'Scoped profile', permissions: {} })
  const crossOrgDenied = get().addProfile({ entityId: 'e_vodafone', name: 'Unauthorized profile', permissions: {} }) === ''
  return { scheduledDenied, moveDenied, eventDenied, subjectAllowed, positionDenied, profileAllowed, crossOrgDenied }
 })
 expect(result).toEqual({ scheduledDenied: true, moveDenied: true, eventDenied: true, subjectAllowed: true, positionDenied: true, profileAllowed: true, crossOrgDenied: true })
})

for (const lang of ['en', 'ar']) test('authorization matrix fits 320px ' + lang + ' with every section and nested action', async ({ page }, info) => {
 await page.setViewportSize({ width: 320, height: 780 })
 if (lang === 'ar') await page.evaluate(async () => {
  const url = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/i18n/index.ts')).at(-1) ?? '/src/i18n/index.ts'
  const { useI18n } = await import(url); useI18n.getState().setLang('ar')
  const themeUrl = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/theme.ts')).at(-1) ?? '/src/theme.ts'
  const { useTheme } = await import(themeUrl); useTheme.getState().setTheme('dark')
 })
 await page.evaluate(() => { location.hash = '#/settings/entities/new?draft=qa-authorization&step=3' })
 await page.getByRole('button', { name: lang === 'en' ? 'New profile' : 'بروفايل جديد', exact: true }).click()
 const dialog = page.getByRole('dialog')
 await expect(dialog.locator('section')).toHaveCount(5)
 const overflow = await page.evaluate(() => [document.documentElement, ...document.querySelectorAll('[role="dialog"], .ui-dialog-body, [role="dialog"] section')].filter(element => element.scrollWidth > element.clientWidth + 2).map(element => ({tag:element.tagName, scroll:element.scrollWidth, width:element.clientWidth})))
 expect(overflow).toEqual([])
 await dialog.locator('section').nth(3).scrollIntoViewIfNeeded()
 await page.screenshot({ path: info.outputPath('authorization-' + lang + '.png') })
})

test('display-only organization access opens the correct section, prevents edits and disables unauthorized preferences', async ({ page }) => {
 const compatibility = await page.evaluate(async () => {
  const store = (window as any).authorizationStore
  const { profilePermission } = await import('/src/data/authorization.ts')
  const full = { create: true, change: true, display: true, delete: true }
  const personalTawkeel = store.getState().can('tool.tawkeel')
  const legacyAdminTawkeel = profilePermission({ permissions: { 'admin.changeVirtualAccount': full } }, 'tool.tawkeel').create
  const role = store.getState().virtuals.find((item: any) => item.entityId === 'e_nestle' && item.positionName === 'CEO')
  store.setState({ profiles: [...store.getState().profiles, { id: 'qa-display-only', entityId: 'e_nestle', name: 'Read only QA', permissions: { 'admin.profile.display': full } }],
   virtuals: store.getState().virtuals.map((item: any) => item.id === role.id ? { ...item, profileIds: ['qa-display-only'] } : item), active: { kind: 'virtual', virtualId: role.id } })
  location.hash = '#/settings/entity/e_nestle'
  return { personalTawkeel, legacyAdminTawkeel }
 })
 expect(compatibility).toEqual({ personalTawkeel: true, legacyAdminTawkeel: true })
 await expect(page.getByRole('button', { name: 'New profile', exact: true })).toBeDisabled()
 // Marketing Services and read-only Organization identity are visible to organization viewers.
 await expect(page.locator('.classic-entity-tabs button')).toHaveText([/Profiles/, 'Marketing Services', 'Organization identity'])
 await page.getByText('Read only QA', { exact: true }).click()
 const dialog = page.getByRole('dialog')
 await expect(dialog.getByRole('textbox', { name: 'Profile name *', exact: true })).toHaveAttribute('readonly', '')
 await expect(dialog.getByRole('switch')).toHaveCount(0)
 await page.evaluate(() => { location.hash = '#/settings' })
 await expect(page.getByRole('switch', { name: 'Unified inbox', exact: true })).toBeDisabled()
 await expect(page.getByRole('switch', { name: 'Business News', exact: true })).toBeDisabled()
 await expect(page.getByText('Not authorized for this account', { exact: true })).toBeVisible()
})

test('delegation catalog separates create and edit controls and saves only authorized changes', async ({ page }) => {
 await page.evaluate(() => {
  const store = (window as any).authorizationStore
  const full = { create: true, change: true, display: true, delete: true }
  const role = store.getState().virtuals.find((item: any) => item.entityId === 'e_nestle' && item.positionName === 'CEO')
  store.setState({ profiles: [...store.getState().profiles, { id: 'qa-delegation-permission', entityId: 'e_nestle', name: 'Catalog QA', permissions: { 'admin.delegation.create': full } }],
   virtuals: store.getState().virtuals.map((item: any) => item.id === role.id ? { ...item, profileIds: ['qa-delegation-permission'] } : item), active: { kind: 'virtual', virtualId: role.id } })
  location.hash = '#/settings/entity/e_nestle'
 })
 const subject = page.getByRole('textbox', { name: 'Subject', exact: true })
 await expect(subject).toBeEnabled()
 const editButtons = page.getByRole('button', { name: 'Edit', exact: true })
 for (const button of await editButtons.all()) await expect(button).toBeDisabled()
 await subject.fill('QA catalog authority')
 await page.getByRole('button', { name: 'Add', exact: true }).click()
 await expect(page.getByText('QA catalog authority', { exact: true })).toBeVisible()
 await page.evaluate(() => {
  const store = (window as any).authorizationStore
  const full = { create: true, change: true, display: true, delete: true }
  store.setState({ profiles: store.getState().profiles.map((item: any) => item.id === 'qa-delegation-permission' ? { ...item, permissions: { 'admin.delegation.edit': full } } : item) })
 })
 await expect(subject).toBeDisabled()
 await expect(page.getByRole('button', { name: 'Add', exact: true })).toBeDisabled()
 await editButtons.last().click()
 await page.getByPlaceholder('Subject', { exact: true }).fill('QA catalog revised')
 await page.getByRole('button', { name: 'Save', exact: true }).click()
 await expect(page.getByText('QA catalog revised', { exact: true })).toBeVisible()
 expect(await page.evaluate(() => (window as any).authorizationStore.getState().delegations.filter((item: any) => item.subject === 'QA catalog revised').length)).toBe(1)
})
