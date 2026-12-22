import { test, expect, type Page } from '@playwright/test'

test.use({ hasTouch: true })

async function attach(page: Page) {
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map(item => item.name).filter(name => name.includes('/src/store/index.ts')).at(-1) ?? '/src/store/index.ts'
    const { useStore } = await import(url)
    ;(window as any).passStore = useStore
  })
}

async function values(page: Page) {
  return page.evaluate(async () => {
    const { passDay } = await import('/src/lib/idgatePass.ts')
    const state = (window as any).passStore.getState()
    return { today: passDay(), later: passDay(undefined, new Date(Date.now() + 3 * 86400000)), address: state.normals.find((person: any) => person.id === 'n_sara').internalCode }
  })
}

async function fillPass(page: Page, ar = false) {
  const input = await values(page)
  await page.getByLabel(ar ? 'التصريح' : 'Pass', { exact: true }).selectOption('one-entry')
  await page.getByLabel(ar ? 'تاريخ البداية' : 'From date', { exact: true }).fill(input.today)
  await page.getByLabel(ar ? 'تاريخ النهاية' : 'To date', { exact: true }).fill(input.later)
  await page.getByLabel(ar ? 'عنوان حساب المستلم' : 'Recipient account address', { exact: true }).fill(input.address.toLowerCase())
  return input
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/state**', route => route.fulfill({ status: 404, json: {} }))
  await page.route('**/api/egypt-news**', route => route.fulfill({ json: { items: [] } }))
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor()
  await attach(page)
  await page.evaluate(() => {
    const store = (window as any).passStore; const get = () => store.getState()
    get().signIn('n_hossam')
    const role = get().virtuals.find((item: any) => item.entityId === 'e_nestle' && item.positionName === 'CEO')
    const all = { create: true, change: true, display: true, delete: true }
    store.setState({ idgatePasses: [], messages: [],
      entities: get().entities.map((item: any) => item.id === role.entityId ? { ...item, status: 'active' } : item),
      profiles: [...get().profiles, { id: 'pass-qa', entityId: role.entityId, name: 'Pass QA', permissions: { 'tool.idgatePass': all, 'msg.reply': all, 'msg.replyAll': all } }],
      virtuals: get().virtuals.map((item: any) => item.id === role.id ? { ...item, profileIds: ['pass-qa'], status: 'active', linkedNormalId: 'n_hossam', links: [{ normalId: 'n_hossam', status: 'active' }] } : item),
    })
    ;(window as any).passRoleId = role.id
    get().setActive({ kind: 'virtual', virtualId: role.id })
    location.hash = '#/tools/idgate-pass'
  })
  await expect(page.locator('main')).toHaveAttribute('data-route', '/tools/idgate-pass')
})

