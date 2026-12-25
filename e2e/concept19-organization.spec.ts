import { test, expect, type Page } from '@playwright/test'

async function bind(page: Page) {
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/store/index.ts')).at(-1) ?? '/src/store/index.ts'
    const { useStore } = await import(url)
    ;(window as any).org19 = useStore
  })
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    return route.fulfill({ status: path === '/api/state' ? 404 : 200, json: path === '/api/presence' ? { now: Date.now(), people: {} } : path === '/api/egypt-news' ? { items: [] } : {} })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor()
  await bind(page)
  await page.evaluate(() => {
    const store = (window as any).org19, state = store.getState()
    state.signIn('n_hossam')
    const template = state.entities.find((item: any) => item.id === 'e_nestle')
    store.setState({
      entities: [
        { ...template, id: 'qa-owned', commercialName: 'Own active organization', communicationAreaId: 'qa-owned-area', status: 'active', adminNormalId: 'n_hossam', managingDirectorNormalId: 'n_hossam' },
        { ...template, id: 'qa-foreign', commercialName: 'Foreign organization', communicationAreaId: 'qa-foreign-area', status: 'active', adminNormalId: 'n_sara', managingDirectorNormalId: 'n_sara' },
        { ...template, id: 'qa-draft', commercialName: 'Resumed draft', communicationAreaId: 'qa-foreign-area', status: 'draft', adminNormalId: 'n_hossam', managingDirectorNormalId: 'n_hossam' },
      ],
      communicationAreas: [
        { id: 'qa-owned-area', name: 'Own active area', createdByNormalId: 'n_sara' },
        { id: 'qa-foreign-area', name: 'Foreign active area', createdByNormalId: 'n_hossam' },
        { id: 'qa-fresh-area', name: 'My unused area', createdByNormalId: 'n_hossam' },
        { id: 'qa-others-fresh-area', name: 'Someone else unused area', createdByNormalId: 'n_sara' },
      ],
      virtuals: [], profiles: [], structures: [], positions: [], delegations: [], delegationShares: [], messages: [], linkRequests: [],
      active: { kind: 'normal', normalId: 'n_hossam' },
    })
  })
})

test('new organization areas exclude ordinary area membership and preserve only own administration or first-use areas', async ({ page }) => {
  await page.evaluate(() => { location.hash = '#/settings/entities/new' })
  const areas = page.getByLabel('Communication Area', { exact: false })
  await expect(areas.locator('option')).toHaveText(['Select area…', 'Own active area', 'My unused area'])
  const result = await page.evaluate(() => {
    const store = (window as any).org19, get = () => store.getState()
    const template = get().entity('qa-draft')
    const make = (areaId: string, patch = {}) => get().registerEntity({ ...template, communicationAreaId: areaId, ...patch })
    const foreign = make('qa-foreign-area'), unknown = make('missing'), otherCreator = make('qa-owned-area', { adminNormalId: 'n_sara' })
    const originalForeign = JSON.stringify(get().entity('qa-foreign'))
    get().updateEntity('qa-foreign', { adminNormalId: 'n_hossam', managingDirectorNormalId: 'n_hossam' })
    const takeoverBlocked = JSON.stringify(get().entity('qa-foreign')) === originalForeign
    const owned = make('qa-owned-area')
    get().updateEntity(owned, { communicationAreaId: 'qa-foreign-area' })
    const switchBlocked = get().entity(owned).communicationAreaId === 'qa-owned-area'
    get().updateEntity(owned, { adminNormalId: 'missing' })
    const missingAdminBlocked = get().entity(owned).adminNormalId === 'n_hossam'
    const first = make('qa-fresh-area'), second = make('qa-fresh-area')
    get().setActive({ kind: 'normal', normalId: 'n_sara' })
    const mismatch = make('qa-owned-area')
    get().setActive({ kind: 'virtual', virtualId: 'not-a-role' })
    const virtual = make('qa-owned-area')
    return { foreign, unknown, otherCreator, takeoverBlocked, owned: !!owned, switchBlocked, missingAdminBlocked, first: !!first, second, mismatch, virtual }
  })
  expect(result).toEqual({ foreign: '', unknown: '', otherCreator: '', takeoverBlocked: true, owned: true, switchBlocked: true, missingAdminBlocked: true, first: true, second: '', mismatch: '', virtual: '' })
})

