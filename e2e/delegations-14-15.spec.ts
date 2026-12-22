import { test, expect } from '@playwright/test'

test.use({ hasTouch: true })

const source = { delegationId: 'qa-delegation', subject: 'Authorize project purchases', limit: '5000', limitAmount: 5000, authorizationsRequired: 2, validity: { open: true } }

test.beforeEach(async ({ page }) => {
  await page.route('**/api/state**', route => route.fulfill({ status: 404, json: {} }))
  await page.route('**/api/egypt-news**', route => route.fulfill({ json: { items: [] } }))
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor()
  await page.evaluate(async source => {
    const storeUrl = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/store/index.ts')).at(-1) ?? '/src/store/index.ts'
    const { useStore, normalizeData } = await import(storeUrl)
    ;(window as any).delegationStore = useStore
    ;(window as any).normalizeDelegations = normalizeData
    useStore.getState().signIn('n_hossam')
    const role = useStore.getState().virtuals.find((v: any) => v.entityId === 'e_nestle' && v.positionName === 'CEO')
    const from = { kind: 'virtual', virtualId: role.id }
    const to = { kind: 'normal', normalId: 'n_sara' }
    const contact = (a: any, b: any, i: number) => ({ id: 'qa-c' + i, from: a, to: b, status: 'accepted', createdAt: new Date().toISOString() })
    useStore.setState({ active: from, delegationShares: [], tawkeels: [], credentials: [], messages: [],
      profiles: useStore.getState().profiles.map((p: any) => role.profileIds.includes(p.id) ? { ...p, permissions: { ...p.permissions, 'admin.deleteVirtualAccount': { create: true, change: true, display: true, delete: true } } } : p),
      delegations: [{ id: source.delegationId, entityId: role.entityId, subject: source.subject, limit: source.limit, limitAmount: source.limitAmount, authorizationsRequired: source.authorizationsRequired }],
      virtuals: useStore.getState().virtuals.map((v: any) => v.id === role.id ? { ...v, links: [{ normalId: 'n_hossam', status: 'active', delegations: [source] }] } : v),
      contactRequests: [contact(from, to, 1), contact(from, { kind: 'normal', normalId: 'n_mohamed' }, 2), contact(to, { kind: 'normal', normalId: 'n_mohamed' }, 3)] })
    ;(window as any).shareSource = { roleId: role.id, key: 'link:' + source.delegationId, from, to, source }
  }, source)
})

test('Delegation Share is query-only, produces a complete separate log, and opens by delayed double click and keyboard', async ({ page }) => {
  await page.evaluate(() => { location.hash = '#/settings/delegation-show' })
  const input = page.getByRole('combobox', { name: 'Find recipient', exact: false })
  await input.focus()
  await expect(page.getByRole('option')).toHaveCount(0)
  await input.fill('not-a-directory-person')
  await expect(page.getByRole('option')).toHaveCount(0)
  await input.fill('Sara.Adel@IDGate')
  await expect(page.getByRole('option')).toHaveCount(1)
  await page.getByRole('option').click()
  await expect(page.getByRole('option')).toHaveCount(0)
  await page.getByRole('button', { name: /Authorize project purchases Maximum amount/ }).click()
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Shared.')
  const result = await page.evaluate(() => {
    const s = (window as any).delegationStore.getState()
    return { shares: s.delegationShares, grants: s.tawkeels.length, credentials: s.credentials.length, messages: s.messages }
  })
  expect(result.shares).toHaveLength(1); expect(result.grants).toBe(0); expect(result.credentials).toBe(0)
  expect(result.messages).toHaveLength(1); expect(result.messages[0].system).toBe(true); expect(result.messages[0].to).toEqual([{ kind: 'normal', normalId: 'n_sara' }])
  for (const part of ['Recipient name: Sara Nabil Adel', 'Recipient address:', 'Subject: Authorize project purchases', 'Maximum amount: 5,000', 'Number of authorizations: 2', 'Validity: Open-ended', 'Organization: Nestle Egypt', 'User name: Hossam Kamal Fouad', 'Account address: Hossam.Fouad,CEO@Nestle.Com.JSC']) expect(result.messages[0].body).toContain(part)
  await page.getByTestId('delegation-share-row').dblclick({ position: { x: 12, y: 12 }, delay: 120 })
  const dialog = page.getByRole('dialog', { name: 'Shared delegation details' })
  await expect(dialog).toBeVisible()
  for (const label of ['Recipient name', 'Recipient address', 'Subject', 'Maximum amount', 'Number of authorizations', 'Validity', 'Organization', 'User name', 'Account address']) await expect(dialog.locator('dt', { hasText: label })).toBeVisible()
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByTestId('delegation-share-row').focus()
  await page.keyboard.press('Enter')
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.getByTestId('delegation-share-row')).toHaveCount(1)
  await page.evaluate(() => { location.hash = '#/settings/tawkeel' })
  await expect(page.getByText('No mandates yet', { exact: true })).toBeVisible()
})

