import { test, expect, type Page } from '@playwright/test'

async function bindStore(page: Page) {
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/store/index.ts')).at(-1) ?? '/src/store/index.ts'
    const { useStore } = await import(url)
    ;(window as any).identity17Store = useStore
  })
}

async function identityTab(page: Page, lang = 'en') {
  await page.evaluate(() => {
    const store = (window as any).identity17Store
    store.setState({ active: { kind: 'virtual', virtualId: 'qa-id17-manager' } })
    location.hash = '#/settings/entity/qa-id17-org'
  })
  await page.getByRole('button', { name: lang === 'en' ? 'Organization identity' : 'هوية المؤسسة', exact: true }).click()
  return page.getByRole('region', { name: lang === 'en' ? 'Organization identity' : 'هوية المؤسسة', exact: true })
}

test.beforeEach(async ({ page }) => {
  // Fixture-only browsers: every API request is intercepted before the app opens.
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    return route.fulfill({ status: path === '/api/state' ? 404 : 200, json: path === '/api/presence' ? { now: Date.now(), people: {} } : path === '/api/egypt-news' ? { items: [] } : {} })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor()
  await bindStore(page)
  await page.evaluate(() => {
    const store = (window as any).identity17Store
    store.getState().signIn('n_hossam')
    const state = store.getState()
    const full = { create: true, change: true, display: true, delete: true }
    const template = state.virtuals.find((role: any) => role.entityId === 'e_nestle' && role.positionName === 'CEO')
    const role = { ...template, entityId: 'qa-id17-org', profileIds: ['qa-id17-profile'], createdAt: new Date().toISOString(), delegation: undefined, delegations: undefined, validity: undefined }
    store.setState({
      entities: [...state.entities, { ...state.entity('e_nestle'), id: 'qa-id17-org', formalName: 'QA Identity Organization Legal Description', commercialName: 'QA Identity Organization', entityCode: 'ORIGINALORG123', communicationCode: 'HISTORICAREA123', domain: 'qaidentity17', communicationAreaId: 'qa-id17-area', status: 'active' }],
      communicationAreas: [...state.communicationAreas, { id: 'qa-id17-area', name: 'QA shared area description / وصف منطقة التواصل المشتركة', createdByNormalId: 'n_hossam' }],
      profiles: [...state.profiles, { id: 'qa-id17-profile', entityId: 'qa-id17-org', name: 'QA display-only organization viewer', permissions: { 'admin.organization.display': full } }],
      virtuals: [...state.virtuals,
        { ...role, id: 'qa-id17-manager', positionName: 'Identity Manager', status: 'active', linkedNormalId: 'n_hossam', links: [{ normalId: 'n_hossam', status: 'active', connectedAt: new Date().toISOString() }] },
        { ...role, id: 'qa-id17-shared', positionName: 'Shared Audit Lead', status: 'active', linkedNormalId: 'n_mohamed', links: [{ normalId: 'n_mohamed', status: 'active' }, { normalId: 'n_hossam', status: 'active', connectedAt: new Date().toISOString() }] },
        { ...role, id: 'qa-id17-historic', positionName: 'Former Audit Lead', status: 'active', linkedNormalId: 'n_mohamed', links: [{ normalId: 'n_mohamed', status: 'active' }, { normalId: 'n_hossam', status: 'unlinked', connectedAt: new Date().toISOString(), disconnectedAt: new Date().toISOString() }] },
      ],
    })
  })
})

test('created communication areas receive unique immutable codes that survive reload', async ({ page }) => {
  await page.goto('/#/settings/communication-areas')
  await bindStore(page)
  const previous = await page.getByTestId('communication-area-code').allTextContents()
  await page.getByLabel('Area description', { exact: true }).fill('QA created communication area 17')
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  const code = await page.getByTestId('communication-area-code').last().textContent()
  expect(code).toMatch(/^(?=.*[A-Z])(?=.*\d)[A-Z0-9]{12}$/)
  expect(previous).not.toContain(code)
  const stored = await page.evaluate(() => (window as any).identity17Store.getState().communicationAreas.find((area: any) => area.name === 'QA created communication area 17'))
  expect(stored.internalCode).toBe(code)
  await page.reload()
  await bindStore(page)
  await expect(page.getByTestId('communication-area-code').last()).toHaveText(code!)
  await page.evaluate(id => (window as any).identity17Store.getState().removeCommunicationArea(id), stored.id)
  await expect(page.getByText('QA created communication area 17', { exact: true })).toBeVisible()
  expect(await page.evaluate(id => (window as any).identity17Store.getState().communicationAreas.find((area: any) => area.id === id).internalCode, stored.id)).toBe(code)
})

