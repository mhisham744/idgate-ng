import { test, expect, type Page } from '@playwright/test'
import type { IdentityStatus } from '../src/types/identityAssurance'
import { readFile } from 'node:fs/promises'

const initial = (): IdentityStatus => ({
  enabled: true,
  capabilities: { passkeys: true, phone: false, proof: false },
  session: null,
  credentials: [],
  evidence: {
    phone: { status: 'not_connected' },
    proof: { status: 'not_connected' },
    organization: { status: 'not_connected' },
  },
  audit: [],
  recovery: { remaining: 0 },
})
function authenticated(): IdentityStatus {
  return {
    ...initial(),
    session: {
      subjectId: 'qa-independent-subject',
      displayName: 'QA Security Account',
      csrfToken: 'test-only-csrf',
      mode: 'full',
      expiresAt: new Date(Date.now() + 600_000).toISOString(),
      recentAuth: true,
    },
    credentials: [{ id: 'qa-key-one', label: 'QA passkey one', createdAt: '2026-01-01T10:00:00.000Z', backedUp: true }],
    audit: [{ event: 'registered', at: '2026-01-01T10:00:00.000Z' }],
  }
}
type Mock = {
  status: IdentityStatus
  calls: { body: any; headers: Record<string, string> }[]
  error?: { status: number; error: string }
  offline?: boolean
  sharedCalls: string[]
  onAction?: (body: any) => Promise<{ status?: number; body: unknown } | void>
}
async function setup(page: Page, status = initial()) {
  const mock: Mock = { status, calls: [], sharedCalls: [] }
  await page.route('**/api/**', async (route) => {
    const request = route.request(),
      url = new URL(request.url())
    if (url.pathname !== '/api/identity') {
      mock.sharedCalls.push(url.pathname)
      return route.fulfill({ status: 503, json: {} })
    }
    if (mock.offline) return route.fulfill({ status: 503, json: { error: 'identity-unavailable' } })
    if (request.method() === 'GET') return route.fulfill({ json: mock.status })
    const body = request.postDataJSON()
    mock.calls.push({ body, headers: request.headers() })
    if (mock.error) return route.fulfill({ status: mock.error.status, json: { error: mock.error.error } })
    const custom = await mock.onAction?.(body)
    if (custom) return route.fulfill({ status: custom.status ?? 200, json: custom.body })
    switch (body.action) {
      case 'phone-start':
        mock.status.evidence.phone = { status: 'pending', provider: 'Twilio Verify' }
        break
      case 'phone-check':
        mock.status.evidence.phone = { status: 'verified', provider: 'Twilio Verify' }
        break
      case 'proof-refresh':
        mock.status.evidence.proof = { status: 'pending', provider: 'Veriff', detail: 'Awaiting provider review.' }
        break
      case 'proof-start':
        return route.fulfill({ json: { url: 'https://attacker.example.test/collect', provider: 'Veriff' } })
      case 'recovery-create':
        mock.status.recovery.remaining = 3
        return route.fulfill({ json: { codes: ['qa-only-code-00001', 'qa-only-code-00002', 'qa-only-code-00003'] } })
      case 'credential-delete':
        mock.status.credentials = mock.status.credentials.filter((c) => c.id !== body.credentialId)
        break
      case 'evidence-forget':
        mock.status.evidence.phone = { status: 'not_started' }
        mock.status.evidence.proof = { status: 'not_started' }
        break
      case 'logout':
      case 'logout-all':
        mock.status = initial()
        break
    }
    return route.fulfill({ json: { ok: true } })
  })
  await page.goto('/#/identity', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: 'Confidence starts with evidence.' })).toBeVisible()
  await expect(page.getByText('Checking available services…', { exact: true })).toHaveCount(0)
  return mock
}