test('issuing a pass creates one private no-reply message and a QR that survives reload for its recipient', async ({ page }) => {
  const input = await fillPass(page)
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Pass sent as an automatic, no-reply message.')
  await expect(page.locator('.idp-log-row')).toHaveCount(1)
  const saved = await page.evaluate(() => {
    const state = (window as any).passStore.getState()
    return { pass: state.idgatePasses[0], message: state.messages[0], messages: state.messages.length, passes: state.idgatePasses.length }
  })
  expect(saved.passes).toBe(1); expect(saved.messages).toBe(1)
  expect(saved.pass.entryType).toBe('one-entry')
  expect(saved.pass.dateFrom).toBe(input.today); expect(saved.pass.dateTo).toBe(input.later)
  expect(saved.pass.to).toEqual({ kind: 'normal', normalId: 'n_sara' })
  expect(saved.pass.from.hostNormalId).toBe('n_hossam')
  expect(saved.message.system).toBe(true)
  expect(saved.message.idgatePassId).toBe(saved.pass.id)
  expect(saved.message.to).toEqual([saved.pass.to])
  expect(saved.message.cc).toBeUndefined(); expect(saved.message.bcc).toBeUndefined()
  expect(JSON.parse(saved.pass.qrPayload)).toMatchObject({ format: 'idgate-pass', version: 1, id: saved.pass.id, entry: 'one-entry', from: input.today, to: input.later, recipient: input.address })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await attach(page)
  expect(await page.evaluate(() => (window as any).passStore.getState().idgatePasses[0].qrPayload)).toBe(saved.pass.qrPayload)
  await page.evaluate(() => { (window as any).passStore.getState().signIn('n_sara'); location.hash = '#/messages' })
  await page.locator('.classic-mail-open').filter({ hasText: 'IDGate Pass — One Entry' }).click()
  const dialog = page.getByRole('dialog').last()
  await expect(dialog.getByRole('img', { name: 'Entry pass QR code' })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Reply', exact: true })).toBeDisabled()
  await expect(dialog.getByRole('button', { name: 'Reply all', exact: true })).toBeDisabled()
  await expect(dialog.getByRole('region', { name: 'IDGate Pass details' }).getByText(input.address, { exact: true })).toBeVisible()
})

test('only complete unique reachable account addresses resolve, including a secondary virtual host', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { passDay, resolveIdGatePassRecipient } = await import('/src/lib/idgatePass.ts')
    const { virtualAddress } = await import('/src/lib/identity.ts')
    const store = (window as any).passStore; const get = () => store.getState()
    const source = get().virtual(get().active.virtualId)
    const target = get().virtuals.find((item: any) => item.entityId === source.entityId && item.id !== source.id)
    const updated = { ...target, status: 'active', linkedNormalId: 'n_mohamed', links: [{ normalId: 'n_mohamed', status: 'active' }, { normalId: 'n_sara', status: 'active' }] }
    store.setState({ virtuals: get().virtuals.map((item: any) => item.id === target.id ? updated : item) })
    const host = get().normals.find((item: any) => item.id === 'n_sara')
    const address = virtualAddress({ ...updated, linkedNormalId: host.id }, get().entity(target.entityId), host)
    const input = { entryType: 'multiple-entry', dateFrom: passDay(), dateTo: passDay(), recipientAddress: address.toUpperCase() }
    const sent = get().issueIdGatePass(input)
    const pass = get().idgatePasses[0]
    const partial = resolveIdGatePassRecipient(host.firstName, get())
    const multiple = resolveIdGatePassRecipient(address + ' ; ' + host.internalCode, get())
    const selfAddress = virtualAddress(source, get().entity(source.entityId), get().normals.find((item: any) => item.id === 'n_hossam'))
    const self = resolveIdGatePassRecipient(selfAddress, get())
    store.setState({ virtuals: [...get().virtuals, { ...updated, id: 'pass-duplicate-address' }] })
    const ambiguous = resolveIdGatePassRecipient(address, get())
    store.setState({ virtuals: get().virtuals.filter((item: any) => item.id !== 'pass-duplicate-address').map((item: any) => item.id === target.id ? { ...item, links: [{ normalId: 'n_mohamed', status: 'active' }, { normalId: 'n_sara', status: 'blocked' }] } : item) })
    const blockedHost = resolveIdGatePassRecipient(address, get())
    return { sent, pass, target: target.id, address, partial, multiple, self, ambiguous, blockedHost }
  })
  expect(result.sent.ok).toBe(true)
  expect(result.pass.entryType).toBe('multiple-entry')
  expect(result.pass.to).toEqual({ kind: 'virtual', virtualId: result.target, hostNormalId: 'n_sara' })
  expect(result.pass.recipientAddress).toBe(result.address)
  for (const key of ['partial', 'multiple', 'self', 'blockedHost'] as const) expect(result[key]).toEqual({ error: 'recipient-not-found' })
  expect(result.ambiguous).toEqual({ error: 'recipient-ambiguous' })
})