test('changes, removed grants and unlinking notify prior recipients exactly once with no-reply messages', async ({ page }) => {
  const result = await page.evaluate(() => {
    const store = (window as any).delegationStore
    const base = { virtuals: structuredClone(store.getState().virtuals), delegations: structuredClone(store.getState().delegations) }
    const config = (window as any).shareSource
    const recipients = [config.to, { kind: 'normal', normalId: 'n_mohamed' }]
    const cases: any[] = []
    for (const action of ['amount', 'authorizations', 'link-edit', 'delete-grant', 'unlink-person', 'unlink-entity', 'block-entity', 'remove-entity', 'remove-catalog']) {
      store.setState({ ...structuredClone(base), delegationShares: [], messages: [] })
      const get = () => store.getState()
      const count = get().shareDelegations([...recipients, recipients[0]], [{ key: config.key, validity: { open: true } }])
      const duplicate = get().shareDelegations(recipients, [{ key: config.key, validity: { open: true } }])
      if (action === 'amount') get().updateDelegation('qa-delegation', { limit: '9000', limitAmount: 9000 })
      if (action === 'authorizations') get().updateDelegation('qa-delegation', { authorizationsRequired: 3 })
      if (action === 'link-edit') get().setLinkDelegations(config.roleId, 'n_hossam', [{ ...config.source, limitAmount: 7000, authorizationsRequired: 4 }])
      if (action === 'delete-grant') get().setLinkDelegations(config.roleId, 'n_hossam', [])
      if (action === 'unlink-person') get().setLinkStatus(config.roleId, 'n_hossam', 'unlinked')
      if (action === 'unlink-entity') get().unlinkVirtual(config.roleId)
      if (action === 'block-entity') get().blockVirtual(config.roleId, true)
      if (action === 'remove-entity') get().removeVirtual(config.roleId)
      if (action === 'remove-catalog') get().removeDelegation('qa-delegation')
      get().refreshDelegationShares(); get().refreshDelegationShares()
      cases.push({ action, count, duplicate, shares: get().delegationShares, messages: get().messages })
    }
    return cases
  })
  for (const item of result) {
    expect(item.count, item.action).toBe(2); expect(item.duplicate, item.action).toBe(0)
    expect(item.messages, item.action).toHaveLength(4)
    expect(item.shares.map((record: any) => record.history.length), item.action).toEqual([1, 1])
    for (const message of item.messages) { expect(message.system).toBe(true); expect(message.to).toHaveLength(1) }
    const changed = item.messages.filter((message: any) => message.subject !== 'Delegation shared')
    expect(new Set(changed.map((m: any) => m.to[0].normalId)).size).toBe(2)
    if (item.action === 'amount') expect(changed[0].body).toContain('Maximum amount: 9,000')
    else if (item.action === 'authorizations') expect(changed[0].body).toContain('Number of authorizations: 3')
    else if (item.action === 'link-edit') expect(changed[0].body).toContain('Number of authorizations: 4')
    else expect(item.shares.every((share: any) => share.status === 'unavailable')).toBe(true)
  }
})

