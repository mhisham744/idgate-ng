import { test, expect, type Page, type Route } from '@playwright/test'

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

const headlines = Array.from({ length: 7 }, (_, index) => ({
  id: 'qa-headline-' + (index + 1),
  title: index === 0 ? 'Cairo businesses expand regional partnerships with a new investment programme' : 'Business headline ' + (index + 1),
  link: 'https://example.com/business/' + (index + 1),
  source: index % 2 ? 'Market Journal' : 'Cairo Business Review',
  publishedAt: '2026-12-14T10:00:00Z', snippet: 'Independent reporting for business decision makers.',
  image: '', domain: 'example.com',
}))

interface NewsFixture {
  items: typeof headlines
  mode: 'ready' | 'empty' | 'unavailable' | 'loading'
  requests: URL[]
  pending: Route[]
}
const newsFixtures = new WeakMap<Page, NewsFixture>()
const moduleUrls = new WeakMap<Page, string>()

async function bindStore(page: Page) {
  const url = moduleUrls.get(page)
  if (!url) throw new Error('App store module was not loaded')
  await page.evaluate(async url => { (window as any).homeFeedStore = (await import(url)).useStore }, url)
}

async function fits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(await page.locator('main').evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
}

async function enableNews(page: Page, mode: NewsFixture['mode'] = 'ready') {
  newsFixtures.get(page)!.mode = mode
  await page.evaluate(() => (window as any).homeFeedStore.getState().setNewsFeedEnabled(true))
}

async function restrictedIdentity(page: Page) {
  await page.evaluate(() => {
    const store = (window as any).homeFeedStore, state = store.getState()
    const role = { ...state.virtuals[0], id: 'qa-home-restricted', status: 'active', profileIds: [], linkedNormalId: 'n_hossam', links: [{ normalId: 'n_hossam', status: 'active' }], validity: undefined, delegation: undefined, delegations: undefined }
    store.setState({ virtuals: [...state.virtuals.filter((item: any) => item.id !== role.id), role], active: { kind: 'virtual', virtualId: role.id } })
  })
}

async function appearance(page: Page, lang: 'en' | 'ar', theme: 'light' | 'dark') {
  await page.evaluate(async ({ lang, theme }) => {
    const i18nModule = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/i18n/index.ts')).at(-1) ?? '/src/i18n/index.ts'
    const themeModule = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/theme.ts')).at(-1) ?? '/src/theme.ts'
    const { useI18n } = await import(i18nModule), { useTheme } = await import(themeModule)
    useI18n.getState().setLang(lang); useTheme.getState().setTheme(theme)
  }, { lang, theme })
}

