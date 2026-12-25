import { test, expect, type Page } from '@playwright/test'

async function bind(page: Page) {
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/store/index.ts')).at(-1) ?? '/src/store/index.ts'
    const { useStore } = await import(url)
    ;(window as any).links19 = useStore
  })
}

async function go(page: Page, path: string) { await page.evaluate(path => { location.hash = '#' + path }, path) }

async function choosePerson(page: Page, name = 'Alpha') {
  await page.getByRole('textbox', { name: 'Find person (name / internal code / mobile)' }).fill(name)
  await page.getByTestId('link-person-results').getByRole('button', { name: new RegExp(name + ' Tester') }).click()
}

async function prepareLink(page: Page) {
  await go(page, '/settings/link-position')
  await page.getByRole('combobox', { name: /^Organization(?! Structure)/ }).selectOption('link19-org')
  await page.getByRole('combobox', { name: /^Virtual entity/ }).selectOption('link19-target')
  await choosePerson(page)
}

test.beforeEach(async ({ page }) => {
  // Every API is mocked: no test can touch shared data, presence, or send external notices.
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    return route.fulfill({ status: path === '/api/state' ? 404 : 200, json: path === '/api/presence' ? { now: Date.now(), people: {} } : path === '/api/egypt-news' ? { items: [] } : {} })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor()
  await bind(page)
  await page.evaluate(() => {
    const store = (window as any).links19
    store.getState().signIn('n_hossam')
    const state = store.getState(), person = state.normals.find((item: any) => item.id === 'n_hossam')
    const full = { create: true, change: true, display: true, delete: true }
    const people = ['Alpha', 'Beta', 'Former'].map((name, index) => ({ ...person, id: 'link19-' + name.toLowerCase(), fullName: name + ' Tester', firstName: name, surname: 'Tester', internalCode: 'L19PERSON' + index, contacts: { ...person.contacts, mobile: '+20100111111' + index } }))
    const template = state.virtuals.find((item: any) => item.entityId === 'e_nestle' && item.positionName === 'CEO')
    const role = { ...template, id: 'link19-manager', entityId: 'link19-org', entityClass: 'org-admin', profileIds: ['link19-profile'], positionId: 'link19-manager-position', positionName: 'Link Manager', linkedNormalId: 'n_hossam', status: 'active', links: [{ normalId: 'n_hossam', status: 'active', structure: {} }], validity: undefined, delegation: undefined, delegations: undefined, structure: {}, duration: { open: true } }
    const target = { ...role, id: 'link19-target', entityClass: 'regular', positionId: 'link19-target-position', positionName: 'Reusable Account', linkedNormalId: null, links: [], status: 'unlinked', structure: { corporate: 'link19-legacy' }, positionCode: 'LEGACY-POSITION', additionalCodes: ['LEGACY-EXTRA'] }
    const kinds = ['corporate', 'relation', 'organization', 'geographical']
    const structures = kinds.flatMap(kind => ['a', 'b'].map(letter => ({ id: kind + '-' + letter, entityId: role.entityId, kind, level: 1, name: kind + ' ' + letter.toUpperCase(), parentId: kind + '-root' })))
    store.setState({ normals: [person, ...people], virtuals: [role, target], active: { kind: 'virtual', virtualId: role.id }, messages: [], notifications: [], vacancies: [], groups: [], linkRequests: [], contactRequests: [], delegationShares: [], delegations: [],
      entities: [{ ...state.entity('e_nestle'), id: role.entityId, commercialName: 'Link Test Organization', adminNormalId: 'n_hossam', managingDirectorNormalId: 'n_hossam', status: 'active' }],
      profiles: [{ id: 'link19-profile', entityId: role.entityId, name: 'Link QA', permissions: Object.fromEntries(['admin.createLinkRequest', 'admin.createVirtualAccount', 'admin.virtual.edit', 'admin.virtual.display', 'admin.account.unlink', 'admin.createGroupVirtual', 'admin.group.display'].map(key => [key, full])) }],
      positions: [{ id: role.positionId, entityId: role.entityId, name: role.positionName }, { id: target.positionId, entityId: role.entityId, name: target.positionName }],
      structures: [...structures, ...kinds.map(kind => ({ id: kind + '-root', entityId: role.entityId, kind, level: 0, name: kind + ' root' })), { id: 'link19-legacy', entityId: role.entityId, kind: 'corporate', level: 1, name: 'Legacy corporate node' }, { id: 'foreign-node', entityId: 'foreign-org', kind: 'corporate', level: 1, name: 'Foreign node' }],
    })
  })
})

