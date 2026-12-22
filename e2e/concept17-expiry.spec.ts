import { test, expect, type Page } from '@playwright/test'

async function attach(page: Page) {
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map(item => item.name).filter(name => name.includes('/src/store/index.ts')).at(-1) ?? '/src/store/index.ts'
    const { useStore } = await import(url)
    ;(window as any).expiryStore = useStore
  })
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/state**', route => route.fulfill({ status: 404, json: { isolated: true } }))
  await page.route('**/api/presence**', route => route.fulfill({ json: { statuses: {} } }))
  await page.route('**/api/egypt-news**', route => route.fulfill({ json: { items: [] } }))
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor()
  await attach(page)
  await page.evaluate(() => {
    const store = (window as any).expiryStore
    store.getState().signIn('n_hossam')
    store.setState({ messages: [], notifications: [], delegationShares: [] })
  })
  await expect(page.locator('main')).toBeVisible()
})

test('open app expires a delegation, sends a no-reply notice, and does not duplicate after reload', async ({ page }) => {
  const roleId = await page.evaluate(() => {
    const store = (window as any).expiryStore
    const role = store.getState().virtuals.find((item: any) => item.entityId === 'e_nestle' && item.positionName === 'CEO')
    store.setState({ active: { kind: 'virtual', virtualId: role.id }, virtuals: store.getState().virtuals.map((item: any) => item.id === role.id ? { ...item,
      duration: { open: true }, delegationSubjects: ['Legacy grant that must not return'],
      links: [{ normalId: 'n_hossam', status: 'active', delegations: [{ delegationId: 'qa-expiring', subject: 'QA approve purchases',
        validity: { open: false, to: new Date(Date.now() + 1000).toISOString() } }] }] } : item) })
    location.hash = '#/messages'
    return role.id
  })
  await expect(page.locator('main')).toHaveAttribute('data-route', '/messages')
  await expect.poll(() => page.evaluate(() => (window as any).expiryStore.getState().messages.length), { timeout: 18_000 }).toBe(1)
  const result = await page.evaluate(() => {
    const store = (window as any).expiryStore
    const get = () => store.getState()
    return { active: get().active, role: get().virtuals.find((item: any) => item.id === get().active.virtualId), messages: get().messages }
  })
  expect(result.role.links[0].delegations).toEqual([])
  expect(result.role.status).toBe('active')
  expect(result.messages).toHaveLength(1)
  expect(result.messages[0].to).toEqual([{ kind: 'virtual', virtualId: roleId, hostNormalId: 'n_hossam' }])
  expect(result.messages[0].system).toBe(true)
  await expect(page.locator('.classic-mail-row-unread').filter({ hasText: 'Delegation expired' })).toHaveCount(1)
  await page.locator('.classic-mail-open').filter({ hasText: 'Delegation expired' }).click()
  await expect(page.locator('.classic-mail-thread-dialog').getByRole('button', { name: 'Reply', exact: true })).toBeDisabled()
  await expect(page.locator('.classic-mail-thread-dialog')).toContainText('QA approve purchases')
  await page.reload({ waitUntil: 'domcontentloaded' })
  await attach(page)
  expect(await page.evaluate(() => (window as any).expiryStore.getState().messages.map((message: any) => message.id))).toEqual(result.messages.map((message: any) => message.id))
})

test('expired link returns its owner to personal account and preserves another active host through reload', async ({ page }) => {
  const roleId = await page.evaluate(() => {
    const store = (window as any).expiryStore
    const role = store.getState().virtuals.find((item: any) => item.entityId === 'e_nestle' && item.positionName === 'CEO')
    store.setState({ active: { kind: 'virtual', virtualId: role.id },
      linkRequests: [{ id: 'qa-expired-request', virtualId: role.id, entityId: role.entityId, targetNormalId: 'n_hossam', status: 'pending' }],
      virtuals: store.getState().virtuals.map((item: any) => item.id === role.id ? { ...item, duration: { open: true }, links: [
        { normalId: 'n_hossam', status: 'active', validity: { open: false, to: new Date(Date.now() + 1000).toISOString() } },
        { normalId: 'n_sara', status: 'active', validity: { open: true } },
      ] } : item) })
    location.hash = '#/messages'
    return role.id
  })
  await expect(page.locator('main')).toHaveAttribute('data-route', '/messages')
  await expect.poll(() => page.evaluate(() => (window as any).expiryStore.getState().active.kind), { timeout: 18_000 }).toBe('normal')
  const result = await page.evaluate(roleId => {
    const state = (window as any).expiryStore.getState()
    return { active: state.active, role: state.virtuals.find((item: any) => item.id === roleId), messages: state.messages, requests: state.linkRequests }
  }, roleId)
  expect(result.active).toEqual({ kind: 'normal', normalId: 'n_hossam' })
  expect(result.role.linkedNormalId).toBe('n_sara')
  expect(result.role.status).toBe('active')
  expect(result.role.links.map((link: any) => link.status)).toEqual(['unlinked', 'active'])
  expect(result.requests[0].status).toBe('rejected')
  expect(result.messages).toHaveLength(1)
  expect(result.messages[0].to).toEqual([{ kind: 'normal', normalId: 'n_hossam' }])
  await page.locator('.classic-mail-open').filter({ hasText: 'Virtual account unlinked' }).click()
  await expect(page.locator('.classic-mail-thread-dialog').getByRole('button', { name: 'Reply', exact: true })).toBeDisabled()
  await page.reload({ waitUntil: 'domcontentloaded' })
  await attach(page)
  expect(await page.evaluate(() => (window as any).expiryStore.getState().messages.length)).toBe(1)
})
