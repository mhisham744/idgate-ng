// Uses isolated browser storage and blocks shared API writes.
import { mkdir, writeFile } from 'node:fs/promises'
const { chromium, webkit, expect } = await import(process.env.PLAYWRIGHT_MODULE || '@playwright/test')
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:5187'
const output = process.env.TEST_OUTPUT_DIR || '/tmp/idgate-concept-7-9'
await mkdir(output, { recursive: true })
const results = []

async function go(page, route) {
  await page.evaluate(route => { location.hash = '#' + route }, route)
  await expect(page.locator('main')).toHaveAttribute('data-route', route)
}
async function boot(page) {
  await page.goto(base, { waitUntil: 'domcontentloaded' })
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map(x => x.name).filter(x => /\/src\/store\/index\.ts(?:\?|$)/.test(x)).at(-1) || '/src/store/index.ts'
    const { useStore } = await import(url)
    window.qaStore = useStore
    useStore.getState().signIn('n_hossam')
    useStore.getState().setInboxScope('active')
    useStore.setState({ notifications: [], contactRequests: ['n_mohamed', 'n_sara'].map((id, i) => ({
      id: 'qa-contact-' + i, from: { kind: 'normal', normalId: 'n_hossam' }, to: { kind: 'normal', normalId: id }, status: 'accepted', createdAt: new Date().toISOString(),
    })) })
  })
  await expect(page.locator('main')).toBeVisible()
}
async function noOverflow(page) {
  expect(await page.evaluate(() => [document.documentElement, ...document.querySelectorAll('main, .ui-dialog-panel, .ui-dialog-body, .classic-note-folders, .cw-tools-layout, .cw-tool-item')]
    .filter(el => el.getClientRects().length && el.scrollWidth > el.clientWidth + 2)
    .map(el => ({ tag: el.tagName, cls: el.className, client: el.clientWidth, scroll: el.scrollWidth })))).toEqual([])
}
async function recipient(dialog) {
  await dialog.locator('.rp-input').fill('Mohamed')
  await dialog.getByRole('option').filter({ hasText: 'Mohamed Samy Hisham' }).first().click()
}
async function schedule(dialog) {
  await dialog.locator('input[type="date"]').fill('2099-12-31')
  await dialog.locator('input[type="time"]').fill('15:00')
}
async function noteState(page) { return page.evaluate(() => JSON.parse(JSON.stringify(window.qaStore.getState().notifications[0]))) }

async function run(browser, engine, name, width, fn, lang = 'en', theme = 'light') {
  if (process.env.TEST_FILTER && ![engine, name, width, lang, theme].join(' ').includes(process.env.TEST_FILTER)) return
  const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width < 1000, isMobile: width < 1000, colorScheme: theme })
  await context.addInitScript(({ lang, theme }) => {
    localStorage.setItem('idgate.lang', JSON.stringify({ state: { lang, ui: lang }, version: 0 }))
    localStorage.setItem('idgate.theme', JSON.stringify({ state: { theme }, version: 0 }))
  }, { lang, theme })
  await context.route('**/api/state**', route => route.fulfill({ status: 404, json: { error: 'isolated test' } }))
  await context.route('**/api/egypt-news**', route => route.fulfill({ json: { items: [] } }))
  const page = await context.newPage()
  page.setDefaultTimeout(12000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  try {
    await boot(page); await fn(page); await noOverflow(page); expect(errors).toEqual([])
    results.push({ engine, name, width, lang, theme, result: 'pass' })
    console.log('PASS', engine, width, lang, theme, name)
  } catch (error) {
    results.push({ engine, name, width, lang, theme, result: 'fail', error: String(error), pageErrors: errors })
    console.error('FAIL', engine, width, lang, theme, name, String(error))
    await page.screenshot({ path: output + '/FAIL-' + [engine, width, lang, theme, name.replaceAll(' ', '-')].join('-') + '.png', fullPage: true }).catch(() => {})
  } finally { await context.close() }
}

