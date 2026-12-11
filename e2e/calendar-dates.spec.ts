import { test, expect } from '@playwright/test'

for (const timezoneId of ['America/Toronto', 'Africa/Cairo']) {
  test.describe(timezoneId, () => {
    test.use({ timezoneId })
    test('target dates keep their calendar day; timestamps use the viewer timezone', async ({ page }) => {
      await page.route('**/api/state**', route => route.fulfill({ status: 404, json: {} }))
      await page.goto('/', { waitUntil: 'domcontentloaded' })
      const result = await page.evaluate(async () => {
        const { formatDate } = await import('/src/lib/identity.ts')
        return {
          en: formatDate('2099-12-20', 'en'),
          ar: formatDate('2099-12-20', 'ar'),
          instant: formatDate('2099-12-20T01:00:00Z', 'en'),
          invalid: formatDate('Unknown', 'en'),
        }
      })
      expect(result.en).toBe('20 Dec 2099')
      // Safari's locale data inserts an Arabic comma before the year.
      expect(result.ar.replace('،', '')).toBe('٢٠ ديسمبر ٢٠٩٩')
      expect(result.instant).toBe(timezoneId === 'America/Toronto' ? '19 Dec 2099' : '20 Dec 2099')
      expect(result.invalid).toBe('Unknown')
    })
  })
}
