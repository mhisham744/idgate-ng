import { test, expect, type Page } from '@playwright/test'

const start = Date.parse('2026-12-14T12:00:00.000Z')
const at = (seconds: number) => new Date(start + seconds * 1000)
const storeUrls = new WeakMap<Page, string>()

async function bindStore(page: Page) {
  // Playwright's clock replaces performance entries. Observe real module URLs on
  // the test side so Vite HMR cannot accidentally create a second store instance.
  const url = storeUrls.get(page)
  if (!url) throw new Error('The app store module was not requested')
  await page.evaluate(async url => {
    const { useStore } = await import(url)
    ;(window as any).follow18Store = useStore
  }, url)
}

async function addPost(page: Page, body: string, seconds: number) {
  await page.evaluate(({ body, createdAt }) => {
    const store = (window as any).follow18Store
    store.setState({ posts: [...store.getState().posts, { id: body, author: { kind: 'normal', normalId: 'qa-follow-author' }, body, createdAt, category: 'friend', reactionsBy: {}, comments: [], savedBy: [] }] })
  }, { body, createdAt: at(seconds).toISOString() })
}

async function followSheet(page: Page) {
  await page.getByRole('button', { name: 'Find people to follow', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: 'Follow people', exact: true })
  await sheet.getByPlaceholder('Search by name…', { exact: true }).fill('QA Follow Author')
  return sheet
}

test.beforeEach(async ({ page }) => {
  page.on('request', request => {
    if (new URL(request.url()).pathname === '/src/store/index.ts') storeUrls.set(page, request.url())
  })
  // Every API request is intercepted before startup; fixtures stay in this browser.
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    return route.fulfill({ status: path === '/api/state' ? 404 : 200, json: path === '/api/presence' ? { now: Date.now(), people: {} } : path === '/api/egypt-news' ? { items: [] } : {} })
  })
  await page.clock.setFixedTime(at(0))
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor()
  await bindStore(page)
  await page.evaluate(() => {
    const store = (window as any).follow18Store
    store.getState().signIn('n_hossam')
    const state = store.getState(), template = state.normals.find((person: any) => person.id === 'n_sara') ?? state.normals[0]
    store.setState({
      normals: [...state.normals, { ...template, id: 'qa-follow-author', fullName: 'QA Follow Author', firstName: 'QA', surname: 'Author', searchName: 'QA Follow Author', internalCode: 'QAFOLLOWAUTH@IDGate.123', followMe: true }],
      active: { kind: 'normal', normalId: 'n_hossam' }, follows: [], followHistory: undefined, posts: [], contactRequests: [],
      inboxScopeByNormal: { ...state.inboxScopeByNormal, n_hossam: 'active' },
      newsFeedByNormal: { ...state.newsFeedByNormal, n_hossam: { enabled: false, scope: 'all' } },
    })
    location.hash = '#/'
  })
  await expect(page.getByRole('button', { name: 'Find people to follow', exact: true })).toBeVisible()
})

test('following is prospective; unfollow and refollow retain delivered posts without backfilling gaps', async ({ page }) => {
  await addPost(page, 'QA before first follow', -1)
  await expect(page.getByText('QA before first follow', { exact: true })).toHaveCount(0)
  let sheet = await followSheet(page)
  await sheet.getByRole('button', { name: 'Follow', exact: true }).click()
  await expect(sheet.getByRole('button', { name: 'Following', exact: true })).toBeVisible()
  await sheet.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.getByText('QA before first follow', { exact: true })).toHaveCount(0)
  await addPost(page, 'QA at first follow', 0)
  await addPost(page, 'QA delivered in first period', 1)
  await expect(page.getByText('QA at first follow', { exact: true })).toBeVisible()
  await expect(page.getByText('QA delivered in first period', { exact: true })).toBeVisible()

  await page.clock.setFixedTime(at(3))
  sheet = await followSheet(page)
  await sheet.getByRole('button', { name: 'Following', exact: true }).click()
  await expect(sheet.getByRole('button', { name: 'Follow', exact: true })).toBeVisible()
  await sheet.getByRole('button', { name: 'Close', exact: true }).click()
  await addPost(page, 'QA posted at unfollow', 3)
  await addPost(page, 'QA posted in unfollow gap', 4)
  await expect(page.getByText('QA delivered in first period', { exact: true })).toBeVisible()
  await expect(page.getByText('QA posted at unfollow', { exact: true })).toHaveCount(0)
  await expect(page.getByText('QA posted in unfollow gap', { exact: true })).toHaveCount(0)

  await page.reload()
  await bindStore(page)
  await expect(page.getByText('QA delivered in first period', { exact: true })).toBeVisible()
  await expect(page.getByText('QA posted in unfollow gap', { exact: true })).toHaveCount(0)
  const closed = await page.evaluate(() => ({ follows: (window as any).follow18Store.getState().follows, history: (window as any).follow18Store.getState().followHistory }))
  expect(closed.follows).toEqual([])
  expect(closed.history).toHaveLength(1)
  expect(closed.history[0]).toMatchObject({ followerNormalId: 'n_hossam', followeeNormalId: 'qa-follow-author', createdAt: at(0).toISOString(), endedAt: at(3).toISOString() })

  await page.clock.setFixedTime(at(5))
  sheet = await followSheet(page)
  await sheet.getByRole('button', { name: 'Follow', exact: true }).click()
  await sheet.getByRole('button', { name: 'Close', exact: true }).click()
  await addPost(page, 'QA delivered in second period', 5)
  await expect(page.getByText('QA delivered in second period', { exact: true })).toBeVisible()
  await expect(page.getByText('QA delivered in first period', { exact: true })).toBeVisible()
  for (const body of ['QA before first follow', 'QA posted at unfollow', 'QA posted in unfollow gap']) await expect(page.getByText(body, { exact: true })).toHaveCount(0)
  await page.reload()
  await expect(page.locator('.cw-post-list .cw-post')).toHaveCount(3)
})