test('organization identity uses existing organization codes and stable area identity in a read-only tab', async ({ page }) => {
  const identity = await identityTab(page)
  await expect(identity.getByText('QA Identity Organization Legal Description', { exact: true })).toBeVisible()
  await expect(identity.getByText('QA shared area description / وصف منطقة التواصل المشتركة', { exact: true })).toBeVisible()
  await expect(identity.getByTestId('organization-internal-code')).toHaveText('ORIGINALORG123')
  const areaCode = await identity.getByTestId('organization-area-code').textContent()
  expect(areaCode).toMatch(/^(?=.*[A-Z])(?=.*\d)[A-Z0-9]{12}$/)
  await expect(identity.locator('input, select, textarea, button')).toHaveCount(0)
  await page.reload()
  await bindStore(page)
  const reloaded = await identityTab(page)
  await expect(reloaded.getByTestId('organization-area-code')).toHaveText(areaCode!)
  await page.goto('/#/settings/communication-areas')
  await expect(page.getByTestId('communication-area-code').last()).toHaveText(areaCode!)
})

test('organization internal codes cannot be changed through normal update actions', async ({ page }) => {
  await identityTab(page)
  const result = await page.evaluate(() => {
    const store = (window as any).identity17Store
    const state = store.getState()
    const before = { entityCode: state.entity('qa-id17-org').entityCode, communicationCode: state.entity('qa-id17-org').communicationCode }
    state.updateEntity('qa-id17-org', { entityCode: 'CHANGEDORG123', communicationCode: 'CHANGEDAREA123' })
    const after = store.getState().entity('qa-id17-org')
    return { before, after: { entityCode: after.entityCode, communicationCode: after.communicationCode } }
  })
  expect(result.after).toEqual(result.before)
  await expect(page.getByTestId('organization-internal-code')).toHaveText('ORIGINALORG123')
})

test('personal master data shows the signed-in host full virtual address for shared and historic links', async ({ page }) => {
  await page.goto('/#/settings/personal')
  const shared = page.getByTestId('personal-virtual-address').filter({ hasText: ',Shared Audit Lead@' })
  const historic = page.getByTestId('personal-virtual-address').filter({ hasText: ',Former Audit Lead@' })
  await expect(shared.locator('[dir="ltr"]')).toHaveText('Hossam.Fouad,Shared Audit Lead@qaidentity17.Com.JSC')
  await expect(historic.locator('[dir="ltr"]')).toHaveText('Hossam.Fouad,Former Audit Lead@qaidentity17.Com.JSC')
  await expect(page.getByTestId('personal-virtual-address').filter({ hasText: 'Mohamed.Hisham' })).toHaveCount(0)
  await page.reload()
  await expect(shared.locator('[dir="ltr"]')).toHaveText('Hossam.Fouad,Shared Audit Lead@qaidentity17.Com.JSC')
})

for (const lang of ['en', 'ar']) test('identity information fits 320px mobile in ' + lang, async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 780 })
  if (lang === 'ar') await page.evaluate(async () => {
    const i18nUrl = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/i18n/index.ts')).at(-1) ?? '/src/i18n/index.ts'
    const { useI18n } = await import(i18nUrl); useI18n.getState().setLang('ar')
    const themeUrl = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/theme.ts')).at(-1) ?? '/src/theme.ts'
    const { useTheme } = await import(themeUrl); useTheme.getState().setTheme('dark')
  })
  const identity = await identityTab(page, lang)
  await identity.scrollIntoViewIfNeeded()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: info.outputPath('organization-identity-' + lang + '.png') })
  await page.goto('/#/settings/communication-areas')
  await page.getByTestId('communication-area-code').last().scrollIntoViewIfNeeded()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: info.outputPath('communication-area-' + lang + '.png') })
  await page.goto('/#/settings/personal')
  const address = page.getByTestId('personal-virtual-address').filter({ hasText: ',Shared Audit Lead@' })
  await address.scrollIntoViewIfNeeded()
  await expect(address.locator('[dir="ltr"]')).toHaveText('Hossam.Fouad,Shared Audit Lead@qaidentity17.Com.JSC')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: info.outputPath('personal-address-' + lang + '.png') })
})
