// Compiled-release smoke: every application action uses the visible UI.
// A fresh local fixture is installed before boot; ALL /api requests are mocked.
// This may target a staged/production URL without writing shared test data.
import { chromium, webkit, expect } from '@playwright/test'
import { build } from 'esbuild'
import { mkdir, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const base = (process.env.TEST_BASE_URL || 'http://127.0.0.1:5188').replace(/[/]$/, '')
const output = process.env.TEST_OUTPUT_DIR || '/tmp/idgate-concept16-production'
await mkdir(output, { recursive: true })
const bundled = await build({ entryPoints: ['src/data/seed.ts'], bundle: true, platform: 'node', format: 'esm', write: false, tsconfig: 'tsconfig.json', define: { 'import.meta.env': '{}' } })
await writeFile(output + '/seed.mjs', bundled.outputFiles[0].text)
const { buildSeed } = await import(pathToFileURL(output + '/seed.mjs').href)
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jvX0AAAAASUVORK5CYII=', 'base64')
const mediaId = 'd'.repeat(48)
const full = { create: true, change: true, display: true, delete: true }
const permissions = Object.fromEntries([
  'tool.idgatePass', 'tool.idgateNote', 'tool.idgateCode', 'tool.advertising',
  'msg.send', 'msg.reply', 'msg.replyAll', 'msg.forward', 'msg.delete', 'msg.save', 'msg.move',
  'post.send', 'post.react', 'post.comment', 'post.save', 'settings.unifiedInbox',
  'admin.organization.display', 'admin.structure.display', 'admin.profile.display', 'admin.position.display',
  'admin.createVirtualAccount', 'admin.virtual.display', 'admin.virtual.edit', 'admin.delegation.edit', 'admin.marketingServices.edit',
].map(key => [key, full]))

function fixture() {
  const seed = buildSeed()
  const organization = { ...seed.entities.find(item => item.id === 'e_nestle'), status: 'active', marketingServices: true, communicationAreaId: 'qa16-area' }
  const sender = { ...seed.virtuals.find(item => item.entityId === organization.id && item.positionName === 'CEO'), id: 'qa16-issuer', status: 'active', entityClass: 'org-admin', profileIds: ['qa16-profile'], linkedNormalId: 'n_hossam', links: [{ normalId: 'n_hossam', status: 'active' }] }
  const recipient = { ...sender, id: 'qa16-recipient', positionName: 'Communications QA', entityClass: 'com-admin', linkedNormalId: 'n_sara', links: [{ normalId: 'n_sara', status: 'active' }] }
  const privacy = { personalInfo: 'public', contacts: 'public', education: 'public', career: 'public', languages: 'public', virtualEntities: 'public' }
  const normals = seed.normals.filter(person => ['n_hossam', 'n_sara'].includes(person.id)).map(person => ({ ...person, motherTongue: 'Arabic', privacy }))
  return {
    ...seed, normals, entities: [organization], virtuals: [sender, recipient],
    profiles: [{ id: 'qa16-profile', entityId: organization.id, name: 'Requirement 16 QA', permissions }],
    communicationAreas: [{ id: 'qa16-area', name: 'Requirement 16 QA', createdByNormalId: 'n_hossam' }],
    structures: seed.structures.filter(item => item.entityId === organization.id), positions: seed.positions.filter(item => item.entityId === organization.id),
    contactRequests: [{ id: 'qa16-contact', status: 'accepted', from: { kind: 'virtual', virtualId: sender.id }, to: { kind: 'normal', normalId: 'n_sara' }, createdAt: new Date().toISOString() }],
    posts: [], messages: [], notifications: [], idgatePasses: [], groups: [], drafts: [], labels: [], vacancies: [], linkRequests: [], credentials: [], tawkeels: [], delegationShares: [], follows: [],
    normalId: 'n_hossam', active: { kind: 'virtual', virtualId: sender.id }, onboarded: true,
    quickAccessByNormal: {}, presenceByNormal: {}, inboxScopeByNormal: {}, newsFeedByNormal: {},
  }
}

const results = []
const engines = (process.env.TEST_ENGINES || 'chromium,webkit').split(',')
const widths = (process.env.TEST_WIDTHS || '1440,320').split(',').map(Number)
if (engines.some(engine => !['chromium', 'webkit'].includes(engine)) || widths.some(width => !Number.isInteger(width) || width < 1)) throw new Error('Invalid TEST_ENGINES or TEST_WIDTHS')
for (const [engine, launcher] of [['chromium', chromium], ['webkit', webkit]].filter(([name]) => engines.includes(name))) {
  const browser = await launcher.launch()
  try {
    for (const width of widths) {
      const mobile = width === 320, state = fixture(), errors = [], unexpectedAPI = []
      const title = 'Requirement 16 compiled ' + engine + ' ' + width
      const context = await browser.newContext({ viewport: { width, height: mobile ? 740 : 900 }, isMobile: mobile, hasTouch: mobile, timezoneId: 'America/Toronto' })
      let stateRequests = 0, uploads = 0
      await context.route('**/api/**', async route => {
        const path = new URL(route.request().url()).pathname
        if (path === '/api/state') { stateRequests++; return route.fulfill({ status: 404, json: { isolated: true } }) }
        if (path === '/api/presence') return route.fulfill({ json: { now: Date.now(), people: {} } })
        if (path === '/api/egypt-news') return route.fulfill({ json: { items: [] } })
        if (path === '/api/media') {
          if (route.request().method() === 'GET') return route.fulfill({ contentType: 'image/png', body: png })
          uploads++
          return route.fulfill({ status: 201, json: { id: mediaId, url: '/api/media?id=' + mediaId, kind: 'image', type: 'image/png', size: png.length, name: 'qa16.png' } })
        }
        unexpectedAPI.push(route.request().method() + ' ' + path)
        return route.fulfill({ status: 503, json: { isolated: true } })
      })
      await context.addInitScript(snapshot => {
        if (!localStorage.getItem('idgate.app')) localStorage.setItem('idgate.app', JSON.stringify({ state: snapshot, version: 12 }))
      }, state)
      const page = await context.newPage()
      page.setDefaultTimeout(15_000)
      page.on('pageerror', error => errors.push(error.message))
      const activate = locator => mobile ? locator.tap() : locator.click()
      const go = async path => { await page.goto(base + '/#' + path, { waitUntil: 'domcontentloaded' }); await expect(page.locator('main')).toHaveAttribute('data-route', path.split('?')[0]) }
      const snapshot = () => page.evaluate(() => JSON.parse(localStorage.getItem('idgate.app')).state)
      const fits = async () => expect(await page.evaluate(() => [document.documentElement, ...document.querySelectorAll('main, [role="dialog"], .idp-card, .campaign-page')].filter(element => element.getClientRects().length).every(element => element.scrollWidth <= element.clientWidth + 2))).toBe(true)
      const shot = name => page.screenshot({ path: output + '/' + engine + '-' + width + '-' + name + '.png', animations: 'disabled' })
      const loadedImage = async () => {
        const image = page.getByAltText(title, { exact: true })
        await expect(image).toBeVisible()
        await expect.poll(() => image.evaluate(element => element.complete && element.naturalWidth > 0)).toBe(true)
      }
      try {
        await go('/settings')
        await expect(page.getByTestId('settings-idgate-code').locator('svg').first()).toBeVisible()
        expect(await page.locator('.cw-settings-account').evaluate(section => {
          const identity = section.querySelector('.cw-settings-identity'), qr = section.querySelector('[data-testid="settings-idgate-code"]')
          return !!(identity.compareDocumentPosition(qr) & Node.DOCUMENT_POSITION_FOLLOWING)
        })).toBe(true)
        await fits(); await shot('settings-qr')
        await go('/tools')
        await expect(page.locator('.cw-tools-identity')).toHaveCount(0)
        await expect(page.locator('.cw-tool-item').filter({ hasText: 'Publishing Note' })).toHaveCount(0)
        for (const name of ['IDGate Pass', 'IDGate Note', 'Advertising']) await expect(page.locator('.cw-tool-item').filter({ hasText: name })).toContainText('Open tool')

        await go('/settings/entity/e_nestle')
        await expect(page.locator('.classic-entity-tabs button').filter({ hasText: 'Marketing Services' })).toBeVisible()
        await activate(page.getByRole('button', { name: 'Marketing Services', exact: true }))
        await expect(page.getByRole('switch', { name: 'Marketing Services', exact: true })).toHaveAttribute('aria-checked', 'true')
        await fits(); await shot('marketing-services')
        await activate(page.getByRole('button', { name: /^Virtual Entity/ }))
        await page.getByPlaceholder('Search virtual entities…').fill('Communications QA')
        await activate(page.getByRole('button', { name: 'Display', exact: true }))
        await expect(page.getByRole('dialog').getByText('Com. Admin.', { exact: true })).toBeVisible()
        await fits(); await shot('entity-class')
        await activate(page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }))

        await go('/tools/idgate-pass')
        await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeDisabled()
        const today = await page.evaluate(() => {
          const parts = new Intl.DateTimeFormat('en-US', { year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date())
          return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type).value).join('-')
        })
        await page.getByLabel('Pass', { exact: true }).selectOption('one-entry')
        await page.getByLabel('From date', { exact: true }).fill(today)
        await page.getByLabel('To date', { exact: true }).fill(today)
        await page.getByLabel('Recipient account address', { exact: true }).fill(state.normals.find(person => person.id === 'n_sara').internalCode)
        await activate(page.getByRole('button', { name: 'Send', exact: true }))
        await expect(page.getByRole('status')).toContainText('Pass sent as an automatic, no-reply message.')
        await expect(page.locator('.idp-log-row')).toHaveCount(1)
        await page.getByRole('checkbox', { name: 'Active passes only' }).check()
        await activate(page.locator('.idp-log-row'))
        await expect(page.getByRole('dialog').getByRole('img', { name: 'Entry pass QR code' })).toBeVisible()
        await fits(); await shot('issued-pass')
        await page.reload({ waitUntil: 'domcontentloaded' })
        await activate(page.getByRole('tab', { name: /^Log/ }))
        await expect(page.locator('.idp-log-row')).toHaveCount(1)

        await go('/tools/idgate-note')
        await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeDisabled()
        await page.getByLabel('Type', { exact: true }).selectOption('requirements')
        await page.getByLabel('Description', { exact: true }).fill(title + ' note')
        await activate(page.getByRole('button', { name: 'Send', exact: true }))
        await expect(page.getByRole('status')).toContainText('1 Com. Admin. accounts received this note.')
        await activate(page.getByRole('button', { name: 'View sent notes', exact: true }))
        await expect(page.locator('.classic-note-card')).toContainText('Requirements')

        await go('/tools/advertising')
        await expect(page.getByRole('button', { name: 'Send post', exact: true })).toBeDisabled()
        await page.getByRole('combobox', { name: 'Type', exact: true }).selectOption('publishing')
        await page.getByRole('textbox', { name: 'Title · Required', exact: true }).fill(title)
        for (const label of ['Gender', 'Nationality 1', 'Nationality 2', 'Nationality 3', 'Residence country']) {
          await activate(page.getByRole('button', { name: label, exact: true }))
          await page.getByRole('group', { name: label, exact: true }).getByRole('checkbox', { name: 'Any', exact: true }).check()
          await activate(page.getByRole('button', { name: label, exact: true }))
        }
        await page.getByRole('combobox', { name: 'Age · Required', exact: true }).selectOption('any')
        await activate(page.getByRole('button', { name: 'Mother tongue', exact: true }))
        await page.getByRole('checkbox', { name: 'Arabic', exact: true }).check()
        await activate(page.getByRole('button', { name: 'Mother tongue', exact: true }))
        await expect(page.getByText('2 matching accounts', { exact: true })).toBeVisible()
        await page.getByLabel('Upload file', { exact: true }).setInputFiles({ name: 'qa16.png', mimeType: 'image/png', buffer: png })
        await expect(page.getByAltText('Attachment preview')).toBeVisible()
        await fits(); await shot('advertising-composer')
        await activate(page.getByRole('button', { name: 'Send post', exact: true }))
        await expect(page.getByText('Post sent and saved', { exact: true })).toBeVisible()
        await activate(page.getByRole('button', { name: 'Open Post Store', exact: true }))
        await loadedImage()
        await page.reload({ waitUntil: 'domcontentloaded' })
        await loadedImage()
        await fits(); await shot('post-store')
        const sent = await snapshot()
        expect(sent.idgatePasses).toHaveLength(1); expect(sent.messages).toHaveLength(1)
        expect(sent.messages[0].system).toBe(true); expect(sent.messages[0].idgatePassId).toBe(sent.idgatePasses[0].id)
        expect(sent.notifications).toHaveLength(1); expect(sent.notifications[0].to).toEqual([{ kind: 'virtual', virtualId: 'qa16-recipient' }])
        expect(sent.posts).toHaveLength(1); expect(sent.posts[0].savedBy).toEqual(['v:qa16-issuer'])
        expect(sent.posts[0].audience.sort()).toEqual(['n:n_sara', 'v:qa16-recipient'])
        expect(sent.posts[0].advertising.type).toBe('publishing')

        await go('/settings')
        await activate(page.getByRole('button', { name: 'Sign out', exact: true }))
        await activate(page.getByRole('button', { name: 'Sign in', exact: true }))
        await activate(page.getByRole('button').filter({ hasText: 'Sara Nabil Adel' }).first())
        await activate(page.getByRole('button', { name: 'Authenticate', exact: true }))
        await expect(page.locator('main')).toBeVisible()
        await go('/messages')
        await activate(page.locator('.classic-mail-open').filter({ hasText: 'IDGate Pass — One Entry' }))
        const message = page.getByRole('dialog').last()
        await expect(message.getByRole('img', { name: 'Entry pass QR code' })).toBeVisible()
        await expect(message.getByRole('button', { name: 'Reply', exact: true })).toBeDisabled()
        await expect(message.getByRole('button', { name: 'Reply all', exact: true })).toBeDisabled()
        await fits(); await shot('received-pass')
        await activate(message.getByRole('button', { name: 'Close', exact: true }))

        await go('/settings')
        await activate(page.locator('.cw-settings-identity button'))
        await activate(page.getByRole('dialog', { name: 'Switch Account', exact: true }).getByRole('button').filter({ hasText: 'Communications QA' }))
        await go('/notifications')
        await activate(page.locator('.classic-note-card'))
        const note = page.getByRole('dialog').last()
        await expect(note).toContainText(title + ' note')
        await activate(note.getByRole('button', { name: 'Accept', exact: true }))
        // The first Close is the sheet dismiss button; the task action follows it.
        await activate(note.getByRole('button', { name: 'Close', exact: true }).last())
        expect((await snapshot()).notifications[0].recipients[0].status).toBe('closed')
        await fits(); await shot('received-note-closed')
        await go('/home')
        await loadedImage()
        await fits(); await shot('recipient-advertising')
        await page.reload({ waitUntil: 'domcontentloaded' })
        await loadedImage()
        expect(uploads).toBe(1); expect(stateRequests).toBeGreaterThan(0)
        expect(unexpectedAPI).toEqual([]); expect(errors).toEqual([])
        expect(await page.evaluate(() => performance.getEntriesByType('resource').some(item => item.name.includes('/src/')))).toBe(false)
        results.push({ engine, width, passed: true, stateRequests, uploads, coverage: 'compiled UI; QR relocation; organization Marketing and Entity Class; pass send/persistence/recipient no-reply QR; Com. Admin. note send/accept/close; required advertising filters/media/post-store/recipient/persistence; no overflow' })
        console.log('PASS compiled requirement 16', engine, width)
      } catch (error) {
        await shot('failure').catch(() => {})
        results.push({ engine, width, passed: false, stateRequests, uploads, error: String(error), pageErrors: errors, unexpectedAPI })
        await writeFile(output + '/failure-dom.txt', await page.locator('body').innerText().catch(() => 'unavailable'))
        await writeFile(output + '/results.json', JSON.stringify(results, null, 2))
        throw error
      } finally { await context.close() }
    }
  } finally { await browser.close() }
}
await writeFile(output + '/results.json', JSON.stringify(results, null, 2))