test('removing a follower closes their delivery period but preserves their old posts', async ({ page }) => {
  await page.evaluate(() => (window as any).follow18Store.getState().follow('qa-follow-author'))
  await addPost(page, 'QA received before follower removal', 1)
  await page.clock.setFixedTime(at(2))
  await page.evaluate(() => {
    ;(window as any).follow18Store.getState().signIn('qa-follow-author')
    location.hash = '#/directory'
  })
  await page.getByRole('button', { name: /^Followers/ }).click()
  await page.getByRole('button', { name: 'Remove follower', exact: true }).click()
  await expect(page.getByText('No followers yet', { exact: true })).toBeVisible()
  await addPost(page, 'QA not delivered after follower removal', 3)
  await page.evaluate(() => {
    ;(window as any).follow18Store.getState().signIn('n_hossam')
    location.hash = '#/'
  })
  await expect(page.getByText('QA received before follower removal', { exact: true })).toBeVisible()
  await expect(page.getByText('QA not delivered after follower removal', { exact: true })).toHaveCount(0)
  await page.reload()
  await expect(page.getByText('QA received before follower removal', { exact: true })).toBeVisible()
})

test('completed periods respect active identity and unified inbox while contact and explicit access remain intact', async ({ page }) => {
  await page.evaluate(startedAt => {
    const store = (window as any).follow18Store, state = store.getState()
    const template = state.virtuals.find((role: any) => role.entityId === 'e_nestle')
    const ownRole = { ...template, id: 'qa-follow-owned-role', status: 'active', linkedNormalId: 'n_hossam', links: [{ normalId: 'n_hossam', status: 'active' }], validity: undefined, delegation: undefined, delegations: undefined }
    const post = (id: string, author: any, audience?: string[]) => ({ id, author, body: id, createdAt: startedAt, category: 'friend', reactionsBy: {}, comments: [], savedBy: [], ...(audience ? { audience } : {}) })
    store.setState({
      virtuals: [...state.virtuals, ownRole, { ...ownRole, id: 'qa-follow-area-publisher', linkedNormalId: 'n_mohamed', links: [{ normalId: 'n_mohamed', status: 'active' }] }],
      followHistory: [{ id: 'completed-follow', followerNormalId: 'n_hossam', followeeNormalId: 'qa-follow-author', createdAt: startedAt, endedAt: new Date(Date.parse(startedAt) + 1000).toISOString() }],
      posts: [
        post('QA retained personal delivery', { kind: 'normal', normalId: 'qa-follow-author' }),
        post('QA explicitly addressed to virtual', { kind: 'normal', normalId: 'qa-follow-author' }, ['v:qa-follow-owned-role']),
        post('QA explicit exclusion overrides follow', { kind: 'normal', normalId: 'qa-follow-author' }, ['n:n_mohamed']),
        post('QA accepted contact access', { kind: 'normal', normalId: 'n_mohamed' }),
        post('QA shared communication area access', { kind: 'virtual', virtualId: 'qa-follow-area-publisher' }),
      ],
      contactRequests: [{ id: 'qa-contact', from: { kind: 'normal', normalId: 'n_hossam' }, to: { kind: 'normal', normalId: 'n_mohamed' }, status: 'accepted', createdAt: startedAt }],
    })
  }, at(0).toISOString())
  await expect(page.getByText('QA retained personal delivery', { exact: true })).toBeVisible()
  await expect(page.getByText('QA accepted contact access', { exact: true })).toBeVisible()
  await expect(page.getByText('QA explicitly addressed to virtual', { exact: true })).toHaveCount(0)
  await expect(page.getByText('QA shared communication area access', { exact: true })).toHaveCount(0)
  await expect(page.getByText('QA explicit exclusion overrides follow', { exact: true })).toHaveCount(0)
  await page.evaluate(() => (window as any).follow18Store.setState({ active: { kind: 'virtual', virtualId: 'qa-follow-owned-role' } }))
  await expect(page.getByText('QA retained personal delivery', { exact: true })).toHaveCount(0)
  await expect(page.getByText('QA accepted contact access', { exact: true })).toHaveCount(0)
  await expect(page.getByText('QA explicitly addressed to virtual', { exact: true })).toBeVisible()
  await expect(page.getByText('QA shared communication area access', { exact: true })).toBeVisible()
  await page.evaluate(() => {
    const store = (window as any).follow18Store
    store.setState({ inboxScopeByNormal: { ...store.getState().inboxScopeByNormal, n_hossam: 'unified' } })
  })
  await expect(page.getByText('QA retained personal delivery', { exact: true })).toBeVisible()
  await expect(page.getByText('QA accepted contact access', { exact: true })).toBeVisible()
  await expect(page.getByText('QA explicitly addressed to virtual', { exact: true })).toBeVisible()
  await expect(page.getByText('QA explicit exclusion overrides follow', { exact: true })).toHaveCount(0)
})

