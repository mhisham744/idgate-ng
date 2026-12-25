import { test, expect, type Page } from '@playwright/test'

async function bindStore(page: Page) {
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/store/index.ts')).at(-1) ?? '/src/store/index.ts'
    const { useStore } = await import(url)
    ;(window as any).organization16Store = useStore
  })
}

test.beforeEach(async ({ page }) => {
  // Every fixture is local to an isolated browser. No shared workspace is changed.
  await page.route('**/api/state**', route => route.fulfill({ status: 404, json: {} }))
  await page.route('**/api/egypt-news**', route => route.fulfill({ json: { items: [] } }))
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor()
  await bindStore(page)
  await page.evaluate(() => {
    const store = (window as any).organization16Store
    store.getState().signIn('n_hossam')
    const state = store.getState()
    const original = state.entities.find((entity: any) => entity.id === 'e_nestle')
    const { marketingServices: _marketing, ...legacyEntity } = original
    const full = { create: true, change: true, display: true, delete: true }
    const permissions = Object.fromEntries(['admin.organization.display', 'admin.structure.display', 'admin.profile.display', 'admin.position.display', 'admin.createVirtualAccount', 'admin.virtual.display', 'admin.virtual.edit', 'admin.delegation.edit', 'admin.marketingServices.edit'].map(key => [key, full]))
    const template = state.virtuals.find((role: any) => role.entityId === 'e_nestle' && role.positionName === 'CEO')
    const { entityClass: _class, ...legacyRole } = template
    store.setState({
      entities: [...state.entities, { ...legacyEntity, id: 'qa-org16', status: 'draft', adminNormalId: 'n_hossam', commercialName: 'Organization 16 QA', domain: 'qaorg16', communicationAreaId: 'qa-org16-area' }],
      communicationAreas: [...state.communicationAreas, { id: 'qa-org16-area', name: 'QA organization area', createdByNormalId: 'n_hossam' }],
      positions: [...state.positions, { id: 'qa-org16-position', entityId: 'qa-org16', name: 'QA Service Manager' }],
      profiles: [...state.profiles, { id: 'qa-org16-manager-profile', entityId: 'qa-org16', name: 'QA Organization Manager', permissions }, { id: 'qa-org16-service-profile', entityId: 'qa-org16', name: 'QA Service Profile', permissions: { 'msg.send': full } }],
      virtuals: [...state.virtuals, { ...legacyRole, id: 'qa-org16-manager', entityId: 'qa-org16', positionName: 'QA Organization Manager', profileIds: ['qa-org16-manager-profile'], linkedNormalId: 'n_hossam', links: [{ normalId: 'n_hossam', status: 'active', connectedAt: new Date().toISOString() }], status: 'active' }],
    })
  })
})

async function manageOrganization(page: Page, permissions?: string[]) {
  await page.evaluate(keys => {
    const store = (window as any).organization16Store
    const state = store.getState()
    const full = { create: true, change: true, display: true, delete: true }
    store.setState({ active: { kind: 'virtual', virtualId: 'qa-org16-manager' },
      entities: state.entities.map((item: any) => item.id === 'qa-org16' ? { ...item, status: 'active' } : item),
      profiles: keys ? state.profiles.map((item: any) => item.id === 'qa-org16-manager-profile' ? { ...item, permissions: Object.fromEntries(keys.map(key => [key, full])) } : item) : state.profiles,
    })
    location.hash = '#/settings/entity/qa-org16'
  }, permissions)
}

test('wizard marketing defaults inactive, saves both values, and resumes without altering unrelated fields', async ({ page }) => {
  await page.goto('/#/settings/entities/new?draft=qa-org16&step=1')
  await bindStore(page)
  const marketing = page.getByRole('switch', { name: 'Marketing Services', exact: true })
  await expect(marketing).toHaveAttribute('aria-checked', 'false')
  expect(await page.evaluate(() => Object.hasOwn((window as any).organization16Store.getState().entity('qa-org16'), 'marketingServices'))).toBe(false)
  await marketing.click()
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(page).toHaveURL(/step=2/)
  expect(await page.evaluate(() => (window as any).organization16Store.getState().entity('qa-org16').marketingServices)).toBe(true)
  await page.goto('/#/settings')
  await page.goto('/#/settings/entities/new?draft=qa-org16&step=1')
  await expect(marketing).toHaveAttribute('aria-checked', 'true')
  await marketing.click()
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await page.reload()
  await bindStore(page)
  const entity = await page.evaluate(() => (window as any).organization16Store.getState().entity('qa-org16'))
  expect(entity.marketingServices).toBe(false)
  expect(entity.commercialName).toBe('Organization 16 QA')
  expect(entity.adminNormalId).toBe('n_hossam')
})

