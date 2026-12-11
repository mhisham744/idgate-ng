// Exercise the compiled release through the UI. Shared API data is never read or written.
import { chromium, webkit, expect } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'

const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:5188'
const output = process.env.TEST_OUTPUT_DIR || '/tmp/idgate-recruitment-production'
await mkdir(output, { recursive: true })
const results = []
for (const [engine, launcher] of [['chromium', chromium], ['webkit', webkit]]) {
  const browser = await launcher.launch()
  try {
    for (const width of [1440, 320]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, isMobile: width < 1000, hasTouch: width < 1000 })
      await context.route('**/api/state**', route => route.fulfill({ status: 404, json: {} }))
      await context.route('**/api/egypt-news**', route => route.fulfill({ json: { items: [] } }))
      const page = await context.newPage()
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      const navigate = async route => {
        await page.evaluate(route => { location.hash = '#' + route }, route)
        await expect(page.locator('main')).toHaveAttribute('data-route', route)
      }
      const fits = async () => expect(await page.evaluate(() => [document.documentElement, ...document.querySelectorAll('main, form, [role="dialog"]')]
        .filter(element => element.getClientRects().length).every(element => element.scrollWidth <= element.clientWidth + 2))).toBe(true)
      const switchIdentity = async organization => {
        if (width < 1000) {
          await page.getByRole('button', { name: /^Open navigation/ }).click()
          await page.getByRole('dialog').getByRole('button', { name: 'Switch identity', exact: true }).click()
        } else await page.locator('.classic-sidebar').getByRole('button', { name: 'Switch identity', exact: true }).click()
        const dialog = page.getByRole('dialog')
        const account = organization ? dialog.getByRole('button').filter({ hasText: 'CEO' }).filter({ hasText: 'Nestle' }) : dialog.getByRole('button').filter({ hasText: 'Hossam Kamal Fouad' })
        await account.first().click()
        await expect(dialog).toHaveCount(0)
      }
      try {
        await page.goto(base, { waitUntil: 'domcontentloaded' })
        await page.getByRole('button', { name: 'Sign in', exact: true }).click()
        await page.getByRole('button').filter({ hasText: 'Hossam Kamal Fouad' }).first().click()
        await page.getByRole('button', { name: 'Authenticate', exact: true }).click()
        await expect(page.locator('main')).toHaveAttribute('data-route', '/home')
        await switchIdentity(true)
        await navigate('/tools/vacancies/create')
        const title = 'Release QA ' + engine + ' ' + width
        await page.getByLabel(/^Job name/).fill(title)
        await page.getByLabel(/^Job description/).fill('Test a complete published vacancy in an isolated browser.')
        await page.getByLabel(/^Country/).fill('Egypt')
        await page.getByLabel(/^City/).fill('Cairo')
        await page.getByLabel(/^Working hours/).selectOption('full-time')
        await page.getByLabel(/^Working location/).selectOption('remote')
        await page.getByLabel(/^What we offer/).fill('Flexible hours')
        await expect(page.getByLabel('Message address', { exact: true })).toHaveValue('Hossam.Fouad,CEO@Nestle.Com.JSC')
        await page.getByLabel(/^Mother tongue/).selectOption('Arabic')
        await page.locator('label').filter({ has: page.getByText('Language 1', { exact: true }) }).locator('select').selectOption('English')
        await page.getByLabel(/^Validity/).fill('2099-12-31')
        await page.getByLabel(/^Notification alert/).selectOption('no')
        await fits()
        await page.getByRole('button', { name: 'Save', exact: true }).click()
        await expect(page.getByRole('status')).toContainText('Vacancy saved')
        await navigate('/notifications')
        await page.getByRole('button', { name: 'Vacancy Log', exact: true }).click()
        const card = page.getByRole('heading', { name: title, exact: true }).locator('xpath=../../..')
        await card.getByRole('button', { name: 'Post', exact: true }).click()
        await expect(card.getByRole('button', { name: 'Post', exact: true })).toHaveCount(0)
        await page.reload({ waitUntil: 'domcontentloaded' })
        await switchIdentity(false)
        await navigate('/tools/vacancies/find')
        await page.getByLabel('Job Name', { exact: true }).fill(title)
        await page.getByRole('button', { name: 'Run', exact: true }).click()
        await page.getByRole('button', { name: 'Display ' + title, exact: true }).dblclick({ position: { x: 12, y: 12 }, delay: 120 })
        const vacancy = page.getByRole('dialog')
        await expect(vacancy).toBeVisible()
        await expect(vacancy).toContainText('Flexible hours')
        await expect(vacancy).toContainText('Hossam.Fouad,CEO@Nestle.Com.JSC')
        await vacancy.getByRole('button', { name: 'Apply', exact: true }).click()
        await expect(vacancy.getByRole('button', { name: 'Applied', exact: true })).toBeDisabled()
        await fits()
        await page.screenshot({ path: output + '/' + engine + '-' + width + '-vacancy.png' })
        await vacancy.getByRole('button', { name: 'Close', exact: true }).click()
        await navigate('/tools/talent')
        await page.getByLabel('First name', { exact: true }).fill('Hossam')
        await page.getByRole('button', { name: 'Run', exact: true }).click()
        await page.getByTestId('talent-result').first().dblclick({ position: { x: 12, y: 12 }, delay: 120 })
        const profile = page.getByRole('dialog', { name: 'Account master data', exact: true })
        await expect(profile).toBeVisible()
        await expect(profile.locator('input, select, textarea')).toHaveCount(0)
        await expect(profile).toContainText('Hossam')
        await fits()
        await page.screenshot({ path: output + '/' + engine + '-' + width + '-talent.png' })
        expect(errors).toEqual([])
        results.push({ engine, width, passed: true, flow: 'sign-in, switch, create, save, log, post, reload, find, detail, apply, talent, profile' })
        console.log('PASS compiled recruitment', engine, width)
      } catch (error) {
        await page.screenshot({ path: output + '/' + engine + '-' + width + '-failure.png' }).catch(() => {})
        throw error
      } finally { await context.close() }
    }
  } finally { await browser.close() }
}
await writeFile(output + '/results.json', JSON.stringify(results, null, 2))
