import { test, expect, type Page } from '@playwright/test'

test.use({ hasTouch: true })

async function attachStore(page: Page) {
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/store/index.ts')).at(-1) ?? '/src/store/index.ts'
    const { useStore } = await import(url)
    ;(window as any).quickAccessStore = useStore
  })
}

async function saveSuggestedShortcuts(page: Page) {
  await page.evaluate(() => {
    ;(window as any).quickAccessStore.getState().setQuickAccess(['directory', 'wallet', 'find-vacancy'])
  })
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { isolated: true } }))
  await page.route('**/api/presence**', route => route.fulfill({ json: { now: Date.now(), people: {} } }))
  await page.route('**/api/state**', route => route.fulfill({ status: 404, json: {} }))
  await page.route('**/api/egypt-news**', route => route.fulfill({ json: { items: [] } }))
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor()
  await attachStore(page)
  await page.evaluate(() => {
    const store = (window as any).quickAccessStore
    store.getState().signIn('n_hossam')
    store.setState({ quickAccessByNormal: {} })
  })
})

test('first use stays empty across reload; saved preferences sanitize IDs, stay per person and ignore signed-out writes', async ({ page }) => {
  const sidebar = page.locator('.classic-sidebar')
  await expect(sidebar.getByRole('button', { name: /Add your shortcuts/ })).toBeVisible()
  expect(await page.evaluate(() => (window as any).quickAccessStore.getState().selectedQuickAccess())).toEqual([])
  await page.reload({ waitUntil: 'domcontentloaded' })
  await attachStore(page)
  await expect(sidebar.getByRole('button', { name: /Add your shortcuts/ })).toBeVisible()
  const result = await page.evaluate(async () => {
    const { QUICK_ACCESS_ITEMS, DEFAULT_QUICK_ACCESS_IDS, SUGGESTED_QUICK_ACCESS_IDS } = await import('/src/data/quickAccess.ts')
    const store = (window as any).quickAccessStore; const get = () => store.getState()
    const directory = QUICK_ACCESS_ITEMS.find((item: any) => item.to === '/directory')!.id
    const wallet = QUICK_ACCESS_ITEMS.find((item: any) => item.to.includes('/wallet'))!.id
    const defaultsStable = get().selectedQuickAccess() === get().selectedQuickAccess()
    const firstDefaults = [...get().selectedQuickAccess()]
    get().setQuickAccess([directory, wallet, directory, 'unknown-shortcut', '__proto__'])
    const first = [...get().selectedQuickAccess()]
    get().signIn('n_sara')
    const secondDefaults = [...get().selectedQuickAccess()]
    get().setQuickAccess([wallet])
    get().signIn('n_hossam')
    return { defaultsStable, firstDefaults, expected: [directory, wallet], first, secondDefaults, defaults: DEFAULT_QUICK_ACCESS_IDS, suggestions: SUGGESTED_QUICK_ACCESS_IDS,
      restored: get().selectedQuickAccess(), other: get().quickAccessByNormal.n_sara }
  })
  expect(result.defaultsStable).toBe(true)
  expect(result.defaults).toEqual([])
  expect(result.firstDefaults).toEqual([])
  expect(result.suggestions).toEqual(['directory', 'wallet', 'find-vacancy'])
  expect(result.first).toEqual(result.expected)
  expect(result.restored).toEqual(result.expected)
  expect(result.secondDefaults).toEqual([])
  expect(result.other).toEqual([result.expected[1]])
  await page.reload({ waitUntil: 'domcontentloaded' })
  await attachStore(page)
  expect(await page.evaluate(() => (window as any).quickAccessStore.getState().selectedQuickAccess())).toEqual(result.expected)
  const signedOut = await page.evaluate(() => {
    const store = (window as any).quickAccessStore; const get = () => store.getState()
    const before = JSON.stringify(get().quickAccessByNormal)
    get().logout(); get().setQuickAccess([])
    return before === JSON.stringify(get().quickAccessByNormal)
  })
  expect(signedOut).toBe(true)
})