test('virtual entity class creates, displays and edits with reload persistence and no permission escalation', async ({ page }) => {
  await page.goto('/#/settings/entities/new?draft=qa-org16&step=6')
  await bindStore(page)
  const entityClass = page.getByLabel('Entity Class')
  await expect(entityClass).toHaveValue('regular')
  await expect(entityClass.locator('option')).toHaveText(['Org. Admin.', 'Com. Admin.', 'Business Admin.', 'HR Admin.', 'Advance', 'Core', 'Regular',
    'Vendor', 'Admin. Vendor', 'Customer', 'Admin. Customer', 'Gov. Auth.', 'Admin. Gov. Auth.', 'Other Relation', 'Admin. Other Relation'])
  await page.getByLabel('Positions').selectOption('qa-org16-position')
  await page.getByLabel('Profile', { exact: false }).selectOption('qa-org16-service-profile')
  await entityClass.selectOption('com-admin')
  await page.getByRole('button', { name: 'Add virtual entity', exact: true }).click()
  await expect(entityClass).toHaveValue('regular')
  const created = await page.evaluate(() => (window as any).organization16Store.getState().virtuals.find((role: any) => role.entityId === 'qa-org16' && role.positionName === 'QA Service Manager'))
  expect(created.entityClass).toBe('com-admin')
  expect(created.profileIds).toEqual(['qa-org16-service-profile'])
  await page.getByRole('button', { name: 'Display', exact: true }).last().click()
  await expect(page.getByRole('dialog').getByText('Com. Admin.', { exact: true })).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('button', { name: 'Edit', exact: true }).last().click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel('Entity Class')).toHaveValue('com-admin')
  await dialog.getByLabel('Entity Class').selectOption('org-admin')
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await page.reload()
  await bindStore(page)
  const result = await page.evaluate(id => {
    const store = (window as any).organization16Store
    const role = store.getState().virtual(id)
    store.setState({ virtuals: store.getState().virtuals.map((item: any) => item.id === id ? { ...item, status: 'active', linkedNormalId: 'n_hossam', links: [{ normalId: 'n_hossam', status: 'active' }] } : item), active: { kind: 'virtual', virtualId: id } })
    return { entityClass: role.entityClass, profileIds: role.profileIds, canAdvertise: store.getState().can('tool.advertising'), canEditMarketing: store.getState().can('admin.marketingServices.edit') }
  }, created.id)
  expect(result).toEqual({ entityClass: 'org-admin', profileIds: ['qa-org16-service-profile'], canAdvertise: false, canEditMarketing: false })
})

test('marketing follows Delegations and authorized edits persist after reload', async ({ page }) => {
  await manageOrganization(page)
  const tabs = page.locator('.classic-entity-tabs button')
  const labels = await tabs.allTextContents()
  const marketingIndex = labels.findIndex(label => label === 'Marketing Services')
  expect(labels[marketingIndex - 1]).toContain('Delegations')
  expect(labels[marketingIndex + 1]).toBe('Organization identity')
  await page.getByRole('button', { name: 'Marketing Services', exact: true }).click()
  const marketing = page.getByRole('switch', { name: 'Marketing Services', exact: true })
  await expect(marketing).toHaveAttribute('aria-checked', 'false')
  await marketing.click()
  await expect(marketing).toHaveAttribute('aria-checked', 'true')
  await page.reload()
  await page.getByRole('button', { name: 'Marketing Services', exact: true }).click()
  await expect(marketing).toHaveAttribute('aria-checked', 'true')
})

test('display-only organization viewers can read marketing but cannot edit or bypass the guard', async ({ page }) => {
  await manageOrganization(page, ['admin.organization.display'])
  await expect(page.getByRole('button', { name: 'Marketing Services', exact: true })).toBeVisible()
  const marketing = page.getByRole('switch', { name: 'Marketing Services', exact: true })
  await expect(marketing).toBeDisabled()
  await page.evaluate(() => (window as any).organization16Store.getState().updateEntity('qa-org16', { marketingServices: true }))
  await expect(marketing).toHaveAttribute('aria-checked', 'false')
  expect(await page.evaluate(() => (window as any).organization16Store.getState().entity('qa-org16').marketingServices === true)).toBe(false)
})