test('follow actions remain idempotent and roll back memory if browser persistence fails', async ({ page }) => {
  const result = await page.evaluate(() => {
    const store = (window as any).follow18Store, state = () => store.getState()
    const saved = () => JSON.stringify({ follows: state().follows, history: state().followHistory })
    const attempt = (action: () => void) => {
      const before = saved(), original = Storage.prototype.setItem
      let error = ''
      try {
        Storage.prototype.setItem = () => { throw new DOMException('QA quota exceeded', 'QuotaExceededError') }
        try { action() } catch (cause) { error = (cause as Error).message }
      } finally { Storage.prototype.setItem = original }
      return { error, unchanged: saved() === before }
    }
    const follow = attempt(() => state().follow('qa-follow-author'))
    state().follow('qa-follow-author'); state().follow('qa-follow-author')
    const oneActive = state().follows.length
    const unfollow = attempt(() => state().unfollow('qa-follow-author'))
    state().signIn('qa-follow-author')
    const remove = attempt(() => state().removeFollower('n_hossam'))
    state().removeFollower('n_hossam'); state().removeFollower('n_hossam')
    return { follow, unfollow, remove, oneActive, active: state().follows.length, closed: state().followHistory.length }
  })
  const rejected = { error: 'The follow change could not be saved on this device.', unchanged: true }
  expect(result).toEqual({ follow: rejected, unfollow: rejected, remove: rejected, oneActive: 1, active: 0, closed: 1 })
})

test('Home and Directory show failed follow saves and let the user retry on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.evaluate(() => {
    const original = Storage.prototype.setItem
    ;(window as any).blockFollowSave = true
    Storage.prototype.setItem = function(key, value) {
      if (key === 'idgate.app' && (window as any).blockFollowSave) throw new DOMException('QA quota exceeded', 'QuotaExceededError')
      original.call(this, key, value)
    }
  })
  const error = 'We couldn’t save this change on your device. Please try again.'
  const sheet = await followSheet(page)
  await sheet.getByRole('button', { name: 'Follow', exact: true }).click()
  await expect(sheet.getByRole('alert')).toHaveText(error)
  await expect(sheet.getByRole('button', { name: 'Follow', exact: true })).toBeVisible()
  await page.evaluate(() => { (window as any).blockFollowSave = false })
  await sheet.getByRole('button', { name: 'Follow', exact: true }).click()
  await expect(sheet.getByRole('alert')).toHaveCount(0)
  await expect(sheet.getByRole('button', { name: 'Following', exact: true })).toBeVisible()
  await page.evaluate(() => { (window as any).blockFollowSave = true })
  await sheet.getByRole('button', { name: 'Following', exact: true }).click()
  await expect(sheet.getByRole('alert')).toHaveText(error)
  await expect(sheet.getByRole('button', { name: 'Following', exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await sheet.getByRole('button', { name: 'Close', exact: true }).click()

  await page.evaluate(() => { location.hash = '#/directory' })
  await page.getByRole('button', { name: /^Followed/ }).click()
  await page.getByRole('button', { name: 'Unfollow', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText(error)
  await expect(page.getByRole('button', { name: 'Unfollow', exact: true })).toBeVisible()
  await page.evaluate(() => { (window as any).blockFollowSave = false })
  await page.getByRole('button', { name: 'Unfollow', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.getByText('You are not following anyone', { exact: true })).toBeVisible()

  await page.evaluate(() => {
    const state = (window as any).follow18Store.getState()
    state.follow('qa-follow-author'); state.signIn('qa-follow-author')
    ;(window as any).blockFollowSave = true
  })
  await page.getByRole('button', { name: /^Followers/ }).click()
  await page.getByRole('button', { name: 'Remove follower', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText(error)
  await expect(page.getByRole('button', { name: 'Remove follower', exact: true })).toBeVisible()
  await page.evaluate(() => { (window as any).blockFollowSave = false })
  await page.getByRole('button', { name: 'Remove follower', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.getByText('No followers yet', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
