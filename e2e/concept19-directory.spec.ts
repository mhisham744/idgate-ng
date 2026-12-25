import { test, expect, type Page } from '@playwright/test'

async function bind(page: Page) {
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map(item => item.name).filter(name => name.includes('/src/store/index.ts')).at(-1) ?? '/src/store/index.ts'
    ;(window as any).directory19 = (await import(url)).useStore
  })
}
test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', route => route.fulfill({ status: new URL(route.request().url()).pathname === '/api/state' ? 404 : 200, json: { people: {}, items: [] } }))
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor()
  await bind(page)
})

for (const [classification, admin] of [['vendor', 'admin-vendor'], ['customer', 'admin-customer'], ['gov-auth', 'admin-gov-auth'], ['other-relation', 'admin-other-relation']]) {
  test(classification + ' sees only its administrator class in People, even for accepted contacts', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 780 })
    await page.evaluate(({ classification, admin }) => {
      const store = (window as any).directory19, state = store.getState()
      state.signIn('n_hossam')
      const org = { ...state.entities.find((e: any) => e.id === 'e_nestle'), status: 'active' }
      const base = state.virtuals.find((v: any) => v.entityId === org.id)
      const role = (id: string, entityClass: string, person: string, patch = {}) => ({ ...base, id, positionName: id, entityClass, entityId: org.id, status: 'active', duration: { open: true }, linkedNormalId: person, links: [{ normalId: person, status: 'active' }], ...patch })
      const from = { kind: 'virtual', virtualId: 'qa-relation' }
      store.setState({ entities: [org], virtuals: [role('qa-relation', classification, 'n_hossam'), role('qa-matching-admin', admin, 'n_sara'), role('qa-wrong-admin', 'com-admin', 'n_sara'), role('qa-unlinked-admin', admin, 'n_sara', { links: [], linkedNormalId: null })],
        active: from, contactRequests: [{ id: 'personal', from, to: { kind: 'normal', normalId: 'n_sara' }, status: 'accepted' }, { id: 'wrong', from, to: { kind: 'virtual', virtualId: 'qa-wrong-admin' }, status: 'accepted' }],
        groups: [{ id: 'should-hide', ownerVirtualId: from.virtualId, entityId: org.id, name: 'Hidden group', explicitMemberIds: ['qa-wrong-admin'] }] })
      location.hash = '#/directory'
    }, { classification, admin })
    await expect(page.locator('main')).toHaveAttribute('data-route', '/directory')
    await expect(page.locator('.resource-tabs button')).toHaveCount(1)
    await expect(page.locator('.resource-tabs')).toContainText('People')
    await expect(page.locator('.resource-person')).toHaveCount(1)
    await expect(page.locator('.resource-person')).toContainText('qa-matching-admin')
    expect(await page.evaluate(() => {
      const s = (window as any).directory19.getState()
      return ['qa-matching-admin', 'qa-wrong-admin', 'qa-unlinked-admin'].map(virtualId => s.canCommunicate(s.active, { kind: 'virtual', virtualId })).concat(s.canCommunicate(s.active, { kind: 'normal', normalId: 'n_sara' }))
    })).toEqual([true, false, false, false])
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.reload({ waitUntil: 'domcontentloaded' }); await bind(page)
    await expect(page.locator('.resource-tabs button')).toHaveCount(1)
    await expect(page.locator('.resource-person')).toHaveCount(1)
    // Switching identity must restore the ordinary directory tabs.
    await page.evaluate(() => (window as any).directory19.getState().setActive({ kind: 'normal', normalId: 'n_hossam' }))
    await expect(page.locator('.resource-tabs button')).toHaveCount(5)
  })
}

test('structure directory resolves the signed-in host assignment, including an explicit empty link', async ({ page }) => {
  await page.evaluate(() => {
    const store = (window as any).directory19, state = store.getState()
    state.signIn('n_hossam')
    const base = state.virtuals.find((v: any) => v.entityId === 'e_nestle')
    const node = (id: string) => ({ id, entityId: base.entityId, kind: 'corporate', level: 1, name: id, code: id })
    store.setState({ structures: [node('legacy-node'), node('hossam-node'), node('sara-node')], virtuals: [{ ...base, id: 'multi-host', duration: { open: true }, status: 'active', structure: { corporate: 'legacy-node' }, linkedNormalId: 'n_hossam', links: [
      { normalId: 'n_hossam', status: 'active', structure: { corporate: 'hossam-node' } }, { normalId: 'n_sara', status: 'active', structure: { corporate: 'sara-node' } },
    ] }], active: { kind: 'virtual', virtualId: 'multi-host' } })
    location.hash = '#/directory'
  })
  await page.locator('.resource-tabs-structures button').first().click()
  await expect(page.locator('.resource-structure')).toHaveCount(1)
  await expect(page.locator('.resource-structure')).toContainText('hossam-node')
  await page.evaluate(() => { const s = (window as any).directory19.getState(); s.signIn('n_sara'); s.setActive({ kind: 'virtual', virtualId: 'multi-host' }) })
  await expect(page.locator('.resource-structure')).toContainText('sara-node')
  await page.evaluate(() => { const store = (window as any).directory19; store.setState({ virtuals: store.getState().virtuals.map((v: any) => ({ ...v, links: v.links.map((l: any) => ({ ...l, structure: {} })) })) }) })
  await expect(page.locator('.resource-structure')).toHaveCount(0)
})

test('expired links and delegations produce English no-reply notices without changing old messages', async ({ page }) => {
  const result = await page.evaluate(() => {
    const store = (window as any).directory19, state = store.getState()
    state.signIn('n_hossam')
    const base = state.virtuals.find((v: any) => v.entityId === 'e_nestle')
    const past = { open: false, to: '2001-01-01' }, existing = { id: 'history', subject: 'Previous notice / سابق', body: 'Retained / محفوظ', createdAt: new Date().toISOString(), system: true, from: { kind: 'normal', normalId: 'n_sara' }, to: [{ kind: 'normal', normalId: 'n_hossam' }], readBy: [], savedBy: [] }
    store.setState({ messages: [existing], virtuals: [{ ...base, duration: { open: true }, status: 'active', links: [{ normalId: 'n_hossam', status: 'active', validity: past, delegations: [{ subject: 'Approve purchases', validity: past }] }] }] })
    store.getState().sweepDeadlines()
    return store.getState().messages
  })
  expect(result).toHaveLength(3)
  expect(result[0].body).toBe('Retained / محفوظ')
  for (const message of result.slice(1)) {
    expect(message.subject + message.body).not.toMatch(/[\u0600-\u06ff]/)
    expect(message.body).toContain('This is an automated no-reply notice.')
    expect(message.system).toBe(true)
  }
})