test('share guards reject outsiders, ungranted authority, blocked hosts, invalid windows and wider validity', async ({ page }) => {
  const results = await page.evaluate(() => {
    const store = (window as any).delegationStore
    const config = (window as any).shareSource
    const get = () => store.getState()
    const share = (to: any, key = config.key, validity: any = { open: true }) => get().shareDelegations([to], [{ key, validity }])
    const invalid = [share({ kind: 'normal', normalId: 'unknown' }), share(config.to, 'link:unknown'), share(config.to, config.key, { open: false, from: '2030-02-30', to: '2030-03-31' })]
    get().setLinkDelegations(config.roleId, 'n_hossam', [{ ...config.source, validity: { open: false, from: '2030-01-01', to: '2030-12-31' } }])
    invalid.push(share(config.to))
    const valid = share(config.to, config.key, { open: false, from: '2030-02-01', to: '2030-03-01' })
    get().setLinkStatus(config.roleId, 'n_hossam', 'blocked')
    invalid.push(share(config.to))
    return { invalid, valid }
  })
  expect(results.invalid).toEqual([0, 0, 0, 0, 0]); expect(results.valid).toBe(1)
})

test('historical shares migrate once while ordinary signed grants remain usable and hashes remain compatible', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const state = (window as any).delegationStore.getState()
    const cfg = (window as any).shareSource
    const { hashObject, tawkeelPayload } = await import('/src/lib/crypto.ts')
    const base = { id: 'legacy-share', serial: 'TWK-old', grantor: cfg.from, grantee: cfg.to, subject: cfg.source.subject, limitAmount: 5000, limitText: '5000', scopeEntityId: 'e_nestle', validity: { open: true }, status: 'active', grantedAt: '2026-01-01T12:00:00.000Z', hash: 'legacy', signature: 'legacy', audit: [] }
    const notice = { id: 'legacy-notice', threadId: 'legacy-thread', from: cfg.from, to: [cfg.to], subject: 'Granted Delegation', body: 'Subject: ' + base.subject, system: true, createdAt: base.grantedAt, readBy: [], savedBy: [] }
    const data = { normals: state.normals, virtuals: state.virtuals, entities: state.entities, delegations: state.delegations, messages: [notice], tawkeels: [base, { ...base, id: 'ordinary-grant', grantedAt: '2026-01-01T13:00:00.000Z' }] }
    const migrated = (window as any).normalizeDelegations(data)
    const twice = (window as any).normalizeDelegations(migrated)
    ;(window as any).delegationStore.setState({ delegationShares: twice.delegationShares, tawkeels: twice.tawkeels })
    const legacyPayload = { serial: base.serial, grantor: base.grantor, grantee: base.grantee, subject: base.subject, scopeEntityId: base.scopeEntityId, limitAmount: base.limitAmount, limitText: base.limitText, validity: base.validity, grantedAt: base.grantedAt }
    return { shares: twice.delegationShares.length, ids: (window as any).delegationStore.getState().tawkeelsGrantedBy(cfg.from).map((tk: any) => tk.id),
      oldCompatible: await hashObject(legacyPayload) === await hashObject(tawkeelPayload(base as any)),
      newFieldsSigned: await hashObject(tawkeelPayload({ ...base, remarks: 'Remarks', authorizationsRequired: 3 } as any)) !== await hashObject(tawkeelPayload(base as any)) }
  })
  expect(result).toEqual({ shares: 1, ids: ['ordinary-grant'], oldCompatible: true, newFieldsSigned: true })
})

