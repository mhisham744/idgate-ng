// Compiled feature-off verification. Fixtures and every API request stay local.
// Build first with VITE_CONCEPT_16_ENABLED=false and --outDir /tmp/idgate-concept16-off-build.
import { chromium, webkit, expect } from '@playwright/test'
import { build } from 'esbuild'
import { createServer } from 'node:http'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve, extname, sep } from 'node:path'

const output = process.env.TEST_OUTPUT_DIR || '/tmp/idgate-concept16-rollback-results'
const buildDirectory = resolve(process.env.ROLLBACK_BUILD_DIR || '/tmp/idgate-concept16-off-build')
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:5189'
await mkdir(output, { recursive: true })
const seedModule = await build({ entryPoints: ['src/data/seed.ts'], bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent', define: { 'import.meta.env.VITE_CONCEPT_16_ENABLED': '"false"' } })
const { buildSeed } = await import('data:text/javascript;base64,' + Buffer.from(seedModule.outputFiles[0].text).toString('base64'))

function fixture() {
  const state = buildSeed()
  const organization = state.entities.find(item => item.id === 'e_nestle')
  const role = state.virtuals.find(item => item.entityId === organization.id && item.positionName === 'CEO')
  organization.marketingServices = true
  role.entityClass = 'org-admin'
  const full = { create: true, change: true, display: true, delete: true }
  for (const profile of state.profiles.filter(item => role.profileIds.includes(item.id))) {
    profile.permissions = { ...profile.permissions, 'tool.idgateCode': full, 'admin.changeVirtualAccount': full }
  }
  state.entities.push({ ...organization, id: 'rollback-draft', status: 'draft', adminNormalId: 'n_hossam', commercialName: 'Rollback draft', domain: 'rollbackdraft', marketingServices: true })
  state.positions.push({ id: 'rollback-position', entityId: 'rollback-draft', name: 'Rollback original position' }, { id: 'rollback-position-edited', entityId: 'rollback-draft', name: 'Rollback edited position' })
  state.profiles.push({ id: 'rollback-profile', entityId: 'rollback-draft', name: 'Rollback profile', permissions: { 'msg.send': full } })
  state.virtuals.push({ ...role, id: 'rollback-role', entityId: 'rollback-draft', positionId: 'rollback-position', positionName: 'Rollback original position', profileIds: ['rollback-profile'], linkedNormalId: null, links: [], status: 'unlinked', entityClass: 'com-admin' })
  const from = { kind: 'virtual', virtualId: role.id, hostNormalId: 'n_hossam' }
  const to = { kind: 'normal', normalId: 'n_mohamed' }
  const pass = { id: 'rollback-pass', entryType: 'multiple-entry', dateFrom: '2027-01-01', dateTo: '2027-01-03', timeZone: 'Africa/Cairo', from, to, issuedByNormalId: 'n_hossam', createdAt: new Date().toISOString(), messageId: 'rollback-pass-message', qrPayload: '{"format":"idgate-pass","id":"rollback-pass"}', issuerName: 'Rollback issuer', issuerAddress: 'rollback.issuer', organizationName: organization.commercialName, recipientName: 'Rollback recipient', recipientAddress: 'rollback.recipient' }
  state.idgatePasses = [pass]
  state.messages = [{ ...state.messages[0], id: pass.messageId, from, to: [to], subject: 'Rollback preserved pass', system: true, idgatePassId: pass.id, readBy: [], savedBy: [] }]
  const mediaId = 'a'.repeat(48)
  state.posts = [{ id: 'rollback-advertising', author: from, body: 'Preserved campaign', category: 'advertising', createdAt: new Date().toISOString(), audience: ['n:n_mohamed'], reactionsBy: {}, comments: [], savedBy: ['v:' + role.id], advertising: { type: 'advertising', title: 'Preserved campaign', media: { id: mediaId, url: '/api/media?id=' + mediaId, kind: 'image', type: 'image/png', name: 'rollback.png', size: 68 } } }]
  state.notifications = [{ id: 'rollback-note', kind: 'idgate', idgateType: 'requirements', from, to: [to], subject: 'Preserved IDGate Note', body: 'Keep this note through rollback.', createdAt: new Date().toISOString(), needsResponse: true, status: 'pending', frozen: false, recipients: [{ ref: to, status: 'pending', thread: [] }], readBy: [], history: [] }]
  const { idgateType: _typedNote, ...legacyNote } = state.notifications[0]
  state.notifications.push({ ...legacyNote, id: 'rollback-legacy-note', subject: 'Legacy informational IDGate Note', body: 'This older welcome note does not request a response.', needsResponse: false })
  state.quickAccessByNormal = { n_hossam: ['idgate-code', 'directory', 'saved-posts'], n_mohamed: [] }
  return { state: { ...state, normalId: 'n_hossam', active: { kind: 'normal', normalId: 'n_hossam' }, onboarded: true }, roleId: role.id }
}

let server
if (!process.env.TEST_BASE_URL) {
  await readFile(resolve(buildDirectory, 'index.html'))
  const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon' }
  server = createServer(async (request, response) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url, base).pathname)
      const path = resolve(buildDirectory, '.' + (pathname === '/' ? '/index.html' : pathname))
      if (!path.startsWith(buildDirectory + sep)) { response.writeHead(404); response.end(); return }
      const content = await readFile(path)
      response.writeHead(200, { 'Content-Type': mime[extname(path)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); response.end(content)
    } catch { response.writeHead(404); response.end() }
  })
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(5189, '127.0.0.1', resolve) })
}