for (const [engine, launcher] of [['chromium', chromium], ['webkit', webkit]]) {
  const browser = await launcher.launch({ headless: true })
  try {
    await run(browser, engine, 'personal notification creation', 390, async page => {
      await go(page, '/tools')
      await page.locator('.cw-tool-item').filter({ hasText: 'Notification' }).first().click()
      const dialog = page.getByRole('dialog', { name: 'Create Notification', exact: true })
      await expect(dialog.getByRole('switch')).toHaveCount(0)
      expect(await dialog.locator('select option').allTextContents()).toEqual(expect.arrayContaining(['Event Note', 'Training / Course Note', 'Tender / Purchase Note', 'Other Note']))
      await dialog.locator('select').selectOption('other'); await recipient(dialog)
      await dialog.getByLabel('Subject', { exact: false }).fill('A personal Other Note')
      await dialog.getByLabel('Message', { exact: false }).fill('Please review the attached plan.')
      await schedule(dialog); await noOverflow(page)
      await dialog.getByRole('button', { name: 'Create', exact: true }).click()
      await expect(page.getByRole('dialog')).toHaveCount(0)
      const note = await noteState(page)
      expect(note.kind).toBe('other'); expect(note.needsResponse).toBe(true); expect(note.requiresSignature).toBeUndefined()
      expect(note.from.normalId).toBe('n_hossam'); expect(note.recipients[0].ref.normalId).toBe('n_mohamed')
      await page.evaluate(() => { window.qaStore.getState().signIn('n_mohamed'); window.qaStore.getState().setInboxScope('active') })
      await go(page, '/notifications')
      await expect(page.locator('.classic-note-card-unread')).toHaveCount(1)
      await expect(page.locator('.classic-note-folders .classic-mail-folder-count-unread')).toHaveText('1')
    })

    await run(browser, engine, 'assessment descriptions and type labels', 390, async page => {
      await go(page, '/tools')
      await page.locator('.cw-tool-item').filter({ hasText: 'Valuation' }).click()
      let dialog = page.getByRole('dialog', { name: 'Create Valuation', exact: true })
      expect(await dialog.locator('select option').allTextContents()).toEqual(expect.arrayContaining(['Subject Valuation', 'Event Valuation', 'Project Valuation', 'Decision Valuation', 'Performance Valuation', 'Improvement Valuation', 'Other Valuation']))
      await dialog.getByRole('button', { name: 'Close', exact: true }).click()
      for (const kind of ['Voting', 'Election']) {
        await page.locator('.cw-tool-item').filter({ hasText: kind }).click()
        dialog = page.getByRole('dialog', { name: kind === 'Voting' ? 'Create Vote' : 'Create Election', exact: true })
        await dialog.locator('select').selectOption(kind === 'Voting' ? 'reports' : 'committees')
        await dialog.getByLabel('Description', { exact: false }).first().fill(kind + ' annual review')
        await recipient(dialog)
        if (kind === 'Election') {
          await dialog.getByLabel('Section Description', { exact: false }).fill('Executive board')
          let section = dialog.locator('.border-slate-200').filter({ has: page.getByLabel('Section Description', { exact: false }) }).first()
          await section.locator('input').last().fill('First candidate')
          await dialog.getByRole('button', { name: 'Add section', exact: false }).click()
          await dialog.getByLabel('Section Description', { exact: false }).last().fill('Audit committee')
          section = dialog.locator('.border-slate-200').filter({ has: page.getByLabel('Section Description', { exact: false }) }).last()
          await section.locator('input').last().fill('Second candidate')
        } else await dialog.locator('input:not([type]), input[type="text"]').last().fill('Approve the annual report')
        await schedule(dialog); await noOverflow(page)
        await dialog.getByRole('button', { name: 'Send', exact: true }).click()
        await expect(page.getByRole('dialog')).toHaveCount(0)
        const note = await noteState(page)
        expect(note.subject).toBe(kind + ' annual review')
        if (kind === 'Election') expect(note.sections.map(section => section.name)).toEqual(['Executive board', 'Audit committee'])
        else expect(note.ballot).toEqual(['Approve the annual report'])
      }
    })

    await run(browser, engine, 'pending summary and private duties', 390, async page => {
      await page.evaluate(() => {
        window.qaStore.getState().createNotification({ kind: 'task', to: [{ kind: 'normal', normalId: 'n_mohamed' }, { kind: 'normal', normalId: 'n_sara' }], subject: 'Only my duty status', body: 'Review', targetDate: '2099-12-31', targetTime: '15:00' })
        const note = window.qaStore.getState().notifications[0]
        window.qaStore.setState({ notifications: [{ ...note, recipients: note.recipients.map((rc, i) => ({ ...rc, status: i ? 'pending' : 'accepted' })) }] })
      })
      await page.locator('.classic-activity').getByRole('button', { name: /Pending/ }).click()
      const pending = page.getByRole('dialog', { name: 'Pending', exact: true })
      await expect(pending.getByText('Pending 1', { exact: true })).toHaveCount(1)
      await expect(pending.getByText('Accepted 1', { exact: true })).toHaveCount(1)
      await pending.getByRole('button', { name: 'Close', exact: true }).click()
      await page.evaluate(() => { window.qaStore.getState().signIn('n_mohamed'); window.qaStore.getState().setInboxScope('unified') })
      await page.locator('.classic-activity').getByRole('button', { name: /Duties/ }).click()
      const duties = page.getByRole('dialog', { name: 'Duties', exact: true })
      await expect(duties.getByText('Only my duty status', { exact: true })).toBeVisible()
      await expect(duties.getByText('Accepted', { exact: true })).toHaveCount(1)
      await expect(duties.getByText('Pending', { exact: true })).toHaveCount(0)
      await expect(duties.getByText('Sara', { exact: false })).toHaveCount(0)
      await duties.getByRole('button', { name: 'Close', exact: true }).click()
      await page.evaluate(() => {
        const store = window.qaStore
        store.getState().signIn('n_hossam'); store.getState().setInboxScope('unified')
        const key = store.getState().myActorKeys().find(key => key.startsWith('v:'))
        if (!key) throw new Error('Fixture needs an owned virtual identity')
        const ref = { kind: 'virtual', virtualId: key.slice(2) }
        const note = store.getState().notifications[0]
        store.setState({ notifications: [{ ...note, subject: 'Reply from my other role', to: [ref], recipients: [{ ref, status: 'accepted', thread: [{ id: 'qa-owned-reply', type: 'message', text: 'Role update', by: ref, at: new Date().toISOString(), readBy: [key] }] }] }] })
      })
      await page.locator('.classic-activity').getByRole('button', { name: /Pending/ }).click()
      await expect(page.getByRole('dialog', { name: 'Pending', exact: true }).getByRole('button').filter({ hasText: 'Reply from my other role' }).locator('.bg-rose-500')).toBeVisible()
    })

    for (const width of [1440, 390, 320]) for (const lang of ['en', 'ar']) for (const theme of ['light', 'dark']) {
      await run(browser, engine, 'navigation and vertical sections', width, async page => {
        await expect(page.locator('html')).toHaveAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr')
        if (theme === 'dark') await expect(page.locator('html')).toHaveClass(/dark/)
        await go(page, '/home')
        await expect(page.locator('.cw-home .cw-identity')).toHaveCount(0)
        await expect(page.locator('.classic-sidebar .classic-nav-link')).toHaveCount(5)
        expect(await page.locator('.classic-sidebar').evaluate(el => !!(el.querySelector('.classic-account').compareDocumentPosition(el.querySelector('nav')) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true)
        await go(page, '/tools')
        await expect(page.locator('.cw-context-label')).toHaveCount(0)
        expect(await page.locator('.cw-tools-layout > section').evaluateAll(items => items.map(item => item.className))).toEqual(['cw-tools-primary', 'cw-tool-trust', 'cw-tools-secondary'])
        expect((await page.locator('.cw-tool-catalog').evaluate(el => getComputedStyle(el).gridTemplateColumns)).split(' ')).toHaveLength(1)
        await noOverflow(page); await go(page, '/settings')
        expect(await page.locator('main h2').allTextContents()).toEqual(lang === 'en' ? ['Identity & access', 'Workspace & connections', 'Preferences', 'Information, News & Reports'] : ['الهوية والوصول', 'مساحة العمل والعلاقات', 'التفضيلات', 'معلومات وأخبار وتقارير'])
        const rows = await page.locator('.cw-settings-menu > *').allTextContents()
        const wallet = rows.findIndex(row => row.includes(lang === 'en' ? 'Identity Wallet' : 'محفظة الهوية'))
        expect(wallet).toBeGreaterThan(0)
        expect(rows[wallet - 1]).toContain(lang === 'en' ? 'Digital Tawkeel' : 'التوكيل الرقمي')
        await page.locator('.cw-settings-menu > *').nth(wallet).click()
        await expect(page.locator('main')).toHaveAttribute('data-route', '/settings/wallet')
        await noOverflow(page); await go(page, '/notifications')
        const folders = await page.locator('.classic-note-folder').allTextContents()
        expect(folders.at(-1).trim()).toContain(lang === 'en' ? 'Vacancy Log' : 'سجل الوظائف')
        await page.locator('.classic-note-folder').last().click(); await noOverflow(page)
        if (engine === 'chromium' && width !== 320 && lang === 'en' && theme === 'light') await page.screenshot({ path: output + '/' + width + '-vacancy-log.png' })
      }, lang, theme)
    }
  } finally { await browser.close() }
}
await writeFile(output + '/ui-results.json', JSON.stringify(results, null, 2))
console.log(JSON.stringify({ passed: results.filter(r => r.result === 'pass').length, failed: results.filter(r => r.result === 'fail').length, total: results.length }))
if (results.some(r => r.result === 'fail')) process.exitCode = 1