test('marketing-only and legacy administrators retain scoped access; invalid and blocked-host writes fail', async ({ page }) => {
  await manageOrganization(page, ['admin.marketingServices.edit'])
  const marketing = page.getByRole('switch', { name: 'Marketing Services', exact: true })
  await expect(marketing).toBeEnabled()
  await marketing.click()
  const result = await page.evaluate(() => {
    const store = (window as any).organization16Store
    const get = () => store.getState()
    const full = { create: true, change: true, display: true, delete: true }
    store.setState({ profiles: get().profiles.map((item: any) => item.id === 'qa-org16-manager-profile' ? { ...item, permissions: { 'admin.changeVirtualAccount': full } } : item) })
    get().updateEntity('qa-org16', { marketingServices: false })
    const legacyAllowed = get().entity('qa-org16').marketingServices === false
    const crossBefore = get().entity('e_nestle').marketingServices
    get().updateEntity('e_nestle', { marketingServices: !crossBefore })
    const crossDenied = get().entity('e_nestle').marketingServices === crossBefore
    get().updateEntity('qa-org16', { marketingServices: 'yes' })
    const malformedDenied = get().entity('qa-org16').marketingServices === false
    const classBefore = get().virtual('qa-org16-manager').entityClass
    get().updateVirtual('qa-org16-manager', { entityClass: 'root-admin' })
    const invalidClassDenied = get().virtual('qa-org16-manager').entityClass === classBefore
    const template = get().virtual('qa-org16-manager')
    const invalidCreateDenied = get().addVirtual({ ...template, entityClass: 'root-admin' }) === ''
    store.setState({ virtuals: get().virtuals.map((item: any) => item.id === 'qa-org16-manager' ? { ...item, links: [{ normalId: 'n_hossam', status: 'blocked' }, { normalId: 'n_mohamed', status: 'active' }] } : item) })
    get().updateEntity('qa-org16', { marketingServices: true })
    get().updateVirtual('qa-org16-manager', { entityClass: 'org-admin' })
    return { legacyAllowed, crossDenied, malformedDenied, invalidClassDenied, invalidCreateDenied, blockedHostDenied: get().entity('qa-org16').marketingServices === false, blockedClassDenied: get().virtual('qa-org16-manager').entityClass === classBefore }
  })
  expect(result).toEqual({ legacyAllowed: true, crossDenied: true, malformedDenied: true, invalidClassDenied: true, invalidCreateDenied: true, blockedHostDenied: true, blockedClassDenied: true })
})

for (const lang of ['en', 'ar']) test('organization fields fit 320px in ' + lang + ' without horizontal scrolling', async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 780 })
  if (lang === 'ar') await page.evaluate(async () => {
    const i18nUrl = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/i18n/index.ts')).at(-1) ?? '/src/i18n/index.ts'
    const { useI18n } = await import(i18nUrl); useI18n.getState().setLang('ar')
    const themeUrl = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/theme.ts')).at(-1) ?? '/src/theme.ts'
    const { useTheme } = await import(themeUrl); useTheme.getState().setTheme('dark')
  })
  await page.goto('/#/settings/entities/new?draft=qa-org16&step=1')
  const label = lang === 'en' ? 'Marketing Services' : 'الخدمات التسويقية'
  const marketing = page.getByRole('switch', { name: label, exact: true })
  await marketing.scrollIntoViewIfNeeded()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: info.outputPath('wizard-marketing-' + lang + '.png') })
  await page.goto('/#/settings')
  await page.goto('/#/settings/entities/new?draft=qa-org16&step=6')
  const entityClass = page.getByLabel(lang === 'en' ? 'Entity Class' : 'فئة الكيان')
  await expect(entityClass).toHaveValue('regular')
  await entityClass.scrollIntoViewIfNeeded()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: info.outputPath('wizard-class-' + lang + '.png') })
  await bindStore(page)
  await manageOrganization(page)
  await page.getByRole('button', { name: label, exact: true }).click()
  await marketing.scrollIntoViewIfNeeded()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: info.outputPath('manage-marketing-' + lang + '.png') })
})
