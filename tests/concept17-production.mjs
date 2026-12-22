// Compiled desktop/mobile release and feature-off checks; ALL APIs use local fixtures.
import { chromium, webkit, expect } from '@playwright/test'
import { build } from 'esbuild'
import { mkdir, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:5188'
const rollback = process.env.TEST_ROLLBACK === 'true'
const out = process.env.TEST_OUTPUT_DIR || '/tmp/idgate-concept17-compiled' + (rollback ? '-rollback' : '')
await mkdir(out, { recursive: true })
const bundled = await build({ entryPoints: ['src/data/seed.ts'], bundle: true, platform: 'node', format: 'esm', write: false, tsconfig: 'tsconfig.json', define: { 'import.meta.env': '{}' } })
await writeFile(out + '/seed.mjs', bundled.outputFiles[0].text)
const { buildSeed } = await import(pathToFileURL(out + '/seed.mjs').href)
function fixture() {
  const s = buildSeed(), full = { create: true, change: true, display: true, delete: true }
  const org = { ...s.entities.find(e => e.id === 'e_nestle'), status: 'active', communicationAreaId: 'release-area', marketingServices: true }
  const role = { ...s.virtuals.find(v => v.entityId === org.id && v.positionName === 'CEO'), id: 'release-sender', positionName: 'Communications Lead', entityClass: 'com-admin', status: 'active', profileIds: ['release-profile'], linkedNormalId: 'n_hossam', links: [{ normalId: 'n_hossam', status: 'active' }], duration: { open: true } }
  return { ...s, normalId: 'n_hossam', active: { kind: 'virtual', virtualId: role.id }, onboarded: true, entities: [org], virtuals: [role],
    profiles: [{ id: 'release-profile', entityId: org.id, name: 'Release fixture', permissions: Object.fromEntries(['tool.announcement', 'admin.organization.display', 'admin.profile.display', 'msg.send', 'msg.reply', 'tool.wallet', 'tool.verifyCredential'].map(key => [key, full])) }],
    communicationAreas: [{ id: 'release-area', name: 'Release communication area', internalCode: 'AB12CD34EF56', createdByNormalId: 'n_hossam' }],
    contactRequests: [{ id: 'release-contact', from: { kind: 'virtual', virtualId: role.id }, to: { kind: 'normal', normalId: 'n_sara' }, status: 'accepted', createdAt: new Date().toISOString() }],
    messages: [{ id: 'retained-announcement', threadId: 'retained-thread', from: { kind: 'normal', normalId: 'n_sara' }, to: [{ kind: 'virtual', virtualId: role.id }], subject: 'Existing announcement', body: 'Retained through rollback', announcementType: 'statement', system: true, createdAt: new Date().toISOString(), readBy: [], savedBy: [] }],
    groups: [], notifications: [], linkRequests: [], posts: [], credentials: [], tawkeels: [], delegationShares: [], idgatePasses: [], vacancies: [],
    quickAccessByNormal: { n_hossam: ['wallet', 'verify-credential', 'tawkeel'] }, presenceByNormal: { n_hossam: 'busy' }, inboxScopeByNormal: {}, newsFeedByNormal: {},
  }
}
const results = []
for (const [engine, launcher] of [['chromium', chromium], ['webkit', webkit]]) {
  const browser = await launcher.launch()
  try {
    for (const width of [1440, 320]) {
      const initial = fixture(), errors = [], api = [], mobile = width === 320
      const context = await browser.newContext({ viewport: { width, height: mobile ? 780 : 1000 }, isMobile: mobile, hasTouch: mobile })
      await context.route('**/api/**', route => {
        const path = new URL(route.request().url()).pathname; api.push(path)
        return route.fulfill({ status: path === '/api/state' ? 404 : 200, json: path === '/api/presence' ? { now: Date.now(), people: {} } : path === '/api/egypt-news' ? { items: [] } : {} })
      })
      await context.addInitScript(snapshot => { if (!localStorage.getItem('idgate.app')) localStorage.setItem('idgate.app', JSON.stringify({ state: snapshot, version: 12 })) }, initial)
      const page = await context.newPage(); page.setDefaultTimeout(12_000)
      page.on('pageerror', error => errors.push(error.message))
      const go = async path => { await page.goto(base + '/#' + path, { waitUntil: 'domcontentloaded' }); await expect(page.locator('main')).toHaveAttribute('data-route', path.split('?')[0]) }
      const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('idgate.app')).state)
      const fits = async () => expect(await page.evaluate(() => [document.documentElement, ...document.querySelectorAll('main, [role="dialog"]')].filter(e => e.getClientRects().length).every(e => e.scrollWidth <= e.clientWidth + 2))).toBe(true)
      const shot = name => page.screenshot({ path: out + '/' + engine + '-' + width + '-' + name + '.png', animations: 'disabled' })
      try {
        await go('/tools')
        if (rollback) {
          await expect(page.getByRole('button', { name: /^Announcement/ })).toHaveCount(0)
          await expect(page.getByRole('heading', { name: 'Credentials & Trust' })).toBeVisible()
          await expect(page.getByRole('button', { name: /^WhatsApp test/ })).toBeVisible()
          await go('/settings')
          await expect(page.getByRole('button', { name: 'Digital Tawkeel', exact: true })).toBeVisible()
          await expect(page.getByRole('button', { name: 'Identity Wallet', exact: true })).toBeVisible()
          await go('/settings/entity/e_nestle')
          await expect(page.getByRole('button', { name: 'Organization identity', exact: true })).toHaveCount(0)
          await go('/tools/wallet')
          await fits(); await shot('legacy-wallet')
          await page.reload({ waitUntil: 'domcontentloaded' })
          const saved = await read()
          expect(saved.messages).toEqual(initial.messages)
          expect(saved.communicationAreas).toEqual(initial.communicationAreas)
          expect(saved.virtuals).toEqual(initial.virtuals)
          expect(saved.quickAccessByNormal).toEqual(initial.quickAccessByNormal)
          expect(saved.presenceByNormal).toEqual(initial.presenceByNormal)
          expect(api).not.toContain('/api/presence')
        } else {
          const labels = await page.locator('.cw-tool-catalog button strong').allTextContents()
          expect(labels.indexOf('Announcement')).toBe(labels.indexOf('Election') + 1)
          await expect(page.getByRole('heading', { name: 'Credentials & Trust' })).toHaveCount(0)
          await go('/tools/announcement')
          await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeDisabled()
          await page.getByRole('combobox', { name: 'Type', exact: true }).selectOption('declaration')
          await page.getByRole('combobox', { name: /^To/ }).fill('Sara')
          await page.getByRole('option', { name: /Sara/ }).click()
          await page.getByRole('textbox', { name: 'Description', exact: true }).fill('Release verification: a private official declaration.')
          await fits(); await shot('announcement-ready')
          await page.getByRole('button', { name: 'Send', exact: true }).click()
          await expect(page.getByRole('status')).toContainText('1 accounts received')
          const sent = (await read()).messages.find(m => m.announcementType === 'declaration')
          expect(sent).toMatchObject({ system: true, to: [{ kind: 'normal', normalId: 'n_sara' }], body: 'Release verification: a private official declaration.' })
          await page.reload({ waitUntil: 'domcontentloaded' })
          expect((await read()).messages.filter(m => m.announcementType === 'declaration')).toHaveLength(1)
          await go('/settings')
          await expect(page.getByRole('button', { name: 'Mandate', exact: true })).toBeVisible()
          await expect(page.getByRole('button', { name: 'Verify with IDGate', exact: true })).toBeVisible()
          await expect(page.getByRole('region', { name: 'Connected services' })).toContainText('WhatsApp test')
          await fits(); await shot('settings')
          await go('/settings/entity/e_nestle')
          await page.getByRole('button', { name: 'Organization identity', exact: true }).click()
          await expect(page.getByTestId('organization-internal-code')).toHaveText(initial.entities[0].entityCode)
          await expect(page.getByRole('region', { name: 'Organization identity' })).toContainText('AB12CD34EF56')
          await fits(); await shot('identity')
          await go('/settings/personal')
          await expect(page.getByTestId('personal-virtual-address')).toContainText('Hossam.Fouad,Communications Lead@')
          await fits(); await shot('personal-address')
          await go('/home')
          await page.locator('.classic-activity').getByRole('button', { name: /Status/ }).click()
          await expect(page.getByRole('dialog')).toContainText('5 minutes')
          await fits(); await shot('presence')
          await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).first().click()
          await go('/settings')
          await page.locator('#pref-theme').selectOption('dark')
          await page.locator('#pref-lang').selectOption('ar')
          await go('/tools/announcement')
          await expect(page.getByRole('heading', { name: 'إعلان رسمي', exact: true })).toBeVisible()
          await fits(); await shot('arabic-dark')
          expect(api).toContain('/api/presence')
        }
        expect(errors).toEqual([])
        results.push({ engine, width, rollback, passed: true, interceptedRequests: api.length })
        console.log('PASS compiled requirement17', rollback ? 'rollback' : 'release', engine, width)
      } catch (error) { await shot('failure').catch(() => {}); results.push({ engine, width, rollback, passed: false, error: String(error), errors }); throw error }
      finally { await context.close(); await writeFile(out + '/results.json', JSON.stringify(results, null, 2)) }
    }
  } finally { await browser.close() }
}