test('snapshot normalization preserves saved lists and explicit empty selections across reload', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/store/index.ts')).at(-1) ?? '/src/store/index.ts'
    const { normalizeData } = await import(url)
    const store = (window as any).quickAccessStore; const get = () => store.getState()
    get().setQuickAccess([])
    const snapshot = JSON.parse(localStorage.getItem('idgate.app')!).state
    const normalized = normalizeData(structuredClone(snapshot))
    const savedSnapshot = normalizeData({ ...structuredClone(snapshot), quickAccessByNormal: { n_hossam: ['directory', 'wallet', 'find-vacancy'], n_sara: ['groups', 'wallet'] } })
    delete snapshot.quickAccessByNormal
    const oldSnapshot = normalizeData(snapshot)
    return { empty: normalized.quickAccessByNormal.n_hossam, saved: savedSnapshot.quickAccessByNormal, oldDefaults: oldSnapshot.quickAccessByNormal }
  })
  expect(result.empty).toEqual([])
  expect(result.saved).toEqual({ n_hossam: ['directory', 'wallet', 'find-vacancy'], n_sara: ['groups', 'wallet'] })
  expect(result.oldDefaults).toEqual({})
  await page.reload({ waitUntil: 'domcontentloaded' })
  await attachStore(page)
  expect(await page.evaluate(() => (window as any).quickAccessStore.getState().selectedQuickAccess())).toEqual([])
})

test('device sync preserves each person’s order and reports conflicting changes to the same selection', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { mergeWorld } = await import('/src/lib/syncMerge.ts')
    const base = { quickAccessByNormal: { n_hossam: ['directory', 'wallet', 'find-vacancy'] } }
    const mine = { quickAccessByNormal: { n_hossam: ['wallet', 'directory', 'find-vacancy'] } }
    const theirs = { quickAccessByNormal: { n_hossam: ['find-vacancy', 'directory', 'wallet'] } }
    return {
      firstSaves: mergeWorld({}, { quickAccessByNormal: { n_hossam: ['wallet', 'directory'] } }, { quickAccessByNormal: { n_sara: ['find-vacancy', 'wallet'] } }),
      conflict: mergeWorld(base, mine, theirs),
      empty: mergeWorld(base, base, { quickAccessByNormal: { n_hossam: [] } }),
    }
  })
  expect(result.firstSaves).toEqual({ data: { quickAccessByNormal: { n_hossam: ['wallet', 'directory'], n_sara: ['find-vacancy', 'wallet'] } }, conflicts: [] })
  expect(result.conflict.conflicts).toEqual(['quickAccessByNormal.n_hossam'])
  expect(result.conflict.data.quickAccessByNormal.n_hossam).toEqual(['wallet', 'directory', 'find-vacancy'])
  expect(result.empty).toEqual({ data: { quickAccessByNormal: { n_hossam: [] } }, conflicts: [] })
})