test('failed organization saves restore the draft and leave an unused area eligible for retry', async ({ page }) => {
  const result = await page.evaluate(() => {
    const get = () => (window as any).org19.getState()
    const attempt = (action: () => void) => {
      const before = JSON.stringify(get().entities), original = Storage.prototype.setItem
      let failed = false
      try {
        Storage.prototype.setItem = function(key, value) {
          if (key === 'idgate.app') throw new DOMException('QA storage full', 'QuotaExceededError')
          original.call(this, key, value)
        }
        try { action() } catch { failed = true }
      } finally { Storage.prototype.setItem = original }
      return { failed, restored: JSON.stringify(get().entities) === before }
    }
    const create = () => get().registerEntity({ ...get().entity('qa-draft'), communicationAreaId: 'qa-fresh-area' })
    const registration = attempt(create), created = create()
    const edit = attempt(() => get().updateEntity(created, { commercialName: 'Failed rename' }))
    return { registration, created: !!created, edit, name: get().entity(created).commercialName }
  })
  expect(result).toEqual({ registration: { failed: true, restored: true }, created: true, edit: { failed: true, restored: true }, name: 'Resumed draft' })
})

test('an authorized legacy draft retains its selected area across resume and profile CRUD', async ({ page }) => {
  await page.evaluate(() => { location.hash = '#/settings/entities/new?draft=qa-draft&step=1' })
  await expect(page.getByLabel('Communication Area', { exact: false })).toHaveValue('qa-foreign-area')
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(page).toHaveURL(/step=2/)
  await page.evaluate(() => { location.hash = '#/settings' })
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible()
  await page.evaluate(() => { location.hash = '#/settings/entities/new?draft=qa-draft&step=4' })
  await expect(page.getByRole('heading', { name: 'Delegation Profile', exact: true })).toBeVisible()
  await page.getByLabel('Subject', { exact: true }).fill('Approve purchases')
  await page.getByLabel('Max. amount per subject', { exact: false }).fill('10000')
  await page.getByLabel('Number of authorization required', { exact: false }).fill('2')
  await page.getByRole('combobox', { name: 'Delegate others', exact: true }).selectOption('yes')
  await page.getByRole('button', { name: 'Add delegation', exact: true }).click()
  const profile = page.getByTestId('wizard-delegation-profile')
  await expect(profile).toHaveCount(1)
  const id = await page.evaluate(() => (window as any).org19.getState().delegations[0].id)
  await profile.getByRole('button', { name: 'Display', exact: true }).click()
  const dialog = page.getByRole('dialog')
  for (const text of ['Approve purchases', '10,000', '2', 'Yes']) await expect(dialog).toContainText(text)
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await profile.getByRole('button', { name: 'Edit', exact: true }).click()
  await dialog.getByRole('textbox', { name: /^Subject/ }).fill('Approve revised purchases')
  await dialog.getByLabel('Max. amount per subject', { exact: true }).fill('25000')
  await dialog.getByLabel('Number of authorization required', { exact: true }).fill('0')
  await expect(dialog.getByRole('button', { name: 'Save changes', exact: true })).toBeDisabled()
  await dialog.getByLabel('Number of authorization required', { exact: true }).fill('3')
  await dialog.getByRole('combobox', { name: 'Delegate others', exact: true }).selectOption('no')
  await dialog.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await page.reload({ waitUntil: 'domcontentloaded' }); await bind(page)
  const saved = await page.evaluate(() => (window as any).org19.getState().delegations[0])
  expect(saved).toMatchObject({ id, subject: 'Approve revised purchases', limitAmount: 25000, authorizationsRequired: 3, delegateOthers: false })
  await profile.getByRole('button', { name: 'Delete', exact: true }).click()
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(profile).toHaveCount(1)
  await profile.getByRole('button', { name: 'Delete', exact: true }).click()
  await dialog.getByRole('button', { name: 'Delete profile', exact: true }).click()
  await expect(profile).toHaveCount(0)
  await page.reload({ waitUntil: 'domcontentloaded' }); await bind(page)
  expect(await page.evaluate(() => (window as any).org19.getState().delegations.length)).toBe(0)
})