test('store rejects personal, denied, individually blocked and inactive-organization issuers without partial writes', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { passDay } = await import('/src/lib/idgatePass.ts')
    const store = (window as any).passStore; const get = () => store.getState()
    const role = get().virtual(get().active.virtualId)
    const input = { entryType: 'one-entry', dateFrom: passDay(), dateTo: passDay(), recipientAddress: get().normals.find((item: any) => item.id === 'n_sara').internalCode }
    get().setActive({ kind: 'normal', normalId: 'n_hossam' })
    const personal = get().issueIdGatePass(input)
    get().setActive({ kind: 'virtual', virtualId: role.id })
    store.setState({ profiles: get().profiles.map((item: any) => item.id === 'pass-qa' ? { ...item, permissions: {} } : item) })
    const denied = get().issueIdGatePass(input)
    store.setState({ profiles: get().profiles.map((item: any) => item.id === 'pass-qa' ? { ...item, permissions: { 'tool.idgatePass': { create: true, display: true, change: true, delete: true } } } : item), virtuals: get().virtuals.map((item: any) => item.id === role.id ? { ...item, linkedNormalId: 'n_sara', links: [{ normalId: 'n_hossam', status: 'blocked' }, { normalId: 'n_sara', status: 'active' }] } : item) })
    const blocked = get().issueIdGatePass(input)
    store.setState({ virtuals: get().virtuals.map((item: any) => item.id === role.id ? role : item), entities: get().entities.map((item: any) => item.id === role.entityId ? { ...item, status: 'pending' } : item) })
    const inactive = get().issueIdGatePass(input)
    return { personal, denied, blocked, inactive, passes: get().idgatePasses.length, messages: get().messages.length }
  })
  for (const key of ['personal', 'denied', 'blocked', 'inactive'] as const) expect(result[key]).toEqual({ ok: false, error: 'not-authorized' })
  expect(result.passes).toBe(0); expect(result.messages).toBe(0)
})

test('invalid dates and entry types cannot issue; day boundaries use issuer timezone on every device', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { passDay, idGatePassStatus } = await import('/src/lib/idgatePass.ts')
    const get = (window as any).passStore.getState
    const input = { entryType: 'one-entry', dateFrom: passDay(), dateTo: passDay(), recipientAddress: get().normals.find((item: any) => item.id === 'n_sara').internalCode }
    const past = passDay(undefined, new Date(Date.now() - 86400000))
    return {
      invalidDate: get().issueIdGatePass({ ...input, dateFrom: '2026-02-30' }),
      missing: get().issueIdGatePass({ ...input, dateTo: '' }),
      past: get().issueIdGatePass({ ...input, dateFrom: past }),
      reversed: get().issueIdGatePass({ ...input, dateTo: past }),
      type: get().issueIdGatePass({ ...input, entryType: 'unlimited' }),
      endInclusive: idGatePassStatus({ dateFrom: '2026-12-14', dateTo: '2026-12-14', timeZone: 'Africa/Cairo' }, new Date('2026-12-14T21:59:59Z')),
      expired: idGatePassStatus({ dateFrom: '2026-12-14', dateTo: '2026-12-14', timeZone: 'Africa/Cairo' }, new Date('2026-12-14T22:00:00Z')),
      scheduled: idGatePassStatus({ dateFrom: '2026-12-14', dateTo: '2026-12-15', timeZone: 'America/Los_Angeles' }, new Date('2026-12-14T02:00:00Z')),
      passes: get().idgatePasses.length, messages: get().messages.length,
    }
  })
  expect(result.invalidDate).toEqual({ ok: false, error: 'invalid-date' })
  expect(result.missing).toEqual({ ok: false, error: 'invalid-date' })
  expect(result.past).toEqual({ ok: false, error: 'date-in-past' })
  expect(result.reversed).toEqual({ ok: false, error: 'invalid-range' })
  expect(result.type).toEqual({ ok: false, error: 'invalid-type' })
  expect(result.endInclusive).toBe('active'); expect(result.expired).toBe('expired'); expect(result.scheduled).toBe('scheduled')
  expect(result.passes).toBe(0); expect(result.messages).toBe(0)
})