const results = []
try {
  for (const [engine, launcher] of [['chromium', chromium], ['webkit', webkit]]) {
    const browser = await launcher.launch()
    try {
      for (const width of [1440, 320]) {
        const initial = fixture(), mobile = width === 320
        const context = await browser.newContext({ viewport: { width, height: mobile ? 780 : 1000 }, isMobile: mobile, hasTouch: mobile })
        let requests = 0
        await context.route('**/api/state**', route => { requests++; return route.fulfill({ status: 404, json: {} }) })
        await context.route('**/api/egypt-news**', route => route.fulfill({ json: { items: [] } }))
        await context.route('**/api/media**', route => route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jTXkAAAAASUVORK5CYII=', 'base64') }))
        // Version 11 deliberately exercises normalizeData during the existing v12 migration.
        await context.addInitScript(state => { if (!localStorage.getItem('idgate.app')) localStorage.setItem('idgate.app', JSON.stringify({ state, version: 11 })) }, initial.state)
        const page = await context.newPage(), errors = []
        page.setDefaultTimeout(15_000)
        page.on('pageerror', error => errors.push(error.message))
        const route = async path => { await page.evaluate(path => { location.hash = '#' + path }, path); await expect(page.locator('main')).toHaveAttribute('data-route', path) }
        const readState = () => page.evaluate(() => JSON.parse(localStorage.getItem('idgate.app')).state)
        const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
        const shot = name => page.screenshot({ path: output + '/' + engine + '-' + width + '-' + name + '.png', animations: 'disabled' })
        try {
          await page.goto(base + '/#/settings/entities/new?draft=rollback-draft&step=1', { waitUntil: 'domcontentloaded' })
          await expect(page.getByLabel('Commercial name')).toHaveValue('Rollback draft')
          await expect(page.getByRole('switch', { name: 'Marketing Services', exact: true })).toHaveCount(0)
          await page.getByLabel('Commercial name').fill('Rollback draft edited')
          await page.getByRole('button', { name: 'Next', exact: true }).click()
          expect((await readState()).entities.find(item => item.id === 'rollback-draft').marketingServices).toBe(true)
          await route('/settings')
          await page.goto(base + '/#/settings/entities/new?draft=rollback-draft&step=6')
          await expect(page.getByLabel('Entity Class')).toHaveCount(0)
          await page.getByRole('button', { name: 'Edit', exact: true }).last().click()
          const edit = page.getByRole('dialog')
          await expect(edit.getByLabel('Entity Class')).toHaveCount(0)
          await edit.getByLabel('Positions').selectOption('rollback-position-edited')
          await edit.getByRole('button', { name: 'Save', exact: true }).click()
          expect((await readState()).virtuals.find(item => item.id === 'rollback-role')).toMatchObject({ entityClass: 'com-admin', positionName: 'Rollback edited position' })
          await fits(); await shot('legacy-virtual-edit')
          await route('/settings')
          if (mobile) await page.getByRole('button', { name: /^Open navigation/ }).click()
          await page.locator('.classic-account:visible').click()
          await page.getByRole('dialog', { name: 'Switch Account', exact: true }).getByRole('button').filter({ hasText: 'CEO' }).first().click()
          expect((await readState()).active).toMatchObject({ kind: 'virtual', virtualId: initial.roleId })
          await route('/settings/entity/e_nestle')
          await expect(page.getByRole('button', { name: 'Marketing Services', exact: true })).toHaveCount(0)
          await expect(page.locator('.classic-entity-tabs button')).toHaveCount(5)
          await fits(); await shot('legacy-organization-tabs')
          await route('/settings')
          await expect(page.getByTestId('settings-idgate-code')).toHaveCount(0)
          await route('/tools')
          await expect(page.locator('.cw-tools-identity')).toBeVisible()
          await expect(page.locator('.cw-tools-identity svg').first()).toBeVisible()
          await expect(page.getByRole('button', { name: 'Publishing Note Preview', exact: true })).toBeVisible()
          for (const name of ['IDGate Pass', 'IDGate Note', 'Advertising']) {
            await page.getByRole('button', { name: name + ' Preview', exact: true }).click()
            await expect(page.getByRole('dialog')).toBeVisible()
            await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).last().click()
          }
          await fits(); await shot('legacy-tools-restored')
          for (const path of ['/tools/idgate-pass', '/tools/idgate-note', '/tools/advertising']) {
            await page.evaluate(path => { location.hash = '#' + path }, path)
            await expect(page.locator('main')).toHaveAttribute('data-route', '/home')
          }
          // Existing notes remain readable/editable through the ordinary Statements workflow.
          await page.goto(base + '/#/notifications?folder=sent', { waitUntil: 'domcontentloaded' })
          await expect(page.locator('main')).toHaveAttribute('data-route', '/notifications')
          await page.getByText('Preserved IDGate Note', { exact: true }).click()
          const note = page.getByRole('dialog')
          await note.getByRole('button', { name: 'Edit', exact: true }).click()
          await note.getByLabel('Subject').fill('Preserved IDGate Note edited')
          await note.getByRole('button', { name: 'Save', exact: true }).click()
          await note.getByRole('button', { name: 'Close', exact: true }).first().click()
          await page.reload({ waitUntil: 'domcontentloaded' })
          await expect(page.getByText('Preserved IDGate Note edited', { exact: true })).toBeVisible()
          const saved = await readState()
          expect(saved.entities.find(item => item.id === 'e_nestle').marketingServices).toBe(true)
          expect(saved.entities.find(item => item.id === 'rollback-draft')).toMatchObject({ marketingServices: true, commercialName: 'Rollback draft edited' })
          expect(saved.virtuals.find(item => item.id === initial.roleId).entityClass).toBe('org-admin')
          expect(saved.virtuals.find(item => item.id === 'rollback-role')).toMatchObject({ entityClass: 'com-admin', positionName: 'Rollback edited position' })
          expect(saved.idgatePasses).toEqual(initial.state.idgatePasses)
          expect(saved.messages[0]).toMatchObject({ idgatePassId: 'rollback-pass', system: true })
          expect(saved.posts[0].advertising).toEqual(initial.state.posts[0].advertising)
          expect(saved.notifications.find(item => item.id === 'rollback-note')).toMatchObject({ kind: 'idgate', idgateType: 'requirements', subject: 'Preserved IDGate Note edited', needsResponse: true })
          const savedLegacyNote = saved.notifications.find(item => item.id === 'rollback-legacy-note')
          expect(savedLegacyNote).toMatchObject({ kind: 'idgate', subject: 'Legacy informational IDGate Note', needsResponse: false })
          expect(Object.hasOwn(savedLegacyNote, 'idgateType')).toBe(false)
          expect(saved.quickAccessByNormal).toEqual(initial.state.quickAccessByNormal)
          expect(errors).toEqual([])
          expect(requests).toBeGreaterThan(0)
          await fits(); await shot('preserved-note-after-reload')
          results.push({ engine, width, passed: true, interceptedStateRequests: requests, retained: ['marketingServices', 'entityClass', 'idgatePasses', 'pass message references', 'advertising media metadata', 'IDGate Note type', 'legacy untyped informational note', 'quick-access preferences'], disabled: ['new pass/note/advertising routes', 'marketing fields/tab', 'entity-class fields', 'settings QR placement'], restored: ['Tools QR code', 'Publishing Note', 'legacy previews'] })
          console.log('PASS compiled requirement16 rollback', engine, width)
        } catch (error) {
          await shot('failure').catch(() => {})
          results.push({ engine, width, passed: false, error: String(error), pageErrors: errors })
          throw error
        } finally { await context.close(); await writeFile(output + '/results.json', JSON.stringify(results, null, 2)) }
      }
    } finally { await browser.close() }
  }
} finally {
  if (server) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)) }
}
