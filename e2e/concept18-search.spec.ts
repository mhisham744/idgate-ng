import { test, expect, type Page } from '@playwright/test'

async function bindStore(page: Page) {
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/store/index.ts')).at(-1) ?? '/src/store/index.ts'
    const { useStore } = await import(url)
    ;(window as any).search18Store = useStore
  })
}

async function go(page: Page, path: string) {
  await page.evaluate(path => { location.hash = '#' + path }, path)
}

test.beforeEach(async ({ page }) => {
  // Keep all fixture writes local, including presence and workspace synchronization.
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    return route.fulfill({ status: path === '/api/state' ? 404 : 200, json: path === '/api/presence' ? { now: Date.now(), people: {} } : path === '/api/egypt-news' ? { items: [] } : {} })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor()
  await bindStore(page)
  await page.evaluate(() => {
    const store = (window as any).search18Store
    store.getState().signIn('n_hossam')
    const state = store.getState(), person = state.normals.find((item: any) => item.id === 'n_hossam')
    const full = { create: true, change: true, display: true, delete: true }
    const alpha = { ...person, id: 's18-alpha', fullName: 'Alpha Tester', firstName: 'Alpha', surname: 'Tester', searchName: 'Alpha Directory', internalCode: 'C18ALPHA001', contacts: { ...person.contacts, mobile: '+20 101 234 5678' } }
    const beta = { ...alpha, id: 's18-beta', fullName: 'Beta Tester', firstName: 'Beta', searchName: 'Beta Directory', internalCode: 'C18BETA002', contacts: { ...person.contacts, mobile: '+20 102 222 3344' } }
    const outside = { ...alpha, id: 's18-outside', fullName: 'Outside Tester', firstName: 'Outside', searchName: 'Outside Directory', internalCode: 'C18OUT003', contacts: { ...person.contacts, mobile: '+20 109 999 8877' } }
    const template = state.virtuals.find((item: any) => item.entityId === 'e_nestle' && item.positionName === 'CEO')
    const role = { ...template, id: 's18-sender', entityId: 's18-org', profileIds: ['s18-profile'], positionName: 'Search Manager', linkedNormalId: 'n_hossam', status: 'active', links: [{ normalId: 'n_hossam', status: 'active' }], validity: undefined, delegation: undefined, delegations: undefined, structure: {} }
    const target = { ...role, id: 's18-target', positionName: 'Search Target', linkedNormalId: null, links: [], status: 'unlinked' }
    const ref = (id: string) => ({ kind: 'normal', normalId: id })
    store.setState({ normals: [person, alpha, beta, outside], virtuals: [role, target], active: { kind: 'virtual', virtualId: role.id }, messages: [], notifications: [], vacancies: [], groups: [], linkRequests: [],
      entities: [{ ...state.entity('e_nestle'), id: 's18-org', commercialName: 'Search Organization', adminNormalId: 'n_hossam', managingDirectorNormalId: 'n_hossam', status: 'active' }],
      profiles: [{ id: 's18-profile', entityId: role.entityId, name: 'Search QA', permissions: Object.fromEntries(['admin.createLinkRequest', 'tool.contactRequest', 'admin.createGroupVirtual', 'admin.group.edit', 'admin.group.display', 'tool.createVacancy'].map(key => [key, full])) }],
      contactRequests: ['s18-alpha', 's18-beta'].map((id, index) => ({ id: 's18-contact-' + index, status: 'accepted', from: { kind: 'virtual', virtualId: role.id }, to: ref(id), createdAt: new Date().toISOString() })),
    })
  })
})