test.beforeEach(async ({ page }) => {
  const fixture: NewsFixture = { items: headlines, mode: 'empty', requests: [], pending: [] }
  newsFixtures.set(page, fixture)
  page.on('request', request => { if (new URL(request.url()).pathname === '/src/store/index.ts') moduleUrls.set(page, request.url()) })
  // Every API is mocked before startup. These tests never read or write shared data.
  await page.route('**/api/**', route => {
    const url = new URL(route.request().url())
    if (url.pathname === '/api/egypt-news') {
      fixture.requests.push(url)
      if (fixture.mode === 'loading') { fixture.pending.push(route); return }
      return route.fulfill({ status: fixture.mode === 'unavailable' ? 503 : 200, json: { items: fixture.mode === 'ready' ? fixture.items : [] } })
    }
    return route.fulfill({ status: url.pathname === '/api/state' ? 404 : 200, json: url.pathname === '/api/presence' ? { now: Date.now(), people: {} } : {} })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor()
  await bindStore(page)
  await page.evaluate(() => {
    const store = (window as any).homeFeedStore, state = store.getState()
    const sara = state.normals.find((person: any) => person.id === 'n_sara')
    store.setState({
      posts: [], follows: [], followHistory: [], messages: [], notifications: [], contactRequests: [], linkRequests: [], quickAccessByNormal: {},
      normals: [...state.normals.map((person: any) => person.id === 'n_hossam' ? { ...person, career: { ...person.career, industry: 'Finance' } } : person), { ...sara, id: 'qa-home-follow', fullName: 'QA Home Contact', firstName: 'QA', surname: 'Contact', searchName: 'QA Home Contact', internalCode: 'QAHOMEFOLLOW', followMe: true }],
      inboxScopeByNormal: { ...state.inboxScopeByNormal, n_hossam: 'active' },
      newsFeedByNormal: { ...state.newsFeedByNormal, n_hossam: { enabled: false, scope: 'all' } },
    })
    store.getState().signIn('n_hossam')
    location.hash = '#/home'
  })
  await expect(page.locator('main')).toHaveAttribute('data-route', '/home')
})

test.afterEach(async ({ page }) => {
  await Promise.allSettled(newsFixtures.get(page)!.pending.map(route => route.abort()))
})

test('empty network uses an IDGate welcome post without persisting synthetic account activity', async ({ page }, testInfo) => {
  const welcome = page.getByTestId('welcome-feed-post')
  await expect(page.locator('.cw-post-list > article')).toHaveCount(1)
  await expect(welcome).toHaveAccessibleName('Welcome post from IDGate')
  await expect(welcome).toContainText('IDGate team')
  await expect(welcome).toContainText('Welcome note')
  expect(await page.evaluate(() => (window as any).homeFeedStore.getState().posts)).toEqual([])
  await welcome.getByRole('button', { name: 'Follow people', exact: true }).click()
  const follow = page.getByRole('dialog', { name: 'Follow people', exact: true })
  await expect(follow).toBeVisible()
  await follow.getByPlaceholder('Search by name…', { exact: true }).fill('QA Home Contact')
  await follow.getByRole('button', { name: 'Follow', exact: true }).click()
  await expect(follow.getByRole('button', { name: 'Following', exact: true })).toBeVisible()
  await follow.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(welcome).toBeVisible()
  await page.reload({ waitUntil: 'domcontentloaded' })
  await bindStore(page)
  await expect(welcome).toBeVisible()
  expect(await page.evaluate(() => (window as any).homeFeedStore.getState().posts)).toEqual([])
  await fits(page)
  await page.screenshot({ path: testInfo.outputPath('welcome-mobile-light.png'), fullPage: true })
})

test('welcome writing action focuses the composer and a real posted update replaces the welcome', async ({ page }) => {
  const welcome = page.getByTestId('welcome-feed-post')
  const composer = page.locator('.cw-feed-compose textarea')
  await welcome.getByRole('button', { name: 'Write a post', exact: true }).click()
  await expect(composer).toBeFocused()
  await composer.fill('Our first mobile network update')
  await page.locator('.cw-feed-compose').getByRole('button', { name: 'Send', exact: true }).click()
  await expect(welcome).toHaveCount(0)
  await expect(page.locator('.cw-post-list .cw-post')).toHaveCount(1)
  await expect(page.locator('.cw-post-list')).toContainText('Our first mobile network update')
  const posts = await page.evaluate(() => (window as any).homeFeedStore.getState().posts)
  expect(posts).toHaveLength(1)
  expect(posts[0]).toMatchObject({ body: 'Our first mobile network update', author: { kind: 'normal', normalId: 'n_hossam' } })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(welcome).toHaveCount(0)
  await expect(page.locator('.cw-post-list')).toContainText('Our first mobile network update')
})

test('welcome and composer respect the active identity’s posting permission', async ({ page }) => {
  await restrictedIdentity(page)
  const welcome = page.getByTestId('welcome-feed-post')
  await expect(welcome).toBeVisible()
  await expect(welcome.getByRole('button', { name: 'Write a post', exact: true })).toHaveCount(0)
  await expect(page.locator('.cw-feed-compose textarea')).toBeDisabled()
  await expect(page.locator('.cw-feed-compose').getByRole('button', { name: 'Send', exact: true })).toHaveCount(0)
  await welcome.getByRole('button', { name: 'Follow people', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Follow people', exact: true })).toBeVisible()
  expect(await page.evaluate(() => (window as any).homeFeedStore.getState().posts)).toEqual([])
})

test('news digest previews two stories, expands to five and preserves preferences, refresh and both inbox scopes', async ({ page }) => {
  await enableNews(page)
  const digest = page.locator('.news-digest'), stories = digest.locator('.news-digest-story')
  const fixture = newsFixtures.get(page)!
  await expect(digest).toHaveAttribute('data-mode', 'active')
  await expect(stories).toHaveCount(2)
  await expect(digest.locator('.news-digest-lead')).toHaveCount(1)
  expect((await page.getByTestId('welcome-feed-post').boundingBox())!.y).toBeLessThan((await digest.boundingBox())!.y)
  await digest.getByRole('button', { name: 'Show all', exact: true }).click()
  await expect(stories).toHaveCount(5)
  await expect(digest).not.toContainText('Business headline 6')
  await expect(digest).not.toContainText('Business headline 7')
  await expect(digest.getByRole('button', { name: 'Show less', exact: true })).toHaveAttribute('aria-expanded', 'true')
  await digest.getByRole('button', { name: 'Show less', exact: true }).click()
  await expect(stories).toHaveCount(2)
  const count = fixture.requests.length
  await digest.getByRole('button', { name: 'Refresh', exact: true }).click()
  await expect.poll(() => fixture.requests.length).toBeGreaterThan(count)
  await expect(stories).toHaveCount(2)
  await digest.getByRole('button', { name: 'Feed preferences', exact: true }).click()
  const preferences = page.getByRole('dialog', { name: 'Business News', exact: true })
  await preferences.getByRole('button', { name: 'For this identity', exact: true }).click()
  await expect.poll(() => fixture.requests.at(-1)?.searchParams.get('scope')).toBe('auto')
  expect(fixture.requests.at(-1)?.searchParams.get('industry')).toBe('Finance')
  await preferences.getByRole('button', { name: 'All business', exact: true }).click()
  await expect.poll(() => fixture.requests.at(-1)?.searchParams.get('scope')).toBe('all')
  expect(fixture.requests.at(-1)?.searchParams.has('industry')).toBe(false)
  await preferences.getByRole('button', { name: 'Close', exact: true }).click()
  await page.evaluate(() => (window as any).homeFeedStore.getState().setInboxScope('unified'))
  await expect(digest).toHaveAttribute('data-mode', 'unified')
  await expect(stories).toHaveCount(2)
  await digest.getByRole('button', { name: 'Feed preferences', exact: true }).click()
  await preferences.getByRole('button', { name: 'Open all preferences', exact: true }).click()
  await expect(page.locator('main')).toHaveAttribute('data-route', '/settings')
  await page.evaluate(() => { location.hash = '#/home' })
  await digest.getByRole('button', { name: 'Feed preferences', exact: true }).click()
  await preferences.getByRole('button', { name: 'Turn off this feed', exact: true }).click()
  await expect(digest).toHaveCount(0)
  await expect(page.getByTestId('welcome-feed-post')).toBeVisible()
  await page.reload({ waitUntil: 'domcontentloaded' })
  await bindStore(page)
  await expect(digest).toHaveCount(0)
  expect(await page.evaluate(() => (window as any).homeFeedStore.getState().newsFeed())).toEqual({ enabled: false, scope: 'all' })
})

test('sharing a headline creates one structured link post and removes the welcome', async ({ page }) => {
  await enableNews(page)
  const digest = page.locator('.news-digest')
  const articleLink = digest.locator('.news-digest-lead a').first()
  await expect(articleLink).toHaveAttribute('href', headlines[0].link)
  await expect(articleLink).toHaveAttribute('target', '_blank')
  await expect(articleLink).toHaveAttribute('rel', /noopener/)
  await digest.getByRole('button', { name: 'Share to feed', exact: true }).first().click()
  const share = page.getByRole('dialog', { name: 'Share headline', exact: true })
  await share.getByPlaceholder('Add a note (optional)…', { exact: true }).fill('Worth discussing with our team')
  await share.getByRole('button', { name: 'Post to feed', exact: true }).click()
  await expect(share).toHaveCount(0)
  await expect(page.getByTestId('welcome-feed-post')).toHaveCount(0)
  await expect(page.locator('.cw-post-list .cw-post')).toHaveCount(1)
  const posts = await page.evaluate(() => (window as any).homeFeedStore.getState().posts)
  expect(posts).toHaveLength(1)
  expect(posts[0]).toMatchObject({
    body: 'Worth discussing with our team', category: 'news', author: { kind: 'normal', normalId: 'n_hossam' },
    link: { url: headlines[0].link, title: headlines[0].title, source: headlines[0].source, image: headlines[0].image, domain: headlines[0].domain },
  })
  expect(posts[0].body).not.toContain('https://')
  await expect(page.locator('.cw-post-list a').filter({ hasText: headlines[0].title })).toHaveAttribute('href', headlines[0].link)
  expect((await digest.boundingBox())!.y).toBeLessThan((await page.locator('.cw-post-list').boundingBox())!.y)
})

test('news sharing responds to permission revocation and identity switches without publishing', async ({ page }) => {
  await enableNews(page)
  // This virtual account cannot change the person's news preference itself.
  await restrictedIdentity(page)
  const digest = page.locator('.news-digest')
  await expect(digest.locator('.news-digest-story')).toHaveCount(2)
  await expect(digest.getByRole('button', { name: 'Share to feed', exact: true })).toHaveCount(0)
  await page.evaluate(() => {
    const store = (window as any).homeFeedStore, state = store.getState()
    const role = state.virtuals.find((item: any) => item.id === 'qa-home-restricted')
    store.setState({
      profiles: [...state.profiles, { id: 'qa-home-posting', entityId: role.entityId, name: 'QA posting', permissions: { 'post.send': { create: true, display: true, change: false, delete: false } } }],
      virtuals: state.virtuals.map((item: any) => item.id === role.id ? { ...item, profileIds: ['qa-home-posting'] } : item),
    })
  })
  await digest.getByRole('button', { name: 'Share to feed', exact: true }).first().click()
  const share = page.getByRole('dialog', { name: 'Share headline', exact: true })
  await expect(share.getByRole('button', { name: 'Post to feed', exact: true })).toBeEnabled()
  await page.evaluate(() => {
    const store = (window as any).homeFeedStore
    store.setState({ profiles: store.getState().profiles.filter((item: any) => item.id !== 'qa-home-posting') })
  })
  await expect(share.getByRole('button', { name: 'Post to feed', exact: true })).toBeDisabled()
  await expect(digest.getByRole('button', { name: 'Share to feed', exact: true })).toHaveCount(0)
  await page.evaluate(() => (window as any).homeFeedStore.setState({ active: { kind: 'normal', normalId: 'n_hossam' } }))
  await expect(share).toHaveCount(0)
  expect(await page.evaluate(() => (window as any).homeFeedStore.getState().posts)).toEqual([])
})

test('loading, empty and unavailable news keep the welcome visible and leave account posts untouched', async ({ page }) => {
  await enableNews(page, 'loading')
  const fixture = newsFixtures.get(page)!, digest = page.locator('.news-digest')
  const welcome = page.getByTestId('welcome-feed-post'), status = digest.locator('.news-digest-status')
  await expect(status).toHaveAttribute('role', 'status')
  await expect(status).toContainText('Fetching headlines…')
  await expect(welcome).toBeVisible()
  expect((await welcome.boundingBox())!.y).toBeLessThan((await digest.boundingBox())!.y)
  await expect.poll(() => fixture.pending.length).toBeGreaterThan(0)
  const pending = fixture.pending.splice(0)
  await Promise.all(pending.map(route => route.fulfill({ json: { items: [] } })))
  await expect(status).toContainText('No fresh headlines right now.')
  await expect(welcome).toBeVisible()
  fixture.mode = 'unavailable'
  await digest.getByRole('button', { name: 'Refresh', exact: true }).click()
  await expect(status).toContainText('Live news needs the hosted build — not available here.')
  await expect(welcome).toBeVisible()
  expect(await page.evaluate(() => (window as any).homeFeedStore.getState().posts)).toEqual([])
  await fits(page)
})

for (const lang of ['en', 'ar'] as const) for (const theme of ['light', 'dark'] as const) {
  test('Home welcome and news digest fit 320px and desktop in ' + lang + ' ' + theme, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 320, height: 740 })
    await appearance(page, lang, theme)
    await enableNews(page)
    const digest = page.locator('.news-digest')
    await expect(page.getByTestId('welcome-feed-post')).toBeVisible()
    await expect(digest.locator('.news-digest-story')).toHaveCount(2)
    await fits(page)
    await page.screenshot({ path: testInfo.outputPath('home-' + lang + '-' + theme + '-320.png'), fullPage: true })
    await page.getByTestId('welcome-feed-post').screenshot({ path: testInfo.outputPath('welcome-' + lang + '-' + theme + '-320.png') })
    await digest.screenshot({ path: testInfo.outputPath('news-' + lang + '-' + theme + '-320.png') })
    await digest.getByRole('button', { name: lang === 'ar' ? 'عرض الكل' : 'Show all', exact: true }).click()
    await expect(digest.locator('.news-digest-story')).toHaveCount(5)
    await fits(page)
    await page.screenshot({ path: testInfo.outputPath('news-expanded-' + lang + '-' + theme + '-320.png'), fullPage: true })
    await digest.getByRole('button', { name: lang === 'ar' ? 'تفضيلات التغذية' : 'Feed preferences', exact: true }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await fits(page)
    await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
    await page.setViewportSize({ width: 1440, height: 1000 })
    await page.evaluate(() => { window.scrollTo(0, 0); document.querySelector('main')?.scrollTo(0, 0) })
    await fits(page)
    await page.screenshot({ path: testInfo.outputPath('home-' + lang + '-' + theme + '-desktop.png'), fullPage: true })
  })
}