test('separate pilot does not load shared data or inherit demo assurance', async ({ page }) => {
  const mock = await setup(page)
  await expect(
    page.getByText('Separate from Classic demo accounts. No demo verification is carried across.'),
  ).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Protect your sign-in' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Verify your phone' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Verify your identity', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Confirm your authority' })).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Mobile number' })).toHaveCount(0)
  await expect(page.locator('input[type=file]')).toHaveCount(0)
  await expect(page.getByText('Verified', { exact: true })).toHaveCount(0)
  expect(mock.sharedCalls).toEqual([])
  await page.screenshot({ path: test.info().outputPath('identity-desktop.png'), fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: test.info().outputPath('identity-mobile.png'), fullPage: true })
  await page.getByRole('button', { name: 'Security', exact: true }).click()
  await expect(page.getByText('Create a security account or sign in to manage passkeys and recovery.')).toBeVisible()
})

test('service failure fails closed and retry recovers without fabricating evidence', async ({ page }) => {
  const mock = await setup(page)
  mock.offline = true
  await page.reload()
  await expect(page.getByText('Verification service is not connected', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Create with a passkey', exact: true })).toBeDisabled()
  await expect(page.getByText('Verified', { exact: true })).toHaveCount(0)
  mock.offline = false
  await page.getByRole('button', { name: 'Retry', exact: true }).click()
  await expect(page.getByText('Verification service is not connected', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Sign in with a passkey', exact: true })).toBeEnabled()
})

test('phone verification requires explicit consent, sends CSRF and never elevates identity', async ({ page }) => {
  const state = authenticated()
  state.capabilities.phone = true
  state.evidence.phone = { status: 'not_started' }
  const mock = await setup(page, state)
  await page.getByRole('textbox', { name: 'Mobile number' }).fill('+201012345678')
  const send = page.getByRole('button', { name: 'Send verification code', exact: true })
  await expect(send).toBeDisabled()
  await page.getByRole('checkbox', { name: /I agree to receive a verification SMS/ }).check()
  await send.click()
  await expect(page.getByRole('textbox', { name: 'SMS code' })).toBeVisible()
  await page.getByRole('textbox', { name: 'SMS code' }).fill('123456')
  await page.getByRole('button', { name: 'Confirm code', exact: true }).click()
  await expect(page.getByText('Phone check completed.', { exact: true })).toBeVisible()
  expect(mock.calls.map((c) => c.body)).toEqual([
    { action: 'phone-start', phone: '+201012345678', consent: true, consentVersion: 'identity-pilot-v1' },
    { action: 'phone-check', code: '123456' },
  ])
  expect(mock.calls.every((c) => c.headers['x-idgate-csrf'] === 'test-only-csrf')).toBe(true)
  expect(mock.status.evidence.proof.status).toBe('not_connected')
  expect(mock.status.evidence.organization.status).toBe('not_connected')
})

test('provider errors keep verification incomplete; document consent and phone gate enforced', async ({ page }) => {
  const state = authenticated()
  state.capabilities = { passkeys: true, phone: true, proof: true }
  state.evidence.phone = { status: 'not_started' }
  state.evidence.proof = { status: 'not_started' }
  const mock = await setup(page, state)
  await page.getByRole('checkbox', { name: /I consent to document and biometric verification/ }).check()
  await expect(page.getByRole('button', { name: 'Continue to verification', exact: true })).toBeDisabled()
  mock.status.evidence.phone = { status: 'verified' }
  await page.reload()
  const start = page.getByRole('button', { name: 'Continue to verification', exact: true })
  await expect(start).toBeDisabled()
  await page.getByRole('checkbox', { name: /I consent to document and biometric verification/ }).check()
  await start.click()
  await expect(page.getByRole('alert')).toContainText('This service is not available yet.')
  expect(page.url()).toContain('/#/identity')
  expect(mock.status.evidence.proof.status).toBe('not_started')
  expect(mock.calls[0].body).toEqual({ action: 'proof-start', consent: true, consentVersion: 'identity-pilot-v1' })
  mock.error = { status: 429, error: 'verification-rate-limit' }
  await page.getByRole('button', { name: 'Check result', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Too many attempts.')
})

test('recovery codes displayed once, downloaded and never persisted in browser storage', async ({ page }) => {
  const mock = await setup(page, authenticated())
  await page.getByRole('button', { name: 'Security', exact: true }).click()
  await page.getByRole('button', { name: 'Generate recovery codes', exact: true }).click()
  await expect(page.getByText('qa-only-code-00001', { exact: true })).toBeVisible()
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download', exact: true }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('idgate-recovery-codes.txt')
  expect(await readFile((await download.path())!, 'utf8')).toContain(
    ['qa-only-code-00001', 'qa-only-code-00002'].join(String.fromCharCode(10)),
  )
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toContain(
    'qa-only-code',
  )
  await page.getByRole('button', { name: 'I saved them · Hide', exact: true }).click()
  await expect(page.getByText('qa-only-code-00001', { exact: true })).toHaveCount(0)
  await page.reload()
  await page.getByRole('button', { name: 'Security', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Replace recovery codes', exact: true })).toBeVisible()
  await expect(page.getByText('qa-only-code-00001', { exact: true })).toHaveCount(0)
  expect(mock.calls).toHaveLength(1)
})

test('cannot remove final passkey; additional key requires confirmation; signout clears session', async ({ page }) => {
  const mock = await setup(page, authenticated())
  await page.getByRole('button', { name: 'Security', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Remove QA passkey one', exact: true })).toBeDisabled()
  mock.status.credentials.push({
    id: 'qa-key-two',
    label: 'QA passkey two',
    createdAt: '2026-01-02T10:00:00.000Z',
    backedUp: false,
  })
  await page.reload()
  await page.getByRole('button', { name: 'Security', exact: true }).click()
  await page.getByRole('button', { name: 'Remove QA passkey two', exact: true }).click()
  expect(mock.calls).toHaveLength(0)
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await page.getByRole('button', { name: 'Remove QA passkey two', exact: true }).click()
  await page.getByRole('button', { name: 'Remove passkey', exact: true }).click()
  await expect(page.getByText('QA passkey two', { exact: true })).toHaveCount(0)
  expect(mock.calls[0].body).toEqual({ action: 'credential-delete', credentialId: 'qa-key-two' })
  await page.getByRole('button', { name: 'Sign out everywhere', exact: true }).click()
  await expect(page.getByText('Create a security account or sign in to manage passkeys and recovery.')).toBeVisible()
  await expect(page.getByText('QA Security Account', { exact: true })).toHaveCount(0)
})

test('verification reference removal needs confirmation and preserves provider erasure limitation', async ({
  page,
}) => {
  const state = authenticated()
  state.evidence.phone = { status: 'verified', provider: 'Twilio Verify' }
  const mock = await setup(page, state)
  await page.getByRole('button', { name: 'Security', exact: true }).click()
  await page.getByRole('button', { name: 'Remove verification references', exact: true }).click()
  expect(mock.calls).toHaveLength(0)
  await page.getByRole('button', { name: 'Confirm removal', exact: true }).click()
  await expect(
    page.getByText('IDGate verification references removed. Provider-held records require a separate erasure request.'),
  ).toBeVisible()
  expect(mock.calls[0].body).toEqual({ action: 'evidence-forget', confirm: true })
  expect(mock.status.credentials).toHaveLength(1)
})

test('session expiry clears private recovery data and gives a sign-in path', async ({ page }) => {
  const mock = await setup(page, authenticated())
  await page.getByRole('button', { name: 'Security', exact: true }).click()
  await page.getByRole('button', { name: 'Generate recovery codes', exact: true }).click()
  mock.error = { status: 401, error: 'session-required' }
  await page.getByRole('button', { name: 'Cancel a pending recovery', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Your security session has ended.')
  await expect(page.getByText('qa-only-code-00001', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Verification', exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Display name' })).toBeVisible()
})

test('restricted recovery never presents verified identity or privileged account controls', async ({ page }) => {
  const state = authenticated()
  state.session!.mode = 'recovery'
  state.session!.recentAuth = false
  state.session!.recoveryAvailableAt = new Date(Date.now() + 86_400_000).toISOString()
  state.evidence.proof = { status: 'review_required', detail: 'Reverification required after account recovery.' }
  await setup(page, state)
  await expect(page.getByText('Recovery session', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add replacement passkey', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add replacement passkey', exact: true })).toBeDisabled()
  await expect(page.getByText('Verified', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Security', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Generate recovery codes', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Remove QA passkey one', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Sign out everywhere', exact: true })).toHaveCount(0)
})

test('mobile English and Arabic layouts fit at 320px including security codes and dark mode', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 })
  const state = authenticated()
  state.session!.displayName = 'Verylongdisplaynamewithnobreaks'.repeat(5)
  await setup(page, state)
  const fits = async () =>
    expect(await page.evaluate(() => ({ width: innerWidth, body: document.documentElement.scrollWidth }))).toEqual({
      width: 320,
      body: 320,
    })
  await fits()
  await page.getByRole('button', { name: 'Security', exact: true }).click()
  await page.getByRole('button', { name: 'Generate recovery codes', exact: true }).click()
  await fits()
  await page.getByRole('button', { name: 'Activity', exact: true }).click()
  await fits()
  await page.getByRole('button', { name: 'Use dark theme', exact: true }).click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await page.getByRole('button', { name: 'Switch to Arabic', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await fits()
  await page.getByRole('button', { name: 'التحقق', exact: true }).click()
  await fits()
  await page.getByRole('button', { name: 'الأمان', exact: true }).click()
  await fits()
  await page.screenshot({ path: test.info().outputPath('identity-mobile-ar-dark.png'), fullPage: true })
})

test('provider decision remains pending until the server returns independent evidence', async ({ page }) => {
  const state = authenticated()
  state.capabilities.proof = true
  state.evidence.proof = {
    status: 'pending',
    provider: 'Veriff',
    detail: 'Provider test mode; not legal identity evidence.',
  }
  const mock = await setup(page, state)
  await expect(page.getByText('Provider test mode; not legal identity evidence.', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Check result', exact: true }).click()
  await expect(page.getByText('Awaiting provider review.', { exact: true })).toBeVisible()
  expect(mock.status.evidence.proof.status).toBe('pending')
  expect(mock.status.evidence.organization.status).toBe('not_connected')
})

test('account change on focus discards all once-only recovery secrets', async ({ page }) => {
  const mock = await setup(page, authenticated())
  await page.getByRole('button', { name: 'Security', exact: true }).click()
  await page.getByRole('button', { name: 'Generate recovery codes', exact: true }).click()
  await expect(page.getByText('qa-only-code-00001', { exact: true })).toBeVisible()
  mock.status = authenticated()
  mock.status.session!.subjectId = 'qa-another-independent-subject'
  mock.status.session!.displayName = 'Another QA Account'
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page.getByText('Another QA Account', { exact: true })).toBeVisible()
  await expect(page.getByText('qa-only-code-00001', { exact: true })).toHaveCount(0)
})

test('manual provider review keeps its result button and accepts only a refreshed server decision', async ({ page }) => {
  const state = authenticated()
  state.capabilities.proof = true
  state.evidence.proof = { status: 'review_required', provider: 'Veriff', detail: 'Awaiting specialist review.' }
  const mock = await setup(page, state)
  const check = page.getByRole('button', { name: 'Check result', exact: true })
  await expect(check).toBeEnabled()
  await expect(page.getByText('Awaiting specialist review.', { exact: true })).toBeVisible()
  mock.onAction = async body => {
    if (body.action === 'proof-refresh') {
      mock.status.evidence.proof = { status: 'verified', provider: 'Veriff', detail: 'Reviewed provider decision.' }
      return { body: { ok: true, status: 'verified' } }
    }
  }
  await check.click()
  await expect(page.getByText('Reviewed provider decision.', { exact: true })).toBeVisible()
  expect(mock.calls[0].body).toEqual({ action: 'proof-refresh' })
  expect(mock.status.evidence.organization.status).toBe('not_connected')
})