test('link request captures all structures and renameable codes, accepts, reloads, and displays the recipient’s own account data', async ({ page }) => {
  await prepareLink(page)
  for (const [label, id] of [['Corporate Structure', 'corporate-a'], ['Relation Structure', 'relation-a'], ['Organization Structure', 'organization-a'], ['Geographical Structure', 'geographical-a']]) await page.getByRole('combobox', { name: label, exact: true }).selectOption(id)
  await page.getByLabel('V.Code 1 title', { exact: true }).fill('Customer reference')
  await page.getByLabel('V.Code 1 value', { exact: true }).fill('000123')
  await page.getByLabel('V.Code 10 title', { exact: true }).fill('Site access')
  await page.getByLabel('V.Code 10 value', { exact: true }).fill('North reception')
  await page.getByRole('button', { name: 'Send link request', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Link request sent')
  const expectedCodes = [{ slot: 1, title: 'Customer reference', value: '000123' }, { slot: 10, title: 'Site access', value: 'North reception' }]
  const waiting = await page.evaluate(() => (window as any).links19.getState().virtual('link19-target'))
  expect(waiting.structure).toEqual({ corporate: 'link19-legacy' })
  expect(waiting.links[0]).toMatchObject({ normalId: 'link19-alpha', status: 'waiting', structure: { corporate: 'corporate-a', relation: 'relation-a', organization: 'organization-a', geographical: 'geographical-a' }, vCodes: expectedCodes })
  await page.evaluate(() => (window as any).links19.getState().signIn('link19-alpha'))
  await go(page, '/directory')
  await page.getByRole('button', { name: 'Accept', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Accept', exact: true })).toHaveCount(0)
  await go(page, '/settings/personal')
  const details = page.getByTestId('linked-account-data')
  for (const text of ['corporate A', 'relation A', 'organization A', 'geographical A', 'Customer reference', '000123', 'Site access', 'North reception']) await expect(details).toContainText(text)
  await page.reload({ waitUntil: 'domcontentloaded' }); await bind(page)
  await expect(page.getByTestId('saved-virtual-code-1')).toContainText('000123')
  expect(await page.evaluate(() => (window as any).links19.getState().virtual('link19-target').links[0])).toMatchObject({ status: 'active', vCodes: expectedCodes })
})

test('same virtual entity keeps each host’s account fields separate and clears fields when recipient changes', async ({ page }) => {
  await prepareLink(page)
  await page.getByRole('combobox', { name: 'Corporate Structure', exact: true }).selectOption('corporate-a')
  await page.getByLabel('V.Code 1 value', { exact: true }).fill('ALPHA-ONLY')
  await choosePerson(page, 'Beta')
  await expect(page.getByRole('combobox', { name: 'Corporate Structure', exact: true })).toHaveValue('')
  await expect(page.getByLabel('V.Code 1 value', { exact: true })).toHaveValue('')
  await page.evaluate(() => {
    const store = (window as any).links19, get = () => store.getState()
    get().requestLink('link19-org', 'link19-target', 'link19-alpha', { structure: { corporate: 'corporate-a' }, vCodes: [{ slot: 1, title: 'Alpha reference', value: 'ALPHA-ONLY' }] })
    get().requestLink('link19-org', 'link19-target', 'link19-beta', { structure: { corporate: 'corporate-b' }, vCodes: [{ slot: 1, title: 'Beta reference', value: 'BETA-ONLY' }] })
    for (const person of ['link19-alpha', 'link19-beta']) { get().signIn(person); get().respondLinkRequest(get().linkRequests.find((request: any) => request.targetNormalId === person).id, 'accepted') }
  })
  await go(page, '/settings/personal')
  await expect(page.getByTestId('linked-account-data')).toContainText('BETA-ONLY')
  await expect(page.getByTestId('linked-account-data')).not.toContainText('ALPHA-ONLY')
  await page.evaluate(() => (window as any).links19.getState().signIn('link19-alpha'))
  await expect(page.getByTestId('linked-account-data')).toContainText('ALPHA-ONLY')
  await expect(page.getByTestId('linked-account-data')).not.toContainText('BETA-ONLY')
  await page.evaluate(() => (window as any).links19.getState().setActive({ kind: 'virtual', virtualId: 'link19-target' }))
  await go(page, '/directory')
  await page.getByRole('button', { name: /^Corporate Structure/ }).click()
  await expect(page.getByText('corporate A', { exact: true })).toBeVisible()
  await expect(page.getByText('corporate B', { exact: true })).toHaveCount(0)
  await page.evaluate(() => { const state = (window as any).links19.getState(); state.signIn('link19-beta'); state.setActive({ kind: 'virtual', virtualId: 'link19-target' }) })
  await expect(page.getByText('corporate B', { exact: true })).toBeVisible()
  await expect(page.getByText('corporate A', { exact: true })).toHaveCount(0)
  const marketingNodes = await page.evaluate(async () => {
    const resource = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/lib/advertising.ts')).at(-1) ?? '/src/lib/advertising.ts'
    const { allowedDirectoryGroups } = await import(resource)
    return [...allowedDirectoryGroups((window as any).links19.getState())]
  })
  expect(marketingNodes).toEqual(['node:corporate-b'])
})

test('store rejects invalid node/code data, foreign organizations, inactive hosts and unauthorized acceptance without mutation', async ({ page }) => {
  const result = await page.evaluate(() => {
    const store = (window as any).links19, get = () => store.getState()
    const base = JSON.stringify({ virtuals: get().virtuals, requests: get().linkRequests })
    const rejects = [
      get().requestLink('foreign-org', 'link19-target', 'link19-alpha'),
      get().requestLink('link19-org', 'link19-target', 'missing-person'),
      ...[{ corporate: 'foreign-node' }, { corporate: 'relation-a' }, { corporate: 'corporate-root' }, { corporate: 'missing' }].map(structure => get().requestLink('link19-org', 'link19-target', 'link19-alpha', { structure })),
      ...[[{ slot: 11, title: 'x', value: 'y' }], [{ slot: 1, title: 'x', value: 'x' }, { slot: 1, title: 'y', value: 'y' }]].map(vCodes => get().requestLink('link19-org', 'link19-target', 'link19-alpha', { vCodes })),
    ]
    const unchanged = base === JSON.stringify({ virtuals: get().virtuals, requests: get().linkRequests })
    store.setState({ normalId: 'link19-beta' })
    rejects.push(get().requestLink('link19-org', 'link19-target', 'link19-alpha'))
    store.setState({ normalId: 'n_hossam', virtuals: get().virtuals.map((role: any) => role.id === 'link19-manager' ? { ...role, links: [{ normalId: 'n_hossam', status: 'blocked' }] } : role) })
    rejects.push(get().requestLink('link19-org', 'link19-target', 'link19-alpha'))
    store.setState({ virtuals: get().virtuals.map((role: any) => role.id === 'link19-manager' ? { ...role, links: [{ normalId: 'n_hossam', status: 'active' }] } : role) })
    const valid = get().requestLink('link19-org', 'link19-target', 'link19-alpha', { structure: { corporate: 'corporate-a' } })
    const id = get().linkRequests[0].id, attemptedAsSender = get().respondLinkRequest(id, 'accepted')
    get().signIn('link19-beta')
    const attemptedAsOther = get().respondLinkRequest(id, 'accepted')
    get().signIn('link19-alpha')
    store.setState({ structures: get().structures.filter((node: any) => node.id !== 'corporate-a') })
    const stale = get().respondLinkRequest(id, 'accepted')
    return { rejects, unchanged, valid, attemptedAsSender, attemptedAsOther, stale, status: get().linkRequests[0].status, hostStatus: get().virtual('link19-target').links[0].status }
  })
  expect(result.rejects.every((value: boolean) => value === false)).toBe(true)
  expect(result).toMatchObject({ unchanged: true, valid: true, attemptedAsSender: false, attemptedAsOther: false, stale: false, status: 'pending', hostStatus: 'waiting' })
})

test('failed persistence rolls back link request and acceptance, preserves form fields, and allows a single retry', async ({ page }) => {
  await prepareLink(page)
  await page.getByLabel('V.Code 1 title', { exact: true }).fill('Reference')
  await page.getByLabel('V.Code 1 value', { exact: true }).fill('KEEP-0001')
  const failStorage = async () => page.evaluate(() => {
    const original = Storage.prototype.setItem
    ;(window as any).restore19Storage = () => { Storage.prototype.setItem = original }
    Storage.prototype.setItem = function(key, value) { if (key === 'idgate.app') throw new DOMException('Test quota exhausted', 'QuotaExceededError'); return original.call(this, key, value) }
  })
  await failStorage()
  await page.getByRole('button', { name: 'Send link request', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Your entries are kept')
  await expect(page.getByLabel('V.Code 1 value', { exact: true })).toHaveValue('KEEP-0001')
  expect(await page.evaluate(() => { const state = (window as any).links19.getState(); return [state.linkRequests.length, state.virtual('link19-target').links.length] })).toEqual([0, 0])
  await page.evaluate(() => (window as any).restore19Storage())
  await page.getByRole('button', { name: 'Send link request', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Link request sent')
  await page.evaluate(() => (window as any).links19.getState().signIn('link19-alpha'))
  await go(page, '/directory')
  await failStorage()
  await page.getByRole('button', { name: 'Accept', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('could not')
  expect(await page.evaluate(() => { const state = (window as any).links19.getState(); return [state.linkRequests[0].status, state.virtual('link19-target').links[0].status] })).toEqual(['pending', 'waiting'])
  await page.evaluate(() => (window as any).restore19Storage())
  await page.getByRole('button', { name: 'Accept', exact: true }).click()
  expect(await page.evaluate(() => { const state = (window as any).links19.getState(); return [state.linkRequests.length, state.linkRequests[0].status, state.virtual('link19-target').links[0].status] })).toEqual([1, 'accepted', 'active'])
})

test('node and group routing use whole active host assignments, never mixed hosts, historic hosts or explicit-empty legacy fallback', async ({ page }) => {
  const result = await page.evaluate(() => {
    const store = (window as any).links19, get = () => store.getState(), target = get().virtual('link19-target')
    const links = [
      { normalId: 'link19-alpha', status: 'active', structure: { corporate: 'corporate-a', organization: 'organization-a' } },
      { normalId: 'link19-beta', status: 'active', structure: { corporate: 'corporate-b', organization: 'organization-b' } },
      { normalId: 'link19-former', status: 'unlinked', structure: { corporate: 'link19-legacy' } },
    ]
    store.setState({ virtuals: [{ ...target, status: 'active', linkedNormalId: 'link19-alpha', links }], groups: [
      { id: 'whole-host', entityId: 'link19-org', corporateNodeId: 'corporate-a', organizationNodeId: 'organization-a' },
      { id: 'mixed-host', entityId: 'link19-org', corporateNodeId: 'corporate-a', organizationNodeId: 'organization-b' },
    ] })
    const matched = get().groupRecipients('whole-host'), mixed = get().groupRecipients('mixed-host'), a = get().nodeRecipients('corporate-root'), former = get().nodeRecipients('link19-legacy'), missing = get().nodeRecipients('missing')
    store.setState({ virtuals: [{ ...get().virtual('link19-target'), links: [{ normalId: 'link19-alpha', status: 'active', structure: {} }] }] })
    const empty = get().nodeRecipients('link19-legacy')
    store.setState({ virtuals: [{ ...get().virtual('link19-target'), links: [{ normalId: 'link19-alpha', status: 'active' }] }] })
    const legacy = get().nodeRecipients('link19-legacy')
    store.setState({ virtuals: [{ ...get().virtual('link19-target'), entityId: 'foreign-org' }] })
    return { matched, mixed, a, former, missing, empty, legacy, foreign: get().nodeRecipients('link19-legacy') }
  })
  const role = [{ kind: 'virtual', virtualId: 'link19-target' }]
  expect(result).toEqual({ matched: role, mixed: [], a: role, former: [], missing: [], empty: [], legacy: role, foreign: [] })
})

test('virtual entity creation and editing hide node fields and legacy codes while preserving stored data', async ({ page }) => {
  await go(page, '/settings/entity/link19-org')
  await page.getByRole('button', { name: /^Virtual Entity/ }).click()
  await page.getByPlaceholder('Search virtual entities…').fill('Reusable')
  await page.getByRole('button', { name: 'Display', exact: true }).click()
  let dialog = page.getByRole('dialog')
  for (const text of ['Position code', 'Additional codes', 'Corporate Structure', 'LEGACY-EXTRA']) await expect(dialog.getByText(text, { exact: true })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('combobox')).toHaveCount(3)
  await expect(dialog.getByRole('combobox', { name: 'Corporate Structure', exact: true })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  expect(await page.evaluate(() => (window as any).links19.getState().virtual('link19-target'))).toMatchObject({ structure: { corporate: 'link19-legacy' }, positionCode: 'LEGACY-POSITION', additionalCodes: ['LEGACY-EXTRA'] })
  await page.getByRole('button', { name: 'Add virtual entity', exact: true }).click()
  await expect(page.getByRole('dialog').getByRole('combobox', { name: 'Corporate Structure', exact: true })).toHaveCount(0)
})

for (const lang of ['en', 'ar']) test('link fields and saved account data fit 320px in ' + lang, async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 780 })
  await go(page, '/settings')
  if (lang === 'ar') { await page.locator('#pref-theme').selectOption('dark'); await page.locator('#pref-lang').selectOption('ar') }
  await go(page, '/settings/link-position')
  await expect(page.getByTestId('virtual-account-codes')).toBeVisible()
  await page.getByTestId('virtual-code-1').getByRole('textbox').last().fill('A'.repeat(500))
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: info.outputPath('link-fields-' + lang + '.png') })
  await page.evaluate(() => {
    const store = (window as any).links19, state = store.getState()
    state.requestLink('link19-org', 'link19-target', 'link19-alpha', { structure: { corporate: 'corporate-a' }, vCodes: [{ slot: 1, title: 'Reference'.repeat(8), value: 'X'.repeat(500) }] })
    store.getState().signIn('link19-alpha')
    store.getState().respondLinkRequest(store.getState().linkRequests[0].id, 'accepted')
  })
  await go(page, '/settings/personal')
  await expect(page.getByTestId('saved-virtual-code-1')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByTestId('saved-virtual-code-1').scrollIntoViewIfNeeded()
  await page.screenshot({ path: info.outputPath('link-master-data-' + lang + '.png') })
})

test('feature-off restores virtual-entity node fields and hides link metadata without deleting it', async ({ page }) => {
  await page.evaluate(() => {
    const store = (window as any).links19
    store.setState({ virtuals: store.getState().virtuals.map((role: any) => role.id === 'link19-target' ? { ...role, entityClass: 'vendor' } : role) })
    store.getState().requestLink('link19-org', 'link19-target', 'link19-alpha', { structure: { corporate: 'corporate-a' }, vCodes: [{ slot: 1, title: 'Preserved', value: '0009' }] })
  })
  await page.route('**/src/lib/concept19.ts*', route => route.fulfill({ contentType: 'application/javascript', body: 'export const CONCEPT_19_ENABLED = false' }))
  await page.reload({ waitUntil: 'domcontentloaded' }); await bind(page)
  await go(page, '/settings/link-position')
  await expect(page.getByTestId('virtual-account-codes')).toHaveCount(0)
  await go(page, '/settings/entity/link19-org')
  await page.getByRole('button', { name: /^Virtual Entity/ }).click()
  await page.getByPlaceholder('Search virtual entities…').fill('Reusable')
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await expect(page.getByRole('dialog').getByRole('combobox', { name: 'Corporate Structure', exact: true })).toHaveValue('link19-legacy')
  await expect(page.getByRole('dialog').getByRole('combobox', { name: /^Entity Class/ })).toHaveValue('vendor')
  await page.getByRole('dialog').getByRole('combobox', { name: 'Corporate Structure', exact: true }).selectOption('corporate-b')
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click()
  expect(await page.evaluate(() => (window as any).links19.getState().virtual('link19-target'))).toMatchObject({ entityClass: 'vendor', structure: { corporate: 'corporate-b' } })
  expect(await page.evaluate(() => (window as any).links19.getState().virtual('link19-target').links[0])).toMatchObject({ structure: { corporate: 'corporate-a' }, vCodes: [{ slot: 1, title: 'Preserved', value: '0009' }] })
})
