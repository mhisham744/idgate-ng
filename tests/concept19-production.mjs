// Compiled and hosted journeys; ALL API calls use disposable local fixtures.
import { chromium, webkit, expect } from '@playwright/test'
import { build } from 'esbuild'
import { mkdir, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:5188'
const rollback = process.env.TEST_ROLLBACK === 'true'
const out = process.env.TEST_OUTPUT_DIR || '/tmp/idgate-concept19-compiled' + (rollback ? '-rollback' : '')
await mkdir(out, { recursive: true })
const bundle = await build({ entryPoints: ['src/data/seed.ts'], bundle: true, platform: 'node', format: 'esm', write: false, tsconfig: 'tsconfig.json', define: { 'import.meta.env': '{}' } })
await writeFile(out + '/seed.mjs', bundle.outputFiles[0].text)
const { buildSeed } = await import(pathToFileURL(out + '/seed.mjs').href)
function fixture() {
  const s = buildSeed(), owner = s.normals.find(n => n.id === 'n_hossam'), sara = s.normals.find(n => n.id === 'n_sara')
  const org = { ...s.entities.find(e => e.id === 'e_nestle'), status: 'active', adminNormalId: owner.id, managingDirectorNormalId: owner.id }
  const base = s.virtuals.find(v => v.entityId === org.id)
  const role = { ...base, id: 'release-role', positionName: 'Release Vendor', entityClass: 'vendor', status: 'active', duration: { open: true }, linkedNormalId: owner.id, positionCode: 'LEGACY_POSITION_CODE', additionalCodes: ['LEGACY_ADDITIONAL_CODE'], profileIds: ['release-profile'], structure: { corporate: 'legacy-node' }, links: [{ normalId: owner.id, status: 'active', structure: { corporate: 'link-node' }, vCodes: [{ slot: 1, title: 'Supplier number', value: '00123-A' }, { slot: 10, title: 'V.Code 10', value: '010' }] }] }
  const admin = { ...role, id: 'release-admin', positionName: 'Release Vendor Administrator', entityClass: 'admin-vendor', linkedNormalId: sara.id, links: [{ normalId: sara.id, status: 'active' }] }
  const unrelated = { ...admin, id: 'release-unrelated', positionName: 'Unrelated Administrator', entityClass: 'admin-customer' }
  const personal = { kind: 'normal', normalId: owner.id }
  const note = { id: 'preserved-note', ownerNormalId: owner.id, owner: personal, account: { kind: 'normal', normalId: sara.id }, accountName: sara.fullName, accountAddress: sara.internalCode, subject: 'Preserved Note Store record', note: 'Invoice 00123, pending follow-up.', attachments: [], createdAt: '2026-01-01', updatedAt: '2026-01-01' }
  const full = { create: true, display: true, change: true, delete: true }
  return { ...s, entities: [org, { ...org, id: 'release-draft', status: 'draft' }], normals: [owner, sara], virtuals: [role, admin, unrelated],
    active: personal, normalId: owner.id, onboarded: true, storedNotes: [note], contactRequests: [{ id: 'contact', from: personal, to: note.account, status: 'accepted', createdAt: '2026-01-01' }],
    structures: ['legacy-node', 'link-node'].map(id => ({ id, name: id, code: id, kind: 'corporate', entityId: org.id, level: 1 })),
    profiles: [{ id: 'release-profile', entityId: org.id, name: 'Release admin', permissions: Object.fromEntries(['admin.createLinkRequest', 'admin.entity.display', 'admin.virtual.display'].map(key => [key, full])) }],
    delegations: [{ id: 'draft-delegation', entityId: 'release-draft', subject: 'Existing draft delegation', limit: '1000', limitAmount: 1000, authorizationsRequired: 2, delegateOthers: true }],
    groups: [], messages: [], notifications: [], linkRequests: [], delegationShares: [], credentials: [], tawkeels: [], quickAccessByNormal: { [owner.id]: [] },
  }
}
const results = []
for (const [engine, launcher] of [['chromium', chromium], ['webkit', webkit]]) {
  if (process.env.TEST_ENGINE && process.env.TEST_ENGINE !== engine) continue
  const browser = await launcher.launch()
  try {
    for (const width of [1440, 320]) {
      const state = fixture(), errors = [], context = await browser.newContext({ viewport: { width, height: 850 }, isMobile: width === 320, hasTouch: width === 320 })
      const files = new Map()
      await context.route('**/api/**', async route => {
        const req = route.request(), url = new URL(req.url())
        if (url.pathname === '/api/note-files') {
          if (req.method() === 'POST') {
            const data = req.postDataJSON(), id = '1'.repeat(48)
            files.set(id, Buffer.from(data.content, 'base64'))
            return route.fulfill({ status: 201, json: { id, url: '/api/note-files?id=' + id, name: data.name, type: data.type, size: files.get(id).length, kind: 'file' } })
          }
          return route.fulfill({ status: 200, contentType: 'text/plain', body: files.get(url.searchParams.get('id')) || Buffer.from('test file') })
        }
        return route.fulfill({ status: url.pathname === '/api/state' ? 404 : 200, json: { people: {}, items: [] } })
      })
      await context.addInitScript(state => { if (!localStorage.getItem('idgate.app')) localStorage.setItem('idgate.app', JSON.stringify({ state, version: 12 })) }, state)
      const page = await context.newPage(); page.setDefaultTimeout(12000)
      page.on('pageerror', e => errors.push(e.message))
      const go = async route => {
        await page.goto(base + '/#' + route, { waitUntil: 'domcontentloaded' })
        await expect(page.locator('main')).toHaveAttribute('data-route', route.split('?')[0]); await page.waitForLoadState('networkidle')
      }
      const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('idgate.app')).state)
      const patch = async patch => { await page.evaluate(patch => { const data = JSON.parse(localStorage.getItem('idgate.app')); localStorage.setItem('idgate.app', JSON.stringify({ ...data, state: { ...data.state, ...patch } })) }, patch); await page.reload({ waitUntil: 'domcontentloaded' }) }
      const fits = async () => expect(await page.evaluate(() => [document.documentElement, ...document.querySelectorAll('main, [role="dialog"]')].filter(e => e.getClientRects().length).every(e => e.scrollWidth <= e.clientWidth + 2))).toBe(true)
      let stage = 'settings'
      try {
        await go('/settings')
        await expect(page.getByRole('button', { name: 'Note Store', exact: true })).toHaveCount(rollback ? 0 : 1)
        await fits()
        if (!rollback) {
          stage = 'note store CRUD and durable download'
          await page.getByRole('button', { name: 'Note Store', exact: true }).click()
          await page.getByRole('tab', { name: /Log/ }).click()
          await expect(page.getByTestId('stored-note')).toContainText('Preserved Note Store record')
          await page.getByTestId('stored-note').getByRole('button', { name: 'Edit', exact: true }).click()
          await page.getByLabel('Subject', { exact: false }).fill('Compiled edited note')
          await page.getByLabel('Upload note files', { exact: true }).setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('Invoice 00123') })
          await page.getByRole('button', { name: 'Save', exact: true }).click()
          await expect(page.getByTestId('stored-note')).toContainText('Compiled edited note')
          await page.getByTestId('stored-note').getByRole('button', { name: 'Display', exact: true }).click()
          const download = page.waitForEvent('download')
          await page.getByRole('button', { name: 'Download notes.txt', exact: true }).click()
          expect((await download).suggestedFilename()).toBe('notes.txt')
          await fits(); await page.screenshot({ path: out + '/' + engine + '-' + width + '-note.png' })
          await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
          await page.reload({ waitUntil: 'domcontentloaded' })
          await page.getByRole('tab', { name: /Log/ }).click()
          await expect(page.getByTestId('stored-note')).toContainText('Compiled edited note')
          await page.getByTestId('stored-note').getByRole('button', { name: 'Delete', exact: true }).click()
          await page.getByRole('dialog').getByRole('button', { name: 'Delete note', exact: true }).click()
          await expect(page.getByTestId('stored-note')).toHaveCount(0)
        }
        stage = 'master data'
        await go('/settings/personal')
        if (rollback) await expect(page.locator('main')).not.toContainText('Supplier number')
        else { await expect(page.locator('main')).toContainText('Supplier number'); await expect(page.locator('main')).toContainText('00123-A') }
        await fits()
        stage = 'directory'
        await patch({ active: { kind: 'virtual', virtualId: 'release-role' } })
        await go('/directory')
        await expect(page.locator('.resource-tabs button')).toHaveCount(rollback ? 7 : 1)
        await expect(page.locator('.resource-person')).toHaveCount(rollback ? 0 : 1)
        if (!rollback) await expect(page.locator('.resource-person')).toContainText('Release Vendor Administrator')
        await fits(); await page.screenshot({ path: out + '/' + engine + '-' + width + '-directory.png' })
        stage = 'link controls'
        await go('/settings/link-position')
        await expect(page.getByLabel('V.Code 1 title', { exact: true })).toHaveCount(rollback ? 0 : 1)
        await fits()
        stage = 'wizard profile controls'
        await patch({ active: { kind: 'normal', normalId: 'n_hossam' } })
        await go('/settings/entities/new?draft=release-draft&step=4')
        await expect(page.getByRole('button', { name: 'Display', exact: true })).toHaveCount(rollback ? 0 : 1)
        await fits()
        const saved = await read()
        expect(saved.virtuals[0].links[0].vCodes).toEqual(state.virtuals[0].links[0].vCodes)
        expect(saved.virtuals[0].links[0].structure).toEqual({ corporate: 'link-node' })
        expect(saved.virtuals[0].structure).toEqual({ corporate: 'legacy-node' })
        expect(saved.virtuals[0].entityClass).toBe('vendor')
        if (rollback) expect(saved.storedNotes).toEqual(state.storedNotes)
        expect(errors).toEqual([])
        results.push({ engine, width, rollback, passed: true })
      } catch (error) {
        await page.screenshot({ path: out + '/' + engine + '-' + width + '-failure.png', fullPage: true })
        results.push({ engine, width, rollback, passed: false, stage, error: String(error), pageErrors: errors })
      } finally { await context.close() }
    }
  } finally { await browser.close() }
}
await writeFile(out + '/results.json', JSON.stringify(results, null, 2))
console.log(JSON.stringify(results, null, 2))
if (results.some(r => !r.passed)) process.exitCode = 1