test('log filters active passes and stays scoped to the acting issuer', async ({ page }) => {
  await page.evaluate(async () => {
    const { passDay } = await import('/src/lib/idgatePass.ts')
    const store = (window as any).passStore; const get = () => store.getState()
    const input = { entryType: 'one-entry', dateFrom: passDay(), dateTo: passDay(), recipientAddress: get().normals.find((item: any) => item.id === 'n_sara').internalCode }
    get().issueIdGatePass(input)
    get().issueIdGatePass({ ...input, entryType: 'multiple-entry', dateFrom: passDay(undefined, new Date(Date.now() + 2 * 86400000)), dateTo: passDay(undefined, new Date(Date.now() + 5 * 86400000)) })
    const original = get().idgatePasses.find((pass: any) => pass.entryType === 'one-entry')
    store.setState({ idgatePasses: [...get().idgatePasses, { ...original, id: 'expired-pass', dateFrom: '2020-01-01', dateTo: '2020-01-02' }, { ...original, id: 'other-issuer-pass', from: { kind: 'virtual', virtualId: 'other-role' } }] })
  })
  await page.getByRole('tab', { name: /^Log/ }).click()
  await expect(page.locator('.idp-log-row')).toHaveCount(3)
  await expect(page.locator('.idp-status-active')).toHaveCount(1)
  await expect(page.locator('.idp-status-scheduled')).toHaveCount(1)
  await expect(page.locator('.idp-status-expired')).toHaveCount(1)
  await page.getByRole('checkbox', { name: 'Active passes only' }).check()
  await expect(page.locator('.idp-log-row')).toHaveCount(1)
  await page.locator('.idp-log-row').click()
  await expect(page.getByRole('dialog').getByRole('img', { name: 'Entry pass QR code' })).toBeVisible()
})

test('storage failure leaves both pass and message unsent and permits a single retry', async ({ page }) => {
  await fillPass(page)
  const persisted = await page.evaluate(() => {
    const before = localStorage.getItem('idgate.app')
    const original = Storage.prototype.setItem
    ;(window as any).restorePassStorage = () => { Storage.prototype.setItem = original }
    Storage.prototype.setItem = function(key, value) { if (key === 'idgate.app') throw new DOMException('Simulated full browser storage', 'QuotaExceededError'); return original.call(this, key, value) }
    return before
  })
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Nothing was sent.')
  expect(await page.evaluate(() => { const state = (window as any).passStore.getState(); return [state.idgatePasses.length, state.messages.length] })).toEqual([0, 0])
  expect(await page.evaluate(() => localStorage.getItem('idgate.app'))).toBe(persisted)
  await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeEnabled()
  await page.evaluate(() => (window as any).restorePassStorage())
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  expect(await page.evaluate(() => { const state = (window as any).passStore.getState(); return [state.idgatePasses.length, state.messages.length] })).toEqual([1, 1])
})

test('a direct pass link reveals no QR or recipient details to another signed-in person', async ({ page }) => {
  const input = await fillPass(page)
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await page.evaluate(() => { const state = (window as any).passStore.getState(); const id = state.idgatePasses[0].id; state.signIn('n_mohamed'); location.hash = '#/tools/idgate-pass?pass=' + id })
  await expect(page.getByText('This pass is unavailable for the signed-in account.')).toBeVisible()
  await expect(page.getByRole('img', { name: 'Entry pass QR code' })).toHaveCount(0)
  await expect(page.getByText(input.address, { exact: true })).toHaveCount(0)
})

for (const ar of [false, true]) test('320px touch issuance, log and QR fit in ' + (ar ? 'Arabic dark' : 'English light'), async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 740 })
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message))
  if (ar) await page.evaluate(async () => { const { useI18n } = await import(performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/i18n/index.ts')).at(-1) ?? '/src/i18n/index.ts'); const { useTheme } = await import('/src/theme.ts'); useI18n.getState().setLang('ar'); useTheme.getState().setTheme('dark') })
  const fits = async () => expect(await page.evaluate(() => [document.documentElement, ...document.querySelectorAll('main, [role="dialog"], .idp-page, .idp-form, .idp-log, .idp-card')].filter(node => node.getClientRects().length).every(node => node.scrollWidth <= node.clientWidth + 2))).toBe(true)
  await fillPass(page, ar)
  await fits()
  await page.screenshot({ path: info.outputPath('pass-form-320.png'), animations: 'disabled' })
  await page.getByRole('button', { name: ar ? 'إرسال' : 'Send', exact: true }).tap()
  await expect(page.locator('.idp-log-row')).toHaveCount(1)
  await fits()
  await page.locator('.idp-log-row').tap()
  await expect(page.getByRole('dialog').getByRole('img', { name: ar ? 'رمز QR لتصريح الدخول' : 'Entry pass QR code' })).toBeVisible()
  await fits()
  await page.screenshot({ path: info.outputPath('pass-details-320.png'), animations: 'disabled' })
  expect(errors).toEqual([])
})