test('Digital Tawkeel grants, shares complete original details and revokes independently of the Delegation Share log', async ({ page }) => {
  await page.evaluate(() => { location.hash = '#/settings/tawkeel' })
  await page.getByRole('button', { name: 'Grant mandate', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Grant mandate', exact: true })
  const options = await dialog.locator('select option').allTextContents()
  expect(options).toContain('Authorize project purchases'); expect(options.some(text => text.includes('max'))).toBe(false)
  await dialog.getByRole('combobox', { name: /^Grantee/ }).fill('Sara.Adel@IDGate')
  await dialog.getByRole('listbox').getByRole('option').click()
  await dialog.getByLabel('Delegation', { exact: false }).selectOption('qa-delegation')
  await dialog.getByLabel('Remarks', { exact: false }).fill('Purchase equipment for the Cairo pilot only.')
  await dialog.getByRole('button', { name: 'Sign & grant', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.locator('main')).toContainText('Purchase equipment for the Cairo pilot only.')
  const initial = await page.evaluate(async () => {
    const state = (window as any).delegationStore.getState()
    const tk = state.tawkeels[0]
    const { hashObject, tawkeelPayload } = await import('/src/lib/crypto.ts')
    return { tk, message: state.messages[0], credential: state.credentials[0], hashMatches: await hashObject(tawkeelPayload(tk)) === tk.hash, shares: state.delegationShares.length }
  })
  expect(initial.shares).toBe(0); expect(initial.hashMatches).toBe(true); expect(initial.tk.authorizationsRequired).toBe(2)
  expect(initial.message.system).toBe(true)
  expect(initial.message.body).toContain('Number of authorizations: 2'); expect(initial.message.body).toContain('Remarks: Purchase equipment for the Cairo pilot only.')
  expect(initial.credential.claims.some((claim: any) => claim.label === 'Remarks' && claim.value === initial.tk.remarks)).toBe(true)
  await page.evaluate(() => { const store = (window as any).delegationStore; store.getState().signIn('n_sara') })
  await page.getByRole('button', { name: /^Granted to me/ }).click()
  await expect(page.locator('main')).toContainText('Validity')
  await expect(page.locator('main')).toContainText('Number of authorizations')
  await expect(page.locator('main')).toContainText('Purchase equipment for the Cairo pilot only.')
  await page.getByRole('button', { name: 'Delegation Share', exact: true }).click()
  const share = page.getByRole('dialog', { name: 'Delegation Share', exact: true })
  await share.getByRole('combobox').fill('Mohamed.Hisham@IDGate')
  await share.getByRole('option').click()
  await share.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(share).toHaveCount(0)
  const forwarded = await page.evaluate(() => (window as any).delegationStore.getState().messages[0])
  for (const part of ['Subject: Authorize project purchases', 'Max. amount: 5,000', 'Validity: Open-ended', 'Number of authorizations: 2', 'Remarks: Purchase equipment for the Cairo pilot only.']) expect(forwarded.body).toContain(part)
  expect(forwarded.to).toEqual([{ kind: 'normal', normalId: 'n_mohamed' }]); expect(forwarded.system).toBe(true)
  const revoked = await page.evaluate(() => {
    const store = (window as any).delegationStore; const get = () => store.getState(); const cfg = (window as any).shareSource
    get().signIn('n_hossam'); get().setActive(cfg.from)
    const id = get().tawkeels[0].id
    get().revokeTawkeel(id); get().revokeTawkeel(id)
    return { messages: get().messages.filter((m: any) => m.subject === 'Tawkeel Revoked'), status: get().tawkeels[0].status, credStatus: get().credentials[0].status, shares: get().delegationShares.length }
  })
  expect(revoked.messages).toHaveLength(2); expect(revoked.messages.every((m: any) => m.system && m.to.length === 1)).toBe(true)
  expect(revoked.status).toBe('revoked'); expect(revoked.credStatus).toBe('revoked'); expect(revoked.shares).toBe(0)
})

for (const inherited of [false, true]) test('linked-person editor updates ' + (inherited ? 'inherited' : 'explicit') + ' grants and sends prior recipients an update', async ({ page }) => {
  await page.evaluate(inherited => {
    const store = (window as any).delegationStore; const cfg = (window as any).shareSource
    if (inherited) {
      store.setState({ virtuals: store.getState().virtuals.map((v: any) => v.id === cfg.roleId ? { ...v, delegationSubjects: [cfg.source.subject], delegationLimits: ['5000'], links: v.links.map((link: any) => ({ ...link, delegations: undefined, delegation: undefined })) } : v) })
      cfg.key = 'role:qa-delegation'
    }
    store.getState().shareDelegations([cfg.to], [{ key: cfg.key, validity: { open: true } }])
    location.hash = '#/settings/entity/e_nestle'
  }, inherited)
  await page.getByRole('button', { name: /Virtual Entity/i }).first().click()
  await page.getByRole('button', { name: 'Edit delegation Authorize project purchases', exact: true }).click()
  await page.getByLabel('Maximum amount', { exact: true }).fill('12000')
  await page.getByLabel('Number of authorizations', { exact: true }).fill('4')
  await page.getByRole('button', { name: 'Save delegation', exact: true }).click()
  const message = await page.evaluate(() => (window as any).delegationStore.getState().messages[0])
  expect(message.subject).toBe('Delegation updated'); expect(message.body).toContain('Maximum amount: 12,000'); expect(message.body).toContain('Number of authorizations: 4')
  expect(await page.evaluate(() => (window as any).delegationStore.getState().delegationShares.every((record: any) => record.status === 'active'))).toBe(true)
})

test('scoped permissions prevent unauthorized edits, removals and cross-organization changes', async ({ page }) => {
  const result = await page.evaluate(() => {
    const store = (window as any).delegationStore; const cfg = (window as any).shareSource; const get = () => store.getState()
    const full = { create: true, change: true, display: true, delete: true }
    const none = { create: false, change: false, display: false, delete: false }
    get().shareDelegations([cfg.to], [{ key: cfg.key, validity: { open: true } }])
    store.setState({ profiles: [...get().profiles, { id: 'qa-restricted', name: 'Restricted', entityId: 'e_nestle', permissions: {
      'admin.changeVirtualAccount': full, 'admin.account.delegation.edit': none, 'admin.account.delegation.delete': none,
      'admin.delegation.create': none, 'admin.delegation.edit': none, 'admin.virtual.edit': none,
      'admin.virtual.block': none, 'admin.account.block': none, 'admin.account.unlink': none,
    } }], virtuals: get().virtuals.map((v: any) => v.id === cfg.roleId ? { ...v, profileIds: ['qa-restricted'] } : v) })
    const before = JSON.stringify({ virtuals: get().virtuals, delegations: get().delegations, messages: get().messages })
    get().setLinkDelegations(cfg.roleId, 'n_hossam', [{ ...cfg.source, authorizationsRequired: 9 }])
    get().setLinkDelegations(cfg.roleId, 'n_hossam', [])
    get().updateLinkDelegation(cfg.roleId, 'n_hossam', { ...cfg.source, limitAmount: 1 })
    get().setLinkValidity(cfg.roleId, 'n_hossam', { open: false, from: '2030-01-01', to: '2030-12-31' })
    get().setLinkStatus(cfg.roleId, 'n_hossam', 'unlinked'); get().setLinkStatus(cfg.roleId, 'n_hossam', 'blocked')
    get().updateDelegation('qa-delegation', { limitAmount: 1 }); get().removeDelegation('qa-delegation')
    get().addDelegation({ entityId: 'e_nestle', subject: 'Denied', limit: '' })
    get().addDelegation({ entityId: 'e_vodafone', subject: 'Cross organization', limit: '' })
    get().updateVirtual(cfg.roleId, { positionName: 'Denied' }); get().removeVirtual(cfg.roleId)
    get().unlinkVirtual(cfg.roleId); get().blockVirtual(cfg.roleId, true)
    const unchanged = before === JSON.stringify({ virtuals: get().virtuals, delegations: get().delegations, messages: get().messages })
    store.setState({ profiles: get().profiles.map((p: any) => p.id === 'qa-restricted' ? { ...p, permissions: { ...p.permissions, 'admin.account.delegation.delete': full } } : p) })
    get().setLinkDelegations(cfg.roleId, 'n_hossam', [])
    return { unchanged, removed: get().virtual(cfg.roleId).links[0].delegations.length === 0, notices: get().messages.length }
  })
  expect(result).toEqual({ unchanged: true, removed: true, notices: 2 })
})

test('undefined grants keep explicit denial and legacy delete permission remains independent of edit', async ({ page }) => {
  const result = await page.evaluate(() => {
    const store = (window as any).delegationStore; const cfg = (window as any).shareSource; const get = () => store.getState()
    const full = { create: true, change: true, display: true, delete: true }
    const none = { create: false, change: false, display: false, delete: false }
    store.setState({ profiles: [...get().profiles, { id: 'qa-edit-only', name: 'Edit only', entityId: 'e_nestle', permissions: { 'admin.virtual.edit': full, 'admin.deleteVirtualAccount': none } }],
      virtuals: get().virtuals.map((v: any) => v.id === cfg.roleId ? { ...v, profileIds: ['qa-edit-only'], delegationSubjects: [cfg.source.subject], links: v.links.map((link: any) => ({ ...link, delegations: [] })) } : v) })
    const before = JSON.stringify(get().virtual(cfg.roleId))
    get().setLinkDelegations(cfg.roleId, 'n_hossam', undefined)
    get().removeVirtual(cfg.roleId)
    const denied = before === JSON.stringify(get().virtual(cfg.roleId))
    store.setState({ profiles: get().profiles.map((p: any) => p.id === 'qa-edit-only' ? { ...p, permissions: { 'admin.virtual.edit': none, 'admin.deleteVirtualAccount': full } } : p) })
    get().removeVirtual(cfg.roleId)
    return { denied, deleted: !get().virtual(cfg.roleId) }
  })
  expect(result).toEqual({ denied: true, deleted: true })
})

test('320px touch, Arabic and dark mode fit share forms, full log details and Tawkeel cards', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message))
  await page.evaluate(async () => {
    const store = (window as any).delegationStore; const cfg = (window as any).shareSource
    store.getState().shareDelegations([cfg.to], [{ key: cfg.key, validity: { open: true } }])
    location.hash = '#/settings/delegation-show'
  })
  const fits = async () => expect(await page.evaluate(() => [document.documentElement, ...document.querySelectorAll('main, [role="dialog"], .rp')].filter(el => el.getClientRects().length).every(el => el.scrollWidth <= el.clientWidth + 2))).toBe(true)
  await fits()
  await page.getByTestId('delegation-share-row').tap()
  await expect(page.getByRole('dialog')).toBeVisible(); await fits()
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await page.evaluate(async () => {
    const { useI18n } = await import(performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/i18n/index.ts')).at(-1) ?? '/src/i18n/index.ts'); const { useTheme } = await import('/src/theme.ts')
    useI18n.getState().setLang('ar'); useTheme.getState().setTheme('dark')
  })
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl'); await expect(page.locator('html')).toHaveClass(/dark/)
  await fits(); await page.getByTestId('delegation-share-row').tap(); await fits()
  await page.screenshot({ path: '/tmp/idgate-delegations-320-ar-dark.png' })
  await page.getByRole('button', { name: 'Close', exact: true }).tap()
  await page.evaluate(() => { location.hash = '#/settings/tawkeel' })
  await page.getByRole('button', { name: 'منح توكيل', exact: true }).tap()
  const grant = page.getByRole('dialog')
  await grant.getByRole('combobox').first().fill('Sara.Adel@IDGate')
  await grant.getByRole('listbox').getByRole('option').tap()
  await grant.locator('select').selectOption('qa-delegation')
  const remarks = 'ملاحظات الاختبار ' + 'وصف'.repeat(60)
  await grant.getByLabel('ملاحظات', { exact: false }).fill(remarks)
  await grant.getByRole('switch').tap()
  await grant.getByLabel('ساري من', { exact: true }).fill('2030-01-01')
  await grant.getByLabel('ساري حتى', { exact: true }).fill('2030-12-31')
  await fits()
  await page.screenshot({ path: '/tmp/idgate-tawkeel-form-320-ar-dark.png' })
  await grant.getByRole('button', { name: 'توقيع ومنح', exact: true }).tap()
  await expect(grant).toHaveCount(0)
  await expect(page.locator('main')).toContainText(remarks)
  await fits()
  await page.evaluate(() => { (window as any).delegationStore.getState().signIn('n_sara') })
  await page.getByRole('button', { name: /^مُنحت لي/ }).tap()
  await expect(page.locator('main')).toContainText(remarks)
  await fits()
  await page.screenshot({ path: '/tmp/idgate-tawkeel-received-320-ar-dark.png' })
  expect(errors).toEqual([])
})