test('link requests reveal matching people only and keep the selected person while searching', async ({ page }) => {
  await go(page, '/settings/link-position')
  const search = page.getByRole('textbox', { name: 'Find person (name / internal code / mobile)' })
  const results = page.getByTestId('link-person-results')
  await expect(results.getByRole('button')).toHaveCount(0)
  await search.fill('   ')
  await expect(results.getByRole('button')).toHaveCount(0)
  await search.fill('No such user')
  await expect(results.getByText('No matching people.')).toBeVisible()
  for (const query of ['alpha', 'C18ALPHA001', '1012345678', 'alpha directory']) {
    await search.fill(query)
    await expect(results.getByRole('button')).toHaveCount(1)
    await expect(results.getByRole('button', { name: /Alpha Tester/ })).toBeVisible()
  }
  await results.getByRole('button', { name: /Alpha Tester/ }).click()
  await search.clear()
  await expect(page.getByText('Selected: Alpha Tester', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Remove selected person' }).click()
  await expect(page.getByText('Selected: Alpha Tester', { exact: true })).toHaveCount(0)
  await search.fill('outside')
  await results.getByRole('button', { name: /Outside Tester/ }).click()
  await page.getByRole('combobox', { name: /^Organization(?! Structure)/ }).selectOption('s18-org')
  await page.getByRole('combobox', { name: /^Virtual entity/ }).selectOption('s18-target')
  await page.getByRole('button', { name: 'Send link request', exact: true }).click()
  await expect(page.getByText(/Link request sent — waiting/)).toBeVisible()
  expect(await page.evaluate(() => (window as any).search18Store.getState().linkRequests.length)).toBe(1)
})

test('contact requests search by name, internal code and mobile while excluding existing connections', async ({ page }) => {
  await go(page, '/settings')
  await page.getByRole('button', { name: 'Contact Request', exact: true }).click()
  const dialog = page.getByRole('dialog'), search = dialog.getByRole('textbox', { name: 'Find contact' })
  await expect(dialog.getByRole('button', { name: 'Send', exact: true })).toHaveCount(0)
  await search.fill('   ')
  await expect(dialog.getByRole('button', { name: 'Send', exact: true })).toHaveCount(0)
  for (const query of ['Outside', 'C18OUT003', '1099998877']) {
    await search.fill(query)
    await expect(dialog.getByText('Outside Tester', { exact: true })).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Send', exact: true })).toHaveCount(1)
  }
  await search.fill('Alpha')
  await expect(dialog.getByText(/No matching accounts/)).toBeVisible()
  await search.fill('C18OUT003')
  await dialog.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(dialog.getByText(/Contact request sent/)).toBeVisible()
  expect(await page.evaluate(() => (window as any).search18Store.getState().contactRequests.filter((request: any) => request.status === 'pending').length)).toBe(1)
})

test('groups support searchable multiple selections, chip removal, reload and historic members', async ({ page }) => {
  await go(page, '/settings/groups')
  await page.getByRole('button', { name: 'Create Group', exact: true }).click()
  const dialog = page.getByRole('dialog'), search = dialog.getByRole('combobox', { name: 'People (from your directory)' })
  await dialog.getByRole('textbox', { name: 'Group name' }).fill('Searchable QA group')
  await search.focus()
  await expect(dialog.getByRole('option')).toHaveCount(0)
  await search.fill('Outside')
  await expect(dialog.getByRole('option')).toHaveCount(0)
  for (const name of ['Alpha', 'Beta']) {
    await search.fill(name)
    await dialog.getByRole('option', { name: new RegExp(name + ' Tester') }).click()
  }
  await expect(dialog.getByRole('button', { name: 'Remove Alpha Tester', exact: true })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Remove Beta Tester', exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: 'Remove Alpha Tester', exact: true }).click()
  await dialog.getByRole('button', { name: 'Create Group', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(await page.evaluate(() => (window as any).search18Store.getState().groups[0].explicitNormalIds)).toEqual(['s18-beta'])
  await page.reload()
  await bindStore(page)
  // Directory membership may change independently; editing must not silently drop old members.
  await page.evaluate(() => {
    const store = (window as any).search18Store
    store.setState({ contactRequests: store.getState().contactRequests.filter((request: any) => request.to.normalId !== 's18-beta') })
  })
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await expect(dialog.getByRole('button', { name: 'Remove Beta Tester', exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: 'Save changes', exact: true }).click()
  expect(await page.evaluate(() => (window as any).search18Store.getState().groups[0].explicitNormalIds)).toEqual(['s18-beta'])
})

test('vacancy directory alerts allow multiple matching directory members and persist the choices', async ({ page }) => {
  await go(page, '/tools/vacancies/create')
  const search = page.getByRole('combobox', { name: 'Directory alert', exact: true })
  await search.focus()
  await expect(page.locator('[role="listbox"] [role="option"]')).toHaveCount(0)
  await search.fill('Outside')
  await expect(page.locator('[role="listbox"] [role="option"]')).toHaveCount(0)
  for (const name of ['Alpha', 'Beta']) {
    await search.fill(name)
    await page.getByRole('option', { name: new RegExp(name + ' Tester') }).click()
  }
  await expect(page.getByRole('button', { name: 'Remove Alpha Tester', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Remove Beta Tester', exact: true })).toBeVisible()
  await page.getByRole('textbox', { name: /^Job name/ }).fill('Directory selection QA')
  await page.getByRole('textbox', { name: /^Job description/ }).fill('A local test vacancy')
  await page.getByRole('textbox', { name: /^Country/ }).fill('Egypt')
  await page.getByRole('textbox', { name: /^City/ }).fill('Cairo')
  await page.getByRole('combobox', { name: /^Working hours/ }).selectOption('full-time')
  await page.getByRole('combobox', { name: /^Working location/ }).selectOption('on-site')
  await page.getByLabel('Validity (open until)').fill('2099-12-31')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText(/Vacancy saved./)).toBeVisible()
  expect(await page.evaluate(() => (window as any).search18Store.getState().vacancies[0].directoryAlerts.map((ref: any) => ref.normalId).sort())).toEqual(['s18-alpha', 's18-beta'])
  await page.reload()
  await bindStore(page)
  expect(await page.evaluate(() => (window as any).search18Store.getState().vacancies[0].directoryAlerts.map((ref: any) => ref.normalId).sort())).toEqual(['s18-alpha', 's18-beta'])
})

for (const lang of ['en', 'ar']) test('search selectors fit 320px mobile in ' + lang, async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 780 })
  if (lang === 'ar') await page.evaluate(async () => {
    const resource = (fragment: string) => performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes(fragment)).at(-1) ?? fragment
    const { useI18n } = await import(resource('/src/i18n/index.ts')); useI18n.getState().setLang('ar')
    const { useTheme } = await import(resource('/src/theme.ts')); useTheme.getState().setTheme('dark')
  })
  const fits = async (name: string) => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    expect(await page.locator('[role=dialog]').evaluateAll(dialogs => dialogs.every(dialog => dialog.scrollWidth <= dialog.clientWidth))).toBe(true)
    await page.screenshot({ path: info.outputPath(name + '-' + lang + '.png') })
  }
  await go(page, '/settings/link-position')
  const link = page.getByRole('textbox', { name: lang === 'en' ? 'Find person (name / internal code / mobile)' : 'ابحث عن شخص (اسم / كود داخلي / جوال)' })
  await link.fill('Alpha')
  await fits('link')
  await go(page, '/settings')
  await page.getByRole('button', { name: lang === 'en' ? 'Contact Request' : 'طلب تواصل', exact: true }).click()
  await page.getByRole('textbox', { name: lang === 'en' ? 'Find contact' : 'ابحث عن جهة اتصال' }).fill('Outside')
  await fits('contact')
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await go(page, '/settings/groups')
  await page.getByRole('button', { name: lang === 'en' ? 'Create Group' : 'إنشاء مجموعة', exact: true }).click()
  const people = page.getByRole('combobox', { name: lang === 'en' ? 'People (from your directory)' : 'أشخاص (من دليلك)' })
  await people.fill('Alpha')
  await page.getByRole('option', { name: /Alpha Tester/ }).click()
  await people.fill('Beta')
  await fits('group')
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await go(page, '/tools/vacancies/create')
  const directory = page.getByRole('combobox', { name: lang === 'en' ? 'Directory alert' : 'تنبيه الدليل', exact: true })
  await directory.fill('Alpha')
  await page.getByRole('option', { name: /Alpha Tester/ }).click()
  await directory.fill('Beta')
  await fits('vacancy')
})

test('disabling requirement 18 restores legacy selectors and preserves saved group choices', async ({ page }) => {
  await page.evaluate(() => (window as any).search18Store.setState({ groups: [{ id: 's18-existing', name: 'Preserved group', entityId: 's18-org', ownerVirtualId: 's18-sender', explicitNormalIds: ['s18-alpha', 's18-beta'], explicitMemberIds: ['s18-sender'] }] }))
  // Exercise the actual disabled branches without changing the shared dev server.
  await page.route('**/src/lib/concept18.ts*', route => route.fulfill({ contentType: 'application/javascript', body: 'export const CONCEPT_18_ENABLED = false' }))
  await page.reload()
  await bindStore(page)
  await go(page, '/settings/link-position')
  await expect(page.getByTestId('link-person-results').getByRole('button')).toHaveCount(4)
  await go(page, '/settings')
  await page.getByRole('button', { name: 'Contact Request', exact: true }).click()
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Send', exact: true })).toHaveCount(2)
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await go(page, '/settings/groups')
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('combobox', { name: 'People (from your directory)' })).toHaveCount(0)
  await expect(dialog.getByRole('button', { name: /Alpha Tester/ })).toBeVisible()
  await expect(dialog.getByRole('button', { name: /Beta Tester/ })).toBeVisible()
  await dialog.getByRole('button', { name: 'Save changes', exact: true }).click()
  expect(await page.evaluate(() => (window as any).search18Store.getState().groups[0].explicitNormalIds)).toEqual(['s18-alpha', 's18-beta'])
  await go(page, '/tools/vacancies/create')
  await expect(page.getByRole('button', { name: 'Directory alert', exact: true })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Directory alert', exact: true })).toHaveCount(0)
})
