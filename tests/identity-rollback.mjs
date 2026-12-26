// Existing compiled feature-off build + isolated PGlite. No app rebuild or live data.
import assert from 'node:assert/strict'
import { chromium, webkit, expect } from '@playwright/test'
import { PGlite } from '@electric-sql/pglite'
import { build } from 'esbuild'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:5270'
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(base).hostname), 'Use an isolated local compiled build')
const output = process.env.TEST_OUTPUT_DIR || '/tmp/idgate-identity-rollback'
await mkdir(output, { recursive: true })
const cache = resolve('node_modules/.cache'); await mkdir(cache, { recursive: true })
const bundled = await mkdtemp(cache + '/identity-rollback-')
await build({ entryPoints: { seed: 'src/data/seed.ts', store: 'server/identity-store.ts', api: 'api/identity.ts', providers: 'server/identity-providers.ts' }, outdir: bundled, outExtension: { '.js': '.mjs' }, platform: 'node', format: 'esm', bundle: true, packages: 'external', define: { 'import.meta.env': '{}' }, logLevel: 'silent' })
const { buildSeed } = await import(pathToFileURL(bundled + '/seed.mjs').href)
const { createIdentityStore, digest } = await import(pathToFileURL(bundled + '/store.mjs').href)
const { createIdentityHandler } = await import(pathToFileURL(bundled + '/api.mjs').href)
const { createIdentityProviders } = await import(pathToFileURL(bundled + '/providers.mjs').href)
const db = new PGlite(), query = async (sql, values = []) => (await db.query(sql, values)).rows
const store = createIdentityStore(query), now = Date.now()
await store.ready()
const subjectId = 'rollback-test-subject', credentialId = 'rollback-test-credential'
await store.newIdentity(subjectId, 'Rollback test subject', { id: credentialId, publicKey: 'disposable-test-public-key', counter: 3, transports: ['internal'], label: 'Retained passkey', createdAt: now, backedUp: true })
const issued = await store.createSession(subjectId, now, 'full', credentialId)
await store.recoveryCodes(subjectId, now, 0, digest(issued.secret))
await store.audit(subjectId, 'account-enrolled', now)
const providers = createIdentityProviders({ env: {}, fetch: async () => { throw new Error('Provider access forbidden in rollback test') } })
await providers.status({ subjectId, query, now, assuranceGeneration: 0, sessionHash: digest(issued.secret), recentAuth: true, audit: () => Promise.resolve(), limit: async () => true })
await query('INSERT INTO idgate_identity_evidence(subject_id,kind,status,reference,request_id,started_at,expires_at,verified_at,provider_mode) VALUES($1,$2,$3,$4,$5,$6,$7,$6,$8)', [subjectId, 'proof', 'verified', 'qa-provider-reference', 'qa-proof-request', now, now + 86_400_000, 'live'])
const snapshot = async () => {
  const tables = await query("SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name LIKE 'idgate_identity_%' ORDER BY table_name")
  return Promise.all(tables.map(async ({ table_name: table }) => {
    assert.match(table, /^[a-z0-9_]+$/)
    return { table, rows: (await query('SELECT row_to_json(t)::text AS row FROM ' + table + ' t ORDER BY row_to_json(t)::text')).map(row => row.row) }
  }))
}
const before = await snapshot()
let disabledDatabaseCalls = 0
const disabledHandler = createIdentityHandler({ env: { IDGATE_IDENTITY_ENABLED: 'false', IDGATE_IDENTITY_ORIGIN: base }, getQuery: () => { disabledDatabaseCalls++; return query }, now: () => now })
async function call(handler, method = 'GET', body) {
  const response = { code: 200, headers: {}, data: null, setHeader(name, value) { this.headers[name] = value }, status(code) { this.code = code; return this }, json(value) { this.data = value; return this } }
  await handler({ method, headers: { origin: base, cookie: 'idgate-identity-local=' + issued.secret, 'x-idgate-csrf': issued.csrf }, body, socket: { remoteAddress: '127.0.0.1' } }, response)
  return response
}
function classicFixture() {
  const state = buildSeed(), owner = state.normals.find(p => p.id === 'n_hossam'), recipient = state.normals.find(p => p.id === 'n_sara')
  const personal = { kind: 'normal', normalId: owner.id }, account = { kind: 'normal', normalId: recipient.id }
  const entity = { ...state.entities.find(e => e.id === 'e_nestle'), status: 'active', adminNormalId: owner.id, managingDirectorNormalId: owner.id }
  const role = { ...state.virtuals.find(v => v.entityId === entity.id), id: 'rollback-classic-role', duration: { open: true }, status: 'active', entityClass: 'regular', linkedNormalId: owner.id, structure: { corporate: 'original-structure' }, links: [{ normalId: owner.id, status: 'active', validity: { open: true }, structure: { corporate: 'per-link-structure' }, vCodes: [{ slot: 1, title: 'Supplier reference', value: '00123' }] }] }
  return { ...state, onboarded: true, normalId: owner.id, active: personal, normals: [owner, recipient], entities: [entity], virtuals: [role],
    storedNotes: [{ id: 'rollback-retained-note', ownerNormalId: owner.id, owner: personal, account, accountName: recipient.fullName, accountAddress: recipient.internalCode, subject: 'Retained Classic note', note: 'Invoice 00123', attachments: [], createdAt: '2026-01-01', updatedAt: '2026-01-01' }],
    quickAccessByNormal: { [owner.id]: [] }, posts: [], messages: [], notifications: [], credentials: [], tawkeels: [], delegations: [], delegationShares: [], idgatePasses: [], contactRequests: [], linkRequests: [], groups: [],
  }
}
const preservedKeys = ['normals', 'entities', 'virtuals', 'storedNotes', 'quickAccessByNormal', 'credentials', 'tawkeels', 'delegations', 'delegationShares', 'posts', 'messages', 'notifications']
const retained = state => JSON.parse(JSON.stringify(Object.fromEntries(preservedKeys.map(key => [key, state[key]]))))
const results = []
try {
  for (const method of ['GET', 'POST']) {
    const response = await call(disabledHandler, method, method === 'POST' ? { action: 'evidence-forget', confirm: true } : undefined)
    assert.equal(response.code, 404); assert.equal(response.data.error, 'identity-disabled')
  }
  assert.equal(disabledDatabaseCalls, 0); assert.deepEqual(await snapshot(), before)
  results.push({ check: 'Disabled server rejects reads/writes before database access; all pilot rows retained', passed: true })
  for (const [engine, launcher] of [['chromium', chromium], ['webkit', webkit]]) {
    const browser = await launcher.launch()
    try {
      for (const width of [1440, 320]) {
        const context = await browser.newContext({ viewport: { width, height: 850 }, isMobile: width === 320, hasTouch: width === 320 })
        const state = classicFixture(), pilotCalls = [], errors = []
        await context.addCookies([{ name: 'idgate-identity-local', value: issued.secret, url: base, httpOnly: true, sameSite: 'Strict' }])
        await context.addInitScript(state => { if (!localStorage.getItem('idgate.app')) localStorage.setItem('idgate.app', JSON.stringify({ state, version: 12 })) }, state)
        await context.route('**/api/**', async route => {
          const req = route.request(), url = new URL(req.url())
          if (url.pathname === '/api/identity') {
            pilotCalls.push(req.method())
            const response = await call(disabledHandler, req.method(), req.method() === 'POST' ? req.postDataJSON() : undefined)
            return route.fulfill({ status: response.code, json: response.data })
          }
          return route.fulfill({ status: url.pathname === '/api/state' ? 404 : 200, json: { people: {}, items: [] } })
        })
        const page = await context.newPage(); page.on('pageerror', error => errors.push(error.message)); page.setDefaultTimeout(12_000)
        const go = async route => { await page.goto(base + '/#' + route, { waitUntil: 'domcontentloaded' }); await page.waitForLoadState('networkidle') }
        const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('idgate.app')).state)
        try {
          await go('/settings')
          await expect(page.getByRole('button', { name: 'Identity assurance', exact: true })).toHaveCount(0)
          assert.deepEqual(retained(await read()), retained(state), 'Classic business records survive first feature-off mount')
          await go('/identity')
          await expect(page.locator('main')).toHaveAttribute('data-route', '/home')
          await expect(page.locator('.ia-page')).toHaveCount(0)
          assert.deepEqual(retained(await read()), retained(state), 'Disabled route does not migrate or delete Classic records')
          await go('/settings/note-store')
          await page.getByRole('tab', { name: /Log/ }).click()
          await expect(page.getByTestId('stored-note')).toContainText('Retained Classic note')
          await go('/settings/personal')
          await expect(page.locator('main')).toContainText('Supplier reference')
          await expect(page.locator('main')).toContainText('00123')
          assert.deepEqual(retained(await read()), retained(state), 'Prior Note Store and V.Codes remain usable')
          const geometry = await page.evaluate(() => ({ viewport: innerWidth, width: document.documentElement.scrollWidth }))
          assert.ok(geometry.width <= geometry.viewport)
          await page.screenshot({ path: output + '/' + engine + '-' + width + '-retained-classic.png' })
          await page.evaluate(() => { const saved = JSON.parse(localStorage.getItem('idgate.app')); saved.state.onboarded = false; saved.state.normalId = null; saved.state.active = null; localStorage.setItem('idgate.app', JSON.stringify(saved)) })
          await page.reload({ waitUntil: 'domcontentloaded' })
          await go('/identity')
          await expect(page.getByRole('heading', { name: 'Welcome to IDGate', exact: true })).toBeVisible()
          await expect(page.locator('a[href="#/identity"]')).toHaveCount(0)
          assert.deepEqual(retained(await read()), retained(state), 'Signed-out feature-off entry preserves business records')
          assert.deepEqual(pilotCalls, [], 'Feature-off UI never calls identity API, including with a pilot cookie')
          assert.equal((await context.cookies()).find(c => c.name === 'idgate-identity-local')?.value, issued.secret)
          assert.deepEqual(errors, [])
          results.push({ engine, width, check: 'Compiled rollback preserves Classic records and never accesses pilot data', passed: true })
        } catch (error) {
          await page.screenshot({ path: output + '/' + engine + '-' + width + '-failure.png', fullPage: true })
          results.push({ engine, width, passed: false, error: String(error), browserErrors: errors })
        } finally { await context.close() }
      }
    } finally { await browser.close() }
  }
  assert.equal(disabledDatabaseCalls, 0); assert.deepEqual(await snapshot(), before, 'Pilot rows remain byte-identical')
  const enabled = createIdentityHandler({ env: { IDGATE_IDENTITY_ENABLED: 'true', IDGATE_IDENTITY_ORIGIN: base }, getQuery: () => query, now: () => now, providers })
  const restored = await call(enabled)
  assert.equal(restored.code, 200); assert.equal(restored.data.session.subjectId, subjectId); assert.equal(restored.data.credentials[0].id, credentialId); assert.equal(restored.data.recovery.remaining, 8); assert.equal(restored.data.evidence.proof.status, 'verified')
  results.push({ check: 'Re-enabling recovers same subject, passkey, recovery codes and prior evidence', passed: true })
} finally {
  await db.close(); await rm(bundled, { recursive: true, force: true })
  await writeFile(output + '/results.json', JSON.stringify(results, null, 2))
}
console.log(JSON.stringify(results, null, 2))
if (results.some(result => !result.passed)) process.exitCode = 1
