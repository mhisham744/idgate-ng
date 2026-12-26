// Compiled UI + real HTTP handler + real WebAuthn. No intercepted browser API requests.
// Default storage is isolated PGlite. --neon requires the explicitly pinned QA branch.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { readFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { resolve, extname } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { chromium, expect as baseExpect } from '@playwright/test'
import { PGlite } from '@electric-sql/pglite'
import { neon } from '@neondatabase/serverless'
const output = '/tmp/idgate-identity-browser'
const expect = baseExpect.configure({ timeout: 15_000 })
await mkdir(output, { recursive: true })
const cache = resolve('node_modules/.cache'); await mkdir(cache, { recursive: true })
const bundleDir = await mkdtemp(cache + '/identity-browser-')
await build({ entryPoints: { api: 'api/identity.ts', store: 'server/identity-store.ts' }, outdir: bundleDir, outExtension: { '.js': '.mjs' }, bundle: true, platform: 'node', format: 'esm', packages: 'external', logLevel: 'silent' })
const { createIdentityHandler } = await import(pathToFileURL(bundleDir + '/api.mjs').href)
const { createIdentityStore } = await import(pathToFileURL(bundleDir + '/store.mjs').href)
const useNeon = process.argv.includes('--neon')
let db, query, baseline
if (useNeon) {
  const databaseUrl = (await readFile('/Users/I334056/.codex/backups/idgate-ng/identity-assurance/qa-database-url', 'utf8')).trim()
  const parsed = new URL(databaseUrl)
  assert.match(parsed.hostname, /^ep-winter-sea-aql6qe5q(?:-pooler)?[.]/, 'Only the pinned temporary QA branch is permitted')
  const sql = neon(databaseUrl)
  query = (statement, parameters = []) => sql.query(statement, parameters)
} else {
  db = new PGlite()
  query = async (statement, parameters = []) => (await db.query(statement, parameters)).rows
}
async function legacyFingerprint() {
  const tables = await query("SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' AND table_name NOT LIKE 'idgate_identity_%' ORDER BY table_name")
  const rows = []
  for (const { table_name: table } of tables) {
    assert.match(table, /^[a-z0-9_]+$/)
    const fingerprint = await query('SELECT count(*) AS count, md5(coalesce(string_agg(md5(row_to_json(t)::text), ' + "',' ORDER BY md5(row_to_json(t)::text)), '')) AS digest FROM " + '"' + table + '" t')
    rows.push({ table, ...fingerprint[0] })
  }
  return rows
}
if (useNeon) baseline = await legacyFingerprint()
await createIdentityStore(query).ready()
const dist = resolve(process.env.IDENTITY_TEST_DIST || 'dist')
const buildVersion = JSON.parse(await readFile(resolve(dist, 'version.json'), 'utf8'))
let handler, now = Date.now()
const server = createServer(async (req, res) => {
  try {
    if (req.url?.split('?')[0] === '/api/identity') {
      const chunks = []; for await (const chunk of req) chunks.push(chunk)
      req.body = Buffer.concat(chunks).toString() || undefined
      res.status = code => { res.statusCode = code; return res }
      res.json = data => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(data)); return res }
      await handler(req, res); return
    }
    const pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname)
    const requested = resolve(dist, '.' + pathname)
    if (!requested.startsWith(dist + '/') && requested !== dist) { res.statusCode = 403; res.end(); return }
    const file = pathname === '/' ? resolve(dist, 'index.html') : requested
    const data = await readFile(file)
    const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' }[extname(file)] ?? 'application/octet-stream'
    res.setHeader('Content-Type', type); res.end(data)
  } catch { res.statusCode = 404; res.end('Not found') }
})
server.listen(0, 'localhost'); await once(server, 'listening')
const origin = 'http://localhost:' + server.address().port
handler = createIdentityHandler({ env: { IDGATE_IDENTITY_ENABLED: 'true', IDGATE_IDENTITY_ORIGIN: origin }, getQuery: () => query, now: () => now })
const browser = await chromium.launch({ headless: true })
const results = [], errors = [], requests = []
let device
const context = await browser.newContext({ viewport: { width: 320, height: 780 }, acceptDownloads: true })
const page = await context.newPage()
page.on('pageerror', error => errors.push(error.message))
page.on('request', request => { if (new URL(request.url()).pathname.startsWith('/api/')) requests.push({ method: request.method(), path: new URL(request.url()).pathname }) })
const cdp = await context.newCDPSession(page)
await cdp.send('WebAuthn.enable')
const addAuthenticator = () => cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } })
const status = () => page.evaluate(async () => (await fetch('/api/identity')).json())
async function assertNoOverflow(name) {
  const width = await page.evaluate(() => ({ viewport: innerWidth, page: document.documentElement.scrollWidth, body: document.body.scrollWidth }))
  assert.ok(width.page <= width.viewport && width.body <= width.viewport, name + ' must fit 320px: ' + JSON.stringify(width))
  results.push({ name, width })
}
async function screenshot(name) { await page.screenshot({ path: output + '/' + (useNeon ? 'neon-' : '') + name + '.png', fullPage: true }) }
try {
  device = await addAuthenticator()
  await page.goto(origin + '/#/identity')
  await expect(page.getByRole('button', { name: 'Create with a passkey', exact: true })).toBeVisible()
  await assertNoOverflow('320px signed-out identity screen'); await screenshot('mobile-start')
  await page.getByLabel(/Display name/).fill('Isolated QA member')
  await page.getByRole('button', { name: 'Create with a passkey', exact: true }).click()
  await expect(page.getByText('Passkey session', { exact: true })).toBeVisible()
  let current = await status()
  assert.equal(current.session.displayName, 'Isolated QA member'); assert.equal(current.credentials.length, 1)
  assert.equal(current.evidence.proof.status, 'not_connected'); assert.equal(current.evidence.phone.status, 'not_connected')
  results.push({ name: 'UI enrollment creates a real passkey subject without promoting phone or legal identity' })
  await assertNoOverflow('320px authenticated verification'); await screenshot('mobile-verification')
  await page.getByRole('button', { name: 'Security', exact: true }).click()
  await expect(page.locator('.ia-key-list > li')).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Remove My passkey', exact: true })).toBeDisabled()
  await assertNoOverflow('320px security controls'); await screenshot('mobile-security')
  await page.getByRole('button', { name: 'Generate recovery codes', exact: true }).click()
  await expect(page.locator('.ia-codes-panel code')).toHaveCount(8)
  await assertNoOverflow('320px recovery codes fit without scrolling')
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download', exact: true }).click()
  const download = await downloadPromise
  const recoveryText = await readFile(await download.path(), 'utf8')
  assert.match(recoveryText, /IDGate recovery codes/)
  assert.equal(recoveryText.split(String.fromCharCode(10)).filter(line => /^[a-f0-9]{8}(-[a-f0-9]{8}){3}$/.test(line)).length, 8)
  await page.getByRole('button', { name: 'I saved them · Hide', exact: true }).click()
  await expect(page.locator('.ia-codes-panel')).toHaveCount(0)
  results.push({ name: 'Eight recovery codes generated, downloaded, hidden; no secrets in screenshots or output' })
  const originalKey = current.credentials[0].id
  await cdp.send('WebAuthn.removeVirtualAuthenticator', { authenticatorId: device.authenticatorId })
  device = await addAuthenticator()
  await page.getByRole('button', { name: 'Add another passkey', exact: true }).click()
  await expect(page.locator('.ia-key-list > li')).toHaveCount(2)
  await page.getByRole('button', { name: 'Remove My passkey', exact: true }).first().click()
  await page.getByRole('button', { name: 'Remove passkey', exact: true }).click()
  await expect(page.locator('.ia-key-list > li')).toHaveCount(1)
  current = await status(); assert.notEqual(current.credentials[0].id, originalKey)
  results.push({ name: 'A second authenticator can enroll; prior key removed with confirmation; last key retained' })
  now += 5 * 60 * 1000
  await page.getByRole('button', { name: 'Replace recovery codes', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Confirm it’s you')
  await page.getByRole('button', { name: 'Confirm it’s me', exact: true }).click()
  await expect(page.getByText(/confirmed for this security action[.]/)).toBeVisible()
  results.push({ name: 'Expired step-up blocks sensitive action, real passkey confirmation restores it' })
  await page.getByRole('button', { name: 'Sign out', exact: true }).click()
  await expect.poll(async () => (await status()).session).toBe(null)
  await page.getByRole('button', { name: 'Verification', exact: true }).click()
  await page.getByRole('button', { name: 'Sign in with a passkey', exact: true }).click()
  await expect(page.getByText('Passkey session', { exact: true })).toBeVisible()
  results.push({ name: 'Sign out and discoverable login complete through the real UI/API' })
  await page.getByRole('button', { name: 'Activity', exact: true }).click()
  await expect(page.getByText('Signed in with a passkey', { exact: true })).toBeVisible()
  await assertNoOverflow('320px activity'); await screenshot('mobile-activity')
  await page.getByRole('button', { name: 'Security', exact: true }).click()
  await page.getByRole('button', { name: 'Sign out everywhere', exact: true }).click()
  await expect.poll(async () => (await status()).session).toBe(null)
  results.push({ name: 'Sign out everywhere revokes the current server session' })
  await page.getByRole('button', { name: 'Verification', exact: true }).click()
  await page.getByRole('button', { name: 'Switch to Arabic', exact: true }).click()
  await assertNoOverflow('320px Arabic layout'); await screenshot('mobile-arabic')
  assert.deepEqual(errors, [])
  assert.ok(requests.length > 0 && requests.every(request => request.path === '/api/identity'), 'Identity pilot must never call Classic shared-state APIs')
  if (useNeon) { assert.deepEqual(await legacyFingerprint(), baseline); results.push({ name: 'All pre-existing non-identity QA tables remain byte-fingerprint identical' }) }
  const summary = { database: useNeon ? 'pinned temporary Neon QA branch' : 'isolated PGlite', build: buildVersion, passed: results.length, results, apiRequests: requests.length, browserErrors: errors }
  await writeFile(output + '/' + (useNeon ? 'neon-results.json' : 'results.json'), JSON.stringify(summary, null, 2))
  console.log(JSON.stringify({ database: summary.database, build: buildVersion, passed: summary.passed, apiRequests: summary.apiRequests, browserErrors: errors.length, artifacts: output }))
} finally {
  await browser.close(); server.close(); await once(server, 'close'); if (db) await db.close(); await rm(bundleDir, { recursive: true, force: true })
}
