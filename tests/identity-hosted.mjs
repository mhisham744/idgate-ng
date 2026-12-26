// Read-only hosted pilot checks: no account enrollment, SMS or document uploads.
import { chromium, webkit, expect } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
const base = process.env.TEST_BASE_URL
if (!base || !base.startsWith('https://')) throw new Error('Set TEST_BASE_URL to the target HTTPS deployment')
const output = process.env.TEST_OUTPUT_DIR || '/tmp/idgate-identity-hosted'
await mkdir(output, { recursive: true })
const results = []
const response = await fetch(base + '/api/identity'), status = await response.json()
expect(response.ok).toBe(true)
expect(status.session).toBe(null)
expect(status.capabilities).toEqual({ passkeys: true, phone: false, proof: false })
for (const [engine, launcher] of Object.entries({ chromium, webkit })) {
  const browser = await launcher.launch()
  try {
    for (const width of [1440, 320]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } })
      const errors = [], requests = []
      page.on('pageerror', error => errors.push(error.message))
      page.on('request', request => { if (request.url().includes('/api/')) requests.push(new URL(request.url()).pathname) })
      await page.goto(base + '/#/identity')
      await expect(page.getByRole('button', { name: 'Create with a passkey', exact: true })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Sign in with a passkey', exact: true })).toBeEnabled({ timeout: 15_000 })
      await expect(page.getByRole('textbox', { name: /^Display name/ })).toBeEnabled()
      await expect(page.getByText('Not connected', { exact: true }).first()).toBeVisible()
      expect(requests.every(path => path === '/api/identity')).toBe(true)
      expect(errors).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
      await page.screenshot({ path: output + '/' + engine + '-' + width + '.png', fullPage: true })
      results.push({ engine, width, passed: true })
      await page.close()
    }
  } finally { await browser.close() }
}
for (const [origin, expected] of [['https://attacker.example', 403], ['https://idgate-ng.vercel.app', 401]]) {
  const response = await fetch(base + '/api/identity', {
    method: 'POST', headers: { origin, 'Content-Type': 'application/json', 'x-idgate-person': 'n_hossam' },
    body: JSON.stringify({ action: 'phone-start', verified: true }),
  })
  expect(response.status).toBe(expected)
}
const version = await (await fetch(base + '/version.json')).json()
await writeFile(output + '/results.json', JSON.stringify({ version, results, apiChecks: 'Capability truth, origin rejection and demo-header impersonation rejection' }, null, 2))
console.log(JSON.stringify({ version, results }))