test('customization adds, removes and reorders shortcuts transactionally; cancel, empty and reset survive reload', async ({ page }) => {
  const sidebar = page.locator('.classic-sidebar')
  const open = () => sidebar.getByRole('button', { name: 'Customize quick access', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Customize quick access', exact: true })
  const saved = () => page.evaluate(() => (window as any).quickAccessStore.getState().selectedQuickAccess())
  const order = () => dialog.locator('[data-shortcut-id]').evaluateAll(rows => rows.map(row => row.getAttribute('data-shortcut-id')))
  await expect(sidebar.getByRole('button', { name: /Add your shortcuts/ })).toBeVisible()
  await open()
  await expect(dialog.getByRole('button', { name: 'Save shortcuts', exact: true })).toBeDisabled()
  expect(await order()).toEqual([])
  await dialog.getByRole('button', { name: 'Reset suggestions', exact: true }).click()
  expect(await order()).toEqual(['directory', 'wallet', 'find-vacancy'])
  expect(await saved()).toEqual([])
  await expect(dialog.getByRole('button', { name: 'Move Directory up', exact: true })).toBeDisabled()
  await expect(dialog.getByRole('button', { name: 'Move Find Vacancy down', exact: true })).toBeDisabled()
  await dialog.getByRole('button', { name: 'Saved posts', exact: true }).focus()
  await page.keyboard.press('Enter')
  await dialog.getByRole('button', { name: 'Move Saved posts up', exact: true }).click()
  await dialog.getByRole('button', { name: 'Remove Credential Wallet', exact: true }).click()
  await dialog.getByRole('button', { name: 'Move Directory down', exact: true }).focus()
  await page.keyboard.press('Enter')
  expect(await order()).toEqual(['saved-posts', 'directory', 'find-vacancy'])
  expect(await saved()).toEqual([])
  await dialog.getByRole('button', { name: 'Save shortcuts', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(await saved()).toEqual(['saved-posts', 'directory', 'find-vacancy'])
  const navigation = sidebar.getByRole('navigation', { name: 'Quick access', exact: true })
  expect(await navigation.getByRole('link').allTextContents()).toEqual(['Saved posts', 'Directory', 'Find Vacancy'])
  await open()
  await dialog.getByRole('button', { name: 'Remove Saved posts', exact: true }).click()
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  expect(await saved()).toEqual(['saved-posts', 'directory', 'find-vacancy'])
  await open()
  await dialog.getByRole('button', { name: 'Clear all', exact: true }).click()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  expect(await saved()).toEqual(['saved-posts', 'directory', 'find-vacancy'])
  await open()
  await dialog.getByRole('button', { name: 'Clear all', exact: true }).click()
  await dialog.getByRole('button', { name: 'Save shortcuts', exact: true }).click()
  await page.reload({ waitUntil: 'domcontentloaded' })
  await attachStore(page)
  expect(await saved()).toEqual([])
  await expect(sidebar.getByRole('button', { name: /Add your shortcuts/ })).toBeVisible()
  await open()
  await dialog.getByRole('button', { name: 'Reset suggestions', exact: true }).click()
  await dialog.getByRole('button', { name: 'Save shortcuts', exact: true }).click()
  expect(await saved()).toEqual(['directory', 'wallet', 'find-vacancy'])
  await navigation.getByRole('link', { name: 'Directory', exact: true }).click()
  await expect(page.locator('main')).toHaveAttribute('data-route', '/directory')
  await expect(navigation.getByRole('link', { name: 'Directory', exact: true })).toHaveAttribute('aria-current', 'page')
})

test('the current-page pin toggles without duplicates, reloads and changes only the signed-in person', async ({ page }, info) => {
  await saveSuggestedShortcuts(page)
  const sidebar = page.locator('.classic-sidebar')
  await sidebar.getByRole('navigation', { name: 'Quick access', exact: true }).getByRole('link', { name: 'Directory', exact: true }).click()
  await expect(page.locator('main')).toHaveAttribute('data-route', '/directory')
  const remove = page.getByRole('button', { name: 'Remove Directory from quick access', exact: true })
  const add = page.getByRole('button', { name: 'Add Directory to quick access', exact: true })
  await expect(remove).toHaveAttribute('aria-pressed', 'true')
  await remove.click()
  await expect(add).toHaveAttribute('aria-pressed', 'false')
  await expect(sidebar.getByRole('link', { name: 'Directory', exact: true })).toHaveCount(0)
  await add.click()
  await remove.click()
  await add.click()
  const expected = ['wallet', 'find-vacancy', 'directory']
  expect(await page.evaluate(() => (window as any).quickAccessStore.getState().selectedQuickAccess())).toEqual(expected)
  await expect(sidebar.getByRole('link', { name: 'Directory', exact: true })).toHaveCount(1)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await attachStore(page)
  await expect(remove).toHaveAttribute('aria-pressed', 'true')
  expect(await page.evaluate(() => (window as any).quickAccessStore.getState().selectedQuickAccess())).toEqual(expected)
  await page.evaluate(() => { (window as any).quickAccessStore.getState().signIn('n_sara') })
  await expect(add).toHaveAttribute('aria-pressed', 'false')
  await expect(sidebar.getByRole('button', { name: /Add your shortcuts/ })).toBeVisible()
  await add.click()
  const isolated = await page.evaluate(() => (window as any).quickAccessStore.getState().quickAccessByNormal)
  expect(isolated.n_sara).toEqual(['directory'])
  expect(isolated.n_hossam).toEqual(expected)
  await page.evaluate(() => { (window as any).quickAccessStore.getState().signIn('n_hossam') })
  await page.screenshot({ path: info.outputPath('quick-access-desktop-sidebar.png') })
  await sidebar.getByRole('button', { name: 'Customize quick access', exact: true }).click()
  await page.screenshot({ path: info.outputPath('quick-access-desktop-manager.png') })
})

test('full browser storage rolls back the visible preference and leaves the draft available to retry', async ({ page }) => {
  await page.locator('.classic-sidebar').getByRole('button', { name: 'Customize quick access', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Customize quick access', exact: true })
  await dialog.getByRole('button', { name: 'Saved posts', exact: true }).click()
  const persisted = await page.evaluate(() => {
    const before = localStorage.getItem('idgate.app')
    const setItem = Storage.prototype.setItem
    ;(window as any).restoreQuickAccessStorage = () => { Storage.prototype.setItem = setItem }
    Storage.prototype.setItem = function(key, value) {
      if (key === 'idgate.app') throw new DOMException('Simulated full browser storage', 'QuotaExceededError')
      return setItem.call(this, key, value)
    }
    return before
  })
  await dialog.getByRole('button', { name: 'Save shortcuts', exact: true }).click()
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('alert')).toContainText('Your browser could not save these shortcuts')
  expect(await page.evaluate(() => (window as any).quickAccessStore.getState().selectedQuickAccess())).toEqual([])
  expect(await page.evaluate(() => localStorage.getItem('idgate.app'))).toBe(persisted)
  await expect(dialog.getByRole('button', { name: 'Saved posts', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(dialog.getByRole('button', { name: 'Save shortcuts', exact: true })).toBeEnabled()
  await page.evaluate(() => { (window as any).restoreQuickAccessStorage() })
  await dialog.getByRole('button', { name: 'Save shortcuts', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await attachStore(page)
  expect(await page.evaluate(() => (window as any).quickAccessStore.getState().selectedQuickAccess())).toEqual(['saved-posts'])
})

test('search narrows the catalog, supports Arabic terms and exposes no debug or hidden Tools', async ({ page }) => {
  await page.locator('.classic-sidebar').getByRole('button', { name: 'Customize quick access', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Customize quick access', exact: true })
  const catalogButtons = dialog.locator('.qa-catalog-item')
  const search = dialog.getByRole('textbox', { name: 'Search shortcuts', exact: true })
  await expect(dialog.locator('[data-shortcut-id]')).toHaveCount(0)
  expect(await page.evaluate(() => (window as any).quickAccessStore.getState().selectedQuickAccess())).toEqual([])
  await search.fill('wallet')
  await expect(catalogButtons).toHaveCount(1)
  await expect(catalogButtons.first()).toHaveAccessibleName('Credential Wallet')
  await search.fill('التفويض')
  await expect(catalogButtons).toHaveCount(1)
  await expect(catalogButtons.first()).toHaveAccessibleName('Delegation Share')
  for (const term of ['Note Store', 'مخزن الملاحظات']) {
    await search.fill(term)
    await expect(catalogButtons).toHaveCount(1)
    await expect(catalogButtons.first()).toHaveAccessibleName('Note Store')
    await expect(catalogButtons.first()).toHaveAttribute('aria-pressed', 'false')
  }
  await search.fill('there-is-no-such-page')
  await expect(catalogButtons).toHaveCount(0)
  await expect(dialog.getByText('No shortcuts match. Try another name.', { exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: 'Clear search', exact: true }).click()
  await expect(catalogButtons).toHaveCount(18)
  const routes = await page.evaluate(async () => {
    const { QUICK_ACCESS_ITEMS } = await import('/src/data/quickAccess.ts')
    return QUICK_ACCESS_ITEMS.map((item: any) => item.to)
  })
  expect(new Set(routes).size).toBe(routes.length)
  for (const route of ['/home', '/messages', '/notifications', '/tools', '/settings', '/tools/whatsapp']) expect(routes).not.toContain(route)
  for (const label of ['Calculator', 'Converter', 'Camera', 'Video', 'Location', 'WhatsApp test']) await expect(dialog.getByRole('button', { name: label, exact: true })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Note Store', exact: true }).click()
  await expect(dialog.locator('[data-shortcut-id="note-store"]')).toHaveCount(1)
  expect(await page.evaluate(() => (window as any).quickAccessStore.getState().selectedQuickAccess())).toEqual([])
  await dialog.getByRole('button', { name: 'Save shortcuts', exact: true }).click()
  const sidebar = page.locator('.classic-sidebar')
  await sidebar.getByRole('link', { name: 'Note Store', exact: true }).click()
  await expect(page.locator('main')).toHaveAttribute('data-route', '/settings/note-store')
  await page.reload({ waitUntil: 'domcontentloaded' }); await attachStore(page)
  expect(await page.evaluate(() => (window as any).quickAccessStore.getState().selectedQuickAccess())).toEqual(['note-store'])
  await page.getByRole('button', { name: 'Remove Note Store from quick access', exact: true }).click()
  await expect(sidebar.getByRole('button', { name: /Add your shortcuts/ })).toBeVisible()
  expect(await page.evaluate(() => (window as any).quickAccessStore.getState().selectedQuickAccess())).toEqual([])
})

test('workspace permissions disable unusable links without deleting preferences or hiding reader routes', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { QUICK_ACCESS_ITEMS } = await import('/src/data/quickAccess.ts')
    const { quickAccessAvailable } = await import('/src/lib/quickAccess.ts')
    const store = (window as any).quickAccessStore; const get = () => store.getState()
    const availability = () => Object.fromEntries(QUICK_ACCESS_ITEMS.map((item: any) => [item.id, quickAccessAvailable(item, get())]))
    const personal = availability()
    const role = get().virtuals.find((v: any) => v.entityId === 'e_nestle' && v.positionName === 'CEO')
    const full = { create: true, change: true, display: true, delete: true }
    const keys = ['tool.createVacancy', 'tool.idgateCode', 'admin.createLinkRequest', 'admin.group.display']
    store.setState({ profiles: [...get().profiles, { id: 'qa-shortcuts', entityId: role.entityId, name: 'QA shortcuts', permissions: Object.fromEntries(keys.map(key => [key, full])) }],
      virtuals: get().virtuals.map((v: any) => v.id === role.id ? { ...v, status: 'active', linkedNormalId: 'n_hossam', profileIds: ['qa-shortcuts'], links: [{ normalId: 'n_hossam', status: 'active' }, { normalId: 'n_sara', status: 'active' }] } : v) })
    get().setQuickAccess(['create-vacancy', 'directory', 'wallet', 'groups'])
    get().setActive({ kind: 'virtual', virtualId: role.id })
    const virtual = availability()
    ;(window as any).qaShortcutRole = role.id
    store.setState({ virtuals: get().virtuals.map((v: any) => v.id === role.id ? { ...v, linkedNormalId: 'n_sara', links: [{ normalId: 'n_hossam', status: 'blocked' }, { normalId: 'n_sara', status: 'active' }] } : v) })
    const blocked = Object.values(availability()).every(allowed => !allowed)
    store.setState({ virtuals: get().virtuals.map((v: any) => v.id === role.id ? { ...v, linkedNormalId: 'n_hossam', links: [{ normalId: 'n_hossam', status: 'active' }, { normalId: 'n_sara', status: 'active' }] } : v) })
    return { personal, virtual, blocked }
  })
  for (const id of ['directory', 'wallet', 'verify-credential', 'tawkeel', 'delegation-share', 'communication-areas']) {
    expect(result.personal[id], id).toBe(true)
    expect(result.virtual[id], id).toBe(true)
  }
  expect(result.personal['register-organization']).toBe(true)
  expect(result.virtual['register-organization']).toBe(false)
  for (const id of ['create-vacancy', 'link-request', 'idgate-code']) { expect(result.personal[id], id).toBe(false); expect(result.virtual[id], id).toBe(true) }
  expect(result.virtual.groups).toBe(true)
  expect(result.blocked).toBe(true)
  const sidebar = page.locator('.classic-sidebar')
  await expect(sidebar.getByRole('link', { name: 'Create Vacancy', exact: true })).toBeVisible()
  await page.evaluate(() => { (window as any).quickAccessStore.getState().setActive({ kind: 'normal', normalId: 'n_hossam' }) })
  await expect(sidebar.getByRole('link', { name: 'Create Vacancy', exact: true })).toHaveCount(0)
  await expect(sidebar.getByRole('button', { name: /^Create Vacancy — Not available/ })).toBeDisabled()
  expect(await page.evaluate(() => (window as any).quickAccessStore.getState().selectedQuickAccess())).toEqual(['create-vacancy', 'directory', 'wallet', 'groups'])
  await page.evaluate(() => { (window as any).quickAccessStore.getState().setActive({ kind: 'virtual', virtualId: (window as any).qaShortcutRole }) })
  await expect(sidebar.getByRole('link', { name: 'Create Vacancy', exact: true })).toBeVisible()
})

test('switching the person or workspace closes the manager and discards its draft without leaking shortcuts', async ({ page }) => {
  const sidebar = page.locator('.classic-sidebar')
  const dialog = page.getByRole('dialog', { name: 'Customize quick access', exact: true })
  await page.evaluate(() => { (window as any).quickAccessStore.getState().setQuickAccess(['directory', 'saved-posts']) })
  await sidebar.getByRole('button', { name: 'Customize quick access', exact: true }).click()
  await dialog.getByRole('button', { name: 'Groups', exact: true }).click()
  await page.evaluate(() => { (window as any).quickAccessStore.getState().signIn('n_sara') })
  await expect(dialog).toHaveCount(0)
  await expect(sidebar.getByRole('button', { name: /Add your shortcuts/ })).toBeVisible()
  expect(await sidebar.getByRole('navigation', { name: 'Quick access', exact: true }).getByRole('link').allTextContents()).toEqual([])
  await page.evaluate(() => { (window as any).quickAccessStore.getState().signIn('n_hossam') })
  expect(await page.evaluate(() => (window as any).quickAccessStore.getState().selectedQuickAccess())).toEqual(['directory', 'saved-posts'])
  await sidebar.getByRole('button', { name: 'Customize quick access', exact: true }).click()
  await dialog.getByRole('button', { name: 'Clear all', exact: true }).click()
  await page.evaluate(() => {
    const get = (window as any).quickAccessStore.getState
    get().setActive({ kind: 'virtual', virtualId: get().virtuals.find((v: any) => v.entityId === 'e_nestle' && v.positionName === 'CEO').id })
  })
  await expect(dialog).toHaveCount(0)
  expect(await page.evaluate(() => (window as any).quickAccessStore.getState().selectedQuickAccess())).toEqual(['directory', 'saved-posts'])
  await sidebar.getByRole('button', { name: 'Customize quick access', exact: true }).click()
  await dialog.getByRole('button', { name: 'Clear all', exact: true }).click()
  await page.evaluate(() => {
    const store = (window as any).quickAccessStore; const state = store.getState()
    const roleId = state.active.virtualId
    store.setState({ normalId: 'n_sara', virtuals: state.virtuals.map((v: any) => v.id === roleId ? { ...v, links: [...v.links.filter((link: any) => link.normalId !== 'n_sara'), { normalId: 'n_sara', status: 'active' }] } : v) })
  })
  await expect(dialog).toHaveCount(0)
  expect(await page.evaluate(() => (window as any).quickAccessStore.getState().quickAccessByNormal.n_hossam)).toEqual(['directory', 'saved-posts'])
  expect(await page.evaluate(() => (window as any).quickAccessStore.getState().selectedQuickAccess())).toEqual([])
})

for (const language of ['en', 'ar']) test('320px touch ' + language + ' navigation, all-shortcut manager and dark layout fit without horizontal scrolling', async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 740 })
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message))
  const ar = language === 'ar'
  if (ar) await page.evaluate(async () => {
    const { useI18n } = await import(performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/i18n/index.ts')).at(-1) ?? '/src/i18n/index.ts'); const { useTheme } = await import('/src/theme.ts')
    useI18n.getState().setLang('ar'); useTheme.getState().setTheme('dark')
  })
  const fits = async () => expect(await page.evaluate(() => [document.documentElement, ...document.querySelectorAll('main, header, [role="dialog"], .qa-manager, .qa-selected-list, .qa-catalog, .qa-footer')].filter(element => element.getClientRects().length).every(element => element.scrollWidth <= element.clientWidth + 2))).toBe(true)
  await page.getByRole('button', { name: ar ? /^فتح التنقل/ : /^Open navigation/ }).tap()
  const drawer = page.getByRole('dialog', { name: ar ? 'مساحة عملك' : 'Your workspace', exact: true })
  const manager = page.getByRole('dialog', { name: ar ? 'تخصيص الوصول السريع' : 'Customize quick access', exact: true })
  await expect(drawer).toBeVisible(); await fits()
  await expect(drawer.getByRole('button', { name: ar ? /أضف اختصاراتك/ : /Add your shortcuts/ })).toBeVisible()
  await drawer.getByRole('button', { name: ar ? 'تخصيص الوصول السريع' : 'Customize quick access', exact: true }).tap()
  await expect(manager.locator('[data-shortcut-id]')).toHaveCount(0)
  await manager.getByRole('button', { name: ar ? 'استعادة المقترحات' : 'Reset suggestions', exact: true }).tap()
  await manager.getByRole('button', { name: ar ? 'حفظ الاختصارات' : 'Save shortcuts', exact: true }).tap()
  await expect(manager).toHaveCount(0)
  await expect(drawer).toBeVisible()
  await drawer.getByRole('navigation', { name: ar ? 'الوصول السريع' : 'Quick access', exact: true }).getByRole('link', { name: ar ? 'الدليل' : 'Directory', exact: true }).tap()
  await expect(drawer).toHaveCount(0)
  await expect(page.locator('main')).toHaveAttribute('data-route', '/directory')
  await expect(page.getByRole('button', { name: ar ? 'إزالة الدليل من الوصول السريع' : 'Remove Directory from quick access', exact: true })).toBeVisible()
  await fits()
  await page.evaluate(async () => {
    const { QUICK_ACCESS_ITEMS } = await import('/src/data/quickAccess.ts')
    ;(window as any).quickAccessStore.getState().setQuickAccess(QUICK_ACCESS_ITEMS.map((item: any) => item.id))
  })
  await page.getByRole('button', { name: ar ? /^فتح التنقل/ : /^Open navigation/ }).tap()
  await drawer.getByRole('button', { name: ar ? 'تخصيص الوصول السريع' : 'Customize quick access', exact: true }).tap()
  await expect(drawer).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(1)
  await expect(manager.locator('[data-shortcut-id]')).toHaveCount(18)
  await fits()
  await manager.getByRole('button', { name: ar ? 'إزالة الدليل' : 'Remove Directory', exact: true }).tap()
  await fits()
  await page.screenshot({ path: info.outputPath('quick-access-320-' + language + '.png') })
  await manager.getByRole('textbox', { name: ar ? 'البحث عن الاختصارات' : 'Search shortcuts', exact: true }).fill(ar ? 'الدليل' : 'Directory')
  const directory = manager.getByRole('button', { name: ar ? 'الدليل' : 'Directory', exact: true })
  await expect(directory).toHaveAttribute('aria-pressed', 'false')
  await directory.tap()
  await expect(directory).toHaveAttribute('aria-pressed', 'true')
  await manager.getByRole('textbox', { name: ar ? 'البحث عن الاختصارات' : 'Search shortcuts', exact: true }).fill(ar ? 'مخزن الملاحظات' : 'Note Store')
  const notes = manager.getByRole('button', { name: ar ? 'مخزن الملاحظات' : 'Note Store', exact: true })
  await expect(manager.locator('.qa-catalog-item')).toHaveCount(1)
  await expect(notes).toHaveAttribute('aria-pressed', 'true')
  await notes.tap()
  await expect(notes).toHaveAttribute('aria-pressed', 'false')
  await notes.tap()
  await expect(notes).toHaveAttribute('aria-pressed', 'true')
  await fits()
  await page.screenshot({ path: info.outputPath('quick-access-catalog-320-' + language + '.png') })
  await manager.getByRole('button', { name: ar ? 'حفظ الاختصارات' : 'Save shortcuts', exact: true }).tap()
  await expect(manager).toHaveCount(0)
  const saved = await page.evaluate(() => (window as any).quickAccessStore.getState().selectedQuickAccess())
  expect(saved).toHaveLength(18); expect(saved.at(-1)).toBe('note-store')
  await expect(drawer).toBeVisible()
  await drawer.getByRole('link', { name: ar ? 'مخزن الملاحظات' : 'Note Store', exact: true }).tap()
  await expect(drawer).toHaveCount(0)
  await expect(page.locator('main')).toHaveAttribute('data-route', '/settings/note-store')
  await fits()
  expect(errors).toEqual([])
})

/** Models sync apply in this isolated context; the shared-state API is blocked above. */
async function applySyncedShortcuts(page: Page, ids: string[]) {
  await page.evaluate(ids => {
    const store = (window as any).quickAccessStore
    const state = store.getState()
    store.setState({ quickAccessByNormal: { ...state.quickAccessByNormal, [state.normalId]: ids } })
  }, ids)
}

test('an untouched shortcut manager adopts synchronized choices and keeps remote empty selections', async ({ page }) => {
  await page.locator('.classic-sidebar').getByRole('button', { name: 'Customize quick access', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Customize quick access', exact: true })
  const save = dialog.getByRole('button', { name: 'Save shortcuts', exact: true })
  const order = () => dialog.locator('[data-shortcut-id]').evaluateAll(rows => rows.map(row => row.getAttribute('data-shortcut-id')))
  await expect(save).toBeDisabled()
  await applySyncedShortcuts(page, ['wallet'])
  await expect.poll(order).toEqual(['wallet'])
  await expect(save).toBeDisabled()
  await expect(dialog.getByRole('alert')).toHaveCount(0)
  await applySyncedShortcuts(page, [])
  await expect(dialog.locator('[data-shortcut-id]')).toHaveCount(0)
  await expect(save).toBeDisabled()
  await expect(dialog.getByRole('alert')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  await page.reload({ waitUntil: 'domcontentloaded' })
  await attachStore(page)
  expect(await page.evaluate(() => (window as any).quickAccessStore.getState().selectedQuickAccess())).toEqual([])
})

test('a dirty shortcut manager preserves its draft and loads newer choices only after review', async ({ page }) => {
  await saveSuggestedShortcuts(page)
  await page.locator('.classic-sidebar').getByRole('button', { name: 'Customize quick access', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Customize quick access', exact: true })
  const save = dialog.getByRole('button', { name: 'Save shortcuts', exact: true })
  const order = () => dialog.locator('[data-shortcut-id]').evaluateAll(rows => rows.map(row => row.getAttribute('data-shortcut-id')))
  await dialog.getByRole('button', { name: 'Remove Credential Wallet', exact: true }).click()
  await expect.poll(order).toEqual(['directory', 'find-vacancy'])
  await applySyncedShortcuts(page, ['wallet', 'groups'])
  await expect(dialog.getByRole('alert')).toContainText(/changed on another device/i)
  await expect(save).toBeDisabled()
  await expect.poll(order).toEqual(['directory', 'find-vacancy'])
  expect(await page.evaluate(() => (window as any).quickAccessStore.getState().selectedQuickAccess())).toEqual(['wallet', 'groups'])
  await dialog.getByRole('button', { name: 'Load latest shortcuts', exact: true }).click()
  await expect.poll(order).toEqual(['wallet', 'groups'])
  await expect(dialog.getByRole('alert')).toHaveCount(0)
  await expect(save).toBeDisabled()
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  expect(await page.evaluate(() => (window as any).quickAccessStore.getState().selectedQuickAccess())).toEqual(['wallet', 'groups'])
})

test('keeping a shortcut draft requires explicit save and rechecks synchronization before a stale click', async ({ page }) => {
  await saveSuggestedShortcuts(page)
  await page.locator('.classic-sidebar').getByRole('button', { name: 'Customize quick access', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Customize quick access', exact: true })
  const save = dialog.getByRole('button', { name: 'Save shortcuts', exact: true })
  const order = () => dialog.locator('[data-shortcut-id]').evaluateAll(rows => rows.map(row => row.getAttribute('data-shortcut-id')))
  const draft = ['directory', 'find-vacancy', 'wallet']
  await dialog.getByRole('button', { name: 'Move Find Vacancy up', exact: true }).click()
  await applySyncedShortcuts(page, ['wallet'])
  await expect(dialog.getByRole('alert')).toContainText(/changed on another device/i)
  await expect(save).toBeDisabled()
  await dialog.getByRole('button', { name: 'Keep my selection', exact: true }).click()
  await expect(dialog.getByRole('alert')).toHaveCount(0)
  await expect(save).toBeEnabled()
  await expect.poll(order).toEqual(draft)
  expect(await page.evaluate(() => (window as any).quickAccessStore.getState().selectedQuickAccess())).toEqual(['wallet'])

  // An update and a still-enabled DOM click in the same turn exercise the save
  // handler before React's effect can close that final race window.
  await save.evaluate(button => {
    const store = (window as any).quickAccessStore
    const state = store.getState()
    store.setState({ quickAccessByNormal: { ...state.quickAccessByNormal, [state.normalId]: ['groups'] } })
    ;(button as HTMLButtonElement).click()
  })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('alert')).toContainText(/changed on another device/i)
  await expect(save).toBeDisabled()
  await expect.poll(order).toEqual(draft)
  expect(await page.evaluate(() => (window as any).quickAccessStore.getState().selectedQuickAccess())).toEqual(['groups'])
  await dialog.getByRole('button', { name: 'Keep my selection', exact: true }).click()
  await expect(save).toBeEnabled()
  await save.click()
  await expect(dialog).toHaveCount(0)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await attachStore(page)
  expect(await page.evaluate(() => (window as any).quickAccessStore.getState().selectedQuickAccess())).toEqual(draft)
})
