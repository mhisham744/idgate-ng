// Smoke the compiled classic app without Vite module imports or user browser storage.
import { chromium, webkit, expect } from '@playwright/test'
import ExcelJS from 'exceljs'
import { mkdir, writeFile } from 'node:fs/promises'

const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:5188'
const output = process.env.TEST_OUTPUT_DIR || '/tmp/idgate-production-smoke'
await mkdir(output, { recursive: true })
const results = []
for (const [engine, launcher] of [['chromium', chromium], ['webkit', webkit]]) {
  const browser = await launcher.launch()
  try {
    for (const width of [1440, 320]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, isMobile: width < 1000, hasTouch: width < 1000 })
      await context.route('**/api/**', route => route.fulfill({ status: 503, json: { isolated: true } }))
      await context.route('**/api/presence**', route => route.fulfill({ json: { now: Date.now(), people: {} } }))
      await context.route('**/api/state**', route => route.fulfill({ status: 404, json: {} }))
      await context.route('**/api/egypt-news**', route => route.fulfill({ json: { items: [] } }))
      const page = await context.newPage()
      await page.bringToFront()
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      try {
        await page.goto(base, { waitUntil: 'domcontentloaded' })
        await page.getByRole('button', { name: 'Sign in', exact: true }).click()
        await page.getByRole('button').filter({ hasText: 'Hossam Kamal Fouad' }).first().click()
        await page.getByRole('button', { name: 'Authenticate', exact: true }).click()
        // Hosted mobile WebKit can defer the simulated authentication/redirect
        // while the browser starts; wait for completion before checking routes.
        await expect(page.locator('main')).toHaveAttribute('data-route', '/home', { timeout: 15_000 })
        for (const route of ['/home', '/messages', '/tools', '/settings', '/settings/wallet', '/notifications']) {
          await page.evaluate(route => { location.hash = '#' + route }, route)
          await expect(page.locator('main')).toHaveAttribute('data-route', route)
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
        }
        const mailboxSwitcher = page.getByRole('button', { name: 'Choose mailbox', exact: true })
        if (await mailboxSwitcher.isVisible()) {
          await mailboxSwitcher.click()
          await page.getByRole('dialog', { name: 'Mailboxes', exact: true }).getByRole('button', { name: /^Sent/ }).click()
        } else await page.locator('.classic-note-folders').getByRole('button', { name: /^Sent/ }).click()
        await page.locator('.classic-note-card').first().click()
        const dialog = page.getByRole('dialog').last()
        const view = dialog.getByLabel('View as')
        if (await view.count()) await view.selectOption({ index: 0 })
        const downloaded = page.waitForEvent('download')
        await dialog.getByRole('button', { name: 'Download', exact: true }).click()
        const file = await downloaded
        const path = output + '/' + engine + '-' + width + '.xlsx'
        await file.saveAs(path)
        const workbook = new ExcelJS.Workbook()
        await workbook.xlsx.readFile(path)
        expect(workbook.worksheets.map(sheet => sheet.name)).toEqual(['Summary', 'Recipients', 'Status history'])
        expect(workbook.getWorksheet('Recipients').rowCount).toBeGreaterThan(3)
        expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 2)).toBe(true)
        await page.screenshot({ path: output + '/' + engine + '-' + width + '.png', animations: 'disabled' })
        expect(errors).toEqual([])
        results.push({ engine, width, passed: true, routes: 6, downloaded: file.suggestedFilename() })
        console.log('PASS compiled app', engine, width)
      } finally { await context.close() }
    }
  } finally { await browser.close() }
}
await writeFile(output + '/results.json', JSON.stringify(results, null, 2))
