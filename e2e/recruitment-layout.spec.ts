import { test, expect } from '@playwright/test'

async function navigate(page: import('@playwright/test').Page, route: string) {
  await page.evaluate(route => { location.hash = '#' + route }, route)
  await expect(page.locator('main')).toHaveAttribute('data-route', route === '/tools/vacancies' ? '/tools/vacancies/find' : route)
}

async function fits(page: import('@playwright/test').Page) {
  const overflow = await page.evaluate(() => [document.documentElement, ...document.querySelectorAll('main, .cw-page, form, .ui-dialog-panel, .ui-dialog-body, [role="group"]')]
    .filter(element => element.getClientRects().length && element.scrollWidth > element.clientWidth + 2)
    .map(element => ({ tag: element.tagName, cls: element.className, width: element.clientWidth, scroll: element.scrollWidth })))
  expect(overflow).toEqual([])
}

for (const width of [1440, 390, 320]) for (const lang of ['en', 'ar']) for (const theme of ['light', 'dark']) {
  test.describe(width + ' ' + lang + ' ' + theme, () => {
    test.use({ viewport: { width, height: 900 }, isMobile: width < 1000, hasTouch: width < 1000 })
    test('separate vacancy screens, navigation and complete recruitment filters fit the viewport', async ({ page }) => {
      const errors: string[] = []
      page.on('pageerror', error => errors.push(error.message))
      await page.route('**/api/**', route => route.fulfill({ status: 503, json: { isolated: true } }))
      await page.route('**/api/presence**', route => route.fulfill({ json: { now: Date.now(), people: {} } }))
      await page.route('**/api/state**', route => route.fulfill({ status: 404, json: {} }))
      await page.route('**/api/egypt-news**', route => route.fulfill({ json: { items: [] } }))
      await page.addInitScript(({ lang, theme }) => {
        localStorage.setItem('idgate.lang', JSON.stringify({ state: { lang, ui: lang }, version: 0 }))
        localStorage.setItem('idgate.theme', JSON.stringify({ state: { theme }, version: 0 }))
      }, { lang, theme })
      await page.goto('/', { waitUntil: 'domcontentloaded' })
      await page.evaluate(async () => {
        const url = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/store/index.ts')).at(-1) ?? '/src/store/index.ts'
        const { useStore } = await import(url)
        ;(window as any).recruitmentStore = useStore
        useStore.getState().signIn('n_hossam')
        const creator = useStore.getState().virtuals.find((role: any) => role.entityId === 'e_nestle' && role.positionName === 'CEO')
        useStore.getState().setActive({ kind: 'virtual', virtualId: creator.id })
      })
      await expect(page.locator('main')).toBeVisible()
      await expect(page.locator('html')).toHaveAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr')
      if (theme === 'dark') await expect(page.locator('html')).toHaveClass(/dark/)
      const navigation = page.locator('.classic-sidebar nav .classic-nav-link')
      await expect(navigation).toHaveCount(5)
      await expect(navigation.nth(3)).toHaveAttribute('href', '#/tools')
      await expect(navigation.nth(3)).toContainText(lang === 'en' ? 'Tools' : 'الأدوات')
      await expect(navigation.nth(4)).toHaveAttribute('href', '#/settings')
      await expect(page.locator('.classic-sidebar-bottom .classic-nav-link')).toHaveCount(0)

      await navigate(page, '/tools')
      const labels = await page.locator('.cw-tool-item strong').allTextContents()
      if (lang === 'en') for (const hidden of ['Complaint Note', 'Meeting Request', 'Conference Call', 'Location', 'Camera', 'Videos', 'Calculator', 'Converter']) expect(labels).not.toContain(hidden)
      await fits(page)
      await navigate(page, '/tools/vacancies/create')
      await expect(page.locator('main').getByRole('heading', { level: 1 })).toContainText(lang === 'en' ? 'Create Vacancy' : 'وظيفة')
      await expect(page.getByLabel(lang === 'en' ? 'Message address' : 'عنوان المراسلة', { exact: false })).toBeVisible()
      await expect(page.locator('main').getByRole('button', { name: lang === 'en' ? 'Run' : 'تشغيل', exact: true })).toHaveCount(0)
      await fits(page)
      await page.getByRole('button', { name: lang === 'en' ? 'Nationality' : 'الجنسية', exact: true }).click()
      await fits(page)
      await navigate(page, '/tools/vacancies')
      await expect(page.locator('main').getByRole('heading', { level: 1 })).toContainText(lang === 'en' ? 'Find Vacancy' : 'البحث عن وظيفة')
      await expect(page.locator('main').getByRole('button', { name: lang === 'en' ? 'Save' : 'حفظ', exact: true })).toHaveCount(0)
      await fits(page)
      await page.getByRole('button', { name: lang === 'en' ? 'Residence Country' : 'بلد الإقامة', exact: true }).click()
      await fits(page)

      await navigate(page, '/tools/talent')
      await page.locator('main details').evaluateAll(details => details.forEach(detail => { (detail as HTMLDetailsElement).open = true }))
      await fits(page)
      await page.getByRole('button', { name: lang === 'en' ? 'Mother tongue' : 'اللغة الأم', exact: true }).click()
      await fits(page)
      await navigate(page, '/settings')
      await expect(page.locator('main')).toContainText(lang === 'en' ? 'Delegation Share' : 'مشاركة التفويض')
      await fits(page)
      await navigate(page, '/notifications')
      await page.locator('.classic-note-folders').getByRole('button', { name: lang === 'en' ? 'Vacancy Log' : 'سجل الوظائف', exact: true }).click()
      await expect(page.locator('main').getByRole('button', { name: lang === 'en' ? 'Create Vacancy' : 'إنشاء وظيفة', exact: true })).toHaveCount(0)
      await expect(page.locator('main').getByRole('button', { name: lang === 'en' ? 'Find Vacancy' : 'البحث عن وظيفة', exact: true })).toHaveCount(0)
      await fits(page)
      expect(errors).toEqual([])
    })
  })
}