test('editing a legacy delegation keeps an untouched text limit and deletion uses the existing assignment cascade', async ({ page }) => {
  await page.evaluate(() => {
    const store = (window as any).org19, get = () => store.getState()
    get().addDelegation({ entityId: 'qa-draft', subject: 'Legacy authority', limit: 'Within approved budget', authorizationsRequired: 1 })
    const grant = { delegationId: get().delegations[0].id, subject: 'Legacy authority', limit: 'Within approved budget' }
    store.setState({ virtuals: [{ id: 'qa-role', entityId: 'qa-draft', positionName: 'Service Manager', positionId: 'qa-position', structure: {}, profileIds: [], delegationSubjects: ['Legacy authority'], delegationLimits: ['Within approved budget'], linkedNormalId: null, status: 'unlinked', duration: { open: true }, links: [{ normalId: 'n_sara', status: 'waiting', delegations: [grant] }] }] })
    location.hash = '#/settings/entities/new?draft=qa-draft&step=4'
  })
  const profile = page.getByTestId('wizard-delegation-profile')
  await profile.getByRole('button', { name: 'Edit', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox', { name: /^Subject/ }).fill('Renamed legacy authority')
  await dialog.getByRole('button', { name: 'Save changes', exact: true }).click()
  const updated = await page.evaluate(() => {
    const state = (window as any).org19.getState()
    return { profile: state.delegations[0], grant: state.virtuals[0].links[0].delegations[0] }
  })
  expect(updated.profile).toMatchObject({ subject: 'Renamed legacy authority', limit: 'Within approved budget' })
  expect(updated.grant).toMatchObject({ subject: 'Renamed legacy authority', limit: 'Within approved budget' })
  await profile.getByRole('button', { name: 'Delete', exact: true }).click()
  await dialog.getByRole('button', { name: 'Delete profile', exact: true }).click()
  const remaining = await page.evaluate(() => (window as any).org19.getState().virtuals[0])
  expect(remaining.delegationSubjects).toEqual([])
  expect(remaining.links[0].delegations).toEqual([])
})

test('failed profile saves retain the entered fields and leave add, edit and delete unchanged for retry', async ({ page }) => {
  await page.evaluate(() => {
    const original = Storage.prototype.setItem
    ;(window as any).blockDelegationSave = true
    Storage.prototype.setItem = function(key, value) {
      if (key === 'idgate.app' && (window as any).blockDelegationSave) throw new DOMException('QA storage full', 'QuotaExceededError')
      original.call(this, key, value)
    }
    location.hash = '#/settings/entities/new?draft=qa-draft&step=4'
  })
  const profile = page.getByTestId('wizard-delegation-profile'), dialog = page.getByRole('dialog')
  await page.getByLabel('Subject', { exact: true }).fill('Retry profile')
  await page.getByRole('button', { name: 'Add delegation', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('could not be saved')
  await expect(page.getByLabel('Subject', { exact: true })).toHaveValue('Retry profile')
  await expect(profile).toHaveCount(0)
  await page.evaluate(() => { (window as any).blockDelegationSave = false })
  await page.getByRole('button', { name: 'Add delegation', exact: true }).click()
  await profile.getByRole('button', { name: 'Edit', exact: true }).click()
  await dialog.getByRole('textbox', { name: /^Subject/ }).fill('Retry edited profile')
  await page.evaluate(() => { (window as any).blockDelegationSave = true })
  await dialog.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('could not be saved')
  await expect(dialog.getByRole('textbox', { name: /^Subject/ })).toHaveValue('Retry edited profile')
  expect(await page.evaluate(() => (window as any).org19.getState().delegations[0].subject)).toBe('Retry profile')
  await page.evaluate(() => { (window as any).blockDelegationSave = false })
  await dialog.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(profile).toContainText('Retry edited profile')
  await profile.getByRole('button', { name: 'Delete', exact: true }).click()
  await page.evaluate(() => { (window as any).blockDelegationSave = true })
  await dialog.getByRole('button', { name: 'Delete profile', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('could not be saved')
  await expect(profile).toHaveCount(1)
  await page.evaluate(() => { (window as any).blockDelegationSave = false })
  await dialog.getByRole('button', { name: 'Delete profile', exact: true }).click()
  await expect(profile).toHaveCount(0)
})

test('a failed downstream share notice restores profiles, assignments, shares and messages in memory and storage', async ({ page }) => {
  const results = await page.evaluate(() => {
    const store = (window as any).org19, get = () => store.getState()
    get().addDelegation({ entityId: 'qa-draft', subject: 'Shared authority', limit: '1000' })
    const id = get().delegations[0].id, grant = { delegationId: id, subject: 'Shared authority', limit: '1000', validity: { open: true } }
    store.setState({ virtuals: [{ id: 'qa-role', entityId: 'qa-draft', positionName: 'Service Manager', positionId: 'qa-position', structure: {}, profileIds: [], delegationSubjects: ['Shared authority'], delegationLimits: ['1000'], linkedNormalId: 'n_hossam', status: 'active', duration: { open: true }, links: [{ normalId: 'n_hossam', status: 'active', delegations: [grant] }] }],
      delegationShares: [{ id: 'qa-share', sourceVirtualId: 'qa-role', sourceNormalId: 'n_hossam', sourceKey: 'link:' + id, sourceDelegationId: id, sourceSubject: 'Shared authority', sourceFingerprint: 'old', status: 'active', validity: { open: true }, history: [], from: { kind: 'virtual', virtualId: 'qa-role', hostNormalId: 'n_hossam' }, to: { kind: 'normal', normalId: 'n_sara' }, snapshot: { subject: 'Shared authority', limitText: '1000', validity: { open: true }, recipientName: 'Sara', recipientAddress: '', organization: 'QA organization', userName: 'Hossam', accountAddress: '' } }] })
    const fields = (state: any) => JSON.stringify([state.delegations, state.virtuals, state.delegationShares, state.messages])
    const attempt = (action: () => void) => {
      const before = fields(get()), original = Storage.prototype.setItem
      let writes = 0, error = ''
      try {
        Storage.prototype.setItem = function(key, value) {
          if (key === 'idgate.app' && ++writes === 3) throw new DOMException('QA notice save failed', 'QuotaExceededError')
          original.call(this, key, value)
        }
        try { action() } catch (cause) { error = (cause as Error).name }
      } finally { Storage.prototype.setItem = original }
      return { error, restored: fields(get()) === before, persisted: fields(JSON.parse(localStorage.getItem('idgate.app')!).state) === before }
    }
    return [attempt(() => get().updateDelegation(id, { subject: 'Changed authority' })), attempt(() => get().removeDelegation(id))]
  })
  expect(results).toEqual([{ error: 'QuotaExceededError', restored: true, persisted: true }, { error: 'QuotaExceededError', restored: true, persisted: true }])
})

for (const lang of ['en', 'ar']) test('delegation actions and dialogs fit 320px in ' + lang, async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 780 })
  await page.evaluate(() => {
    ;(window as any).org19.getState().addDelegation({ entityId: 'qa-draft', subject: 'A long delegation subject for accessible mobile profile editing and review', limit: '9000', limitAmount: 9000, authorizationsRequired: 2 })
    location.hash = '#/settings'
  })
  if (lang === 'ar') {
    await page.locator('#pref-theme').selectOption('dark')
    await page.locator('#pref-lang').selectOption('ar')
  }
  await page.evaluate(() => { location.hash = '#/settings/entities/new?draft=qa-draft&step=4' })
  const profile = page.getByTestId('wizard-delegation-profile')
  await profile.getByRole('button', { name: lang === 'en' ? 'Edit' : 'تعديل', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  expect(await page.evaluate(() => [document.documentElement, ...document.querySelectorAll('[role="dialog"]')].every(el => el.scrollWidth <= el.clientWidth + 2))).toBe(true)
  await page.screenshot({ path: info.outputPath('delegation-edit-' + lang + '.png') })
})

test('turning requirement 19 off restores prior area reuse and hides the new profile actions without removing data', async ({ page }) => {
  await page.route('**/src/lib/concept19.ts*', route => route.fulfill({ contentType: 'application/javascript', body: 'export const CONCEPT_19_ENABLED = false' }))
  await page.reload({ waitUntil: 'domcontentloaded' }); await bind(page)
  await page.evaluate(() => { location.hash = '#/settings/entities/new' })
  await expect(page.getByLabel('Communication Area', { exact: false }).locator('option')).toHaveText(['Select area…', 'Foreign active area', 'My unused area'])
  const registered = await page.evaluate(() => {
    const state = (window as any).org19.getState()
    state.addDelegation({ entityId: 'qa-draft', subject: 'Retained profile', limit: '500' })
    return state.registerEntity({ ...state.entity('qa-draft'), communicationAreaId: 'qa-foreign-area' })
  })
  expect(registered).toBeTruthy()
  await page.evaluate(() => { location.hash = '#/settings' })
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible()
  await page.evaluate(() => { location.hash = '#/settings/entities/new?draft=qa-draft&step=4' })
  const profile = page.getByTestId('wizard-delegation-profile')
  await expect(profile).toContainText('Retained profile')
  await expect(profile.getByRole('button')).toHaveCount(0)
  expect(await page.evaluate(() => (window as any).org19.getState().delegations.length)).toBe(1)
})
