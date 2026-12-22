// Exercise a compiled/local or hosted release only through the UI.
// Shared API state is intercepted in fresh contexts, so fixtures never reach production.
import { chromium, webkit, expect } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'

const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:5188'
const output = process.env.TEST_OUTPUT_DIR || '/tmp/idgate-quick-access-production'
await mkdir(output, { recursive: true })
const results = []

for (const [engine, launcher] of [['chromium', chromium], ['webkit', webkit]]) {
  const browser = await launcher.launch()
  try {
    for (const width of [1440, 320]) {
      const mobile = width < 1000
      const context = await browser.newContext({ viewport: { width, height: mobile ? 740 : 900 }, isMobile: mobile, hasTouch: mobile })
      let interceptedStateRequests = 0
      await context.route('**/api/state**', route => { interceptedStateRequests++; return route.fulfill({ status: 404, json: {} }) })
      await context.route('**/api/egypt-news**', route => route.fulfill({ json: { items: [] } }))
      const page = await context.newPage()
      page.setDefaultTimeout(15_000)
      await page.bringToFront()
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      let ar = false
      const activate = locator => mobile ? locator.tap() : locator.click()
      const manager = () => page.getByRole('dialog', { name: ar ? 'تخصيص الوصول السريع' : 'Customize quick access', exact: true })
      const drawer = () => page.getByRole('dialog', { name: ar ? 'مساحة عملك' : 'Your workspace', exact: true })
      const navigation = async () => {
        if (!mobile) return page.locator('.classic-sidebar')
        if (!await drawer().isVisible()) await activate(page.getByRole('button', { name: ar ? /^فتح التنقل/ : /^Open navigation/ }))
        await expect(drawer()).toBeVisible()
        return drawer()
      }
      const quickLabels = async () => (await navigation()).getByRole('navigation', { name: ar ? 'الوصول السريع' : 'Quick access', exact: true }).getByRole('link').allTextContents()
      const customize = async () => {
        await activate((await navigation()).getByRole('button', { name: ar ? 'تخصيص الوصول السريع' : 'Customize quick access', exact: true }))
        await expect(manager()).toBeVisible()
        await expect(page.getByRole('dialog')).toHaveCount(1)
      }
      const save = async () => {
        await activate(manager().getByRole('button', { name: ar ? 'حفظ الاختصارات' : 'Save shortcuts', exact: true }))
        await expect(manager()).toHaveCount(0)
      }
      const settings = async () => {
        await activate((await navigation()).getByRole('link', { name: ar ? 'الإعدادات' : 'Settings', exact: true }))
        await expect(page.locator('main')).toHaveAttribute('data-route', '/settings')
      }
      const signIn = async name => {
        await activate(page.getByRole('button', { name: 'Sign in', exact: true }))
        await activate(page.getByRole('button').filter({ hasText: name }).first())
        await activate(page.getByRole('button', { name: 'Authenticate', exact: true }))
        await expect(page.locator('main')).toBeVisible({ timeout: 15_000 })
      }
      const signOut = async () => {
        await settings()
        await activate(page.getByRole('button', { name: 'Sign out', exact: true }))
        await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible()
      }
      const fits = async () => expect(await page.evaluate(() => [document.documentElement, ...document.querySelectorAll('main, header, [role="dialog"], .qa-manager, .qa-selected-list, .qa-catalog, .qa-footer')]
        .filter(element => element.getClientRects().length).every(element => element.scrollWidth <= element.clientWidth + 2))).toBe(true)
      const shot = name => page.screenshot({ path: output + '/' + engine + '-' + width + '-' + name + '.png', animations: 'disabled' })

      try {
        await page.goto(base, { waitUntil: 'domcontentloaded' })
        await signIn('Hossam Kamal Fouad')
        await expect(page.locator('main')).toHaveAttribute('data-route', '/home')
        expect(await quickLabels()).toEqual([])
        await expect((await navigation()).getByRole('button', { name: /Add your shortcuts/ })).toBeVisible()
        await fits()
        await shot('first-use-empty')
        await page.reload({ waitUntil: 'domcontentloaded' })
        await expect(page.locator('main')).toHaveAttribute('data-route', '/home')
        expect(await quickLabels()).toEqual([])
        await customize()
        await expect(manager().locator('[data-shortcut-id]')).toHaveCount(0)
        await expect(manager().getByRole('button', { name: 'Save shortcuts', exact: true })).toBeDisabled()
        await activate(manager().getByRole('button', { name: 'Reset suggestions', exact: true }))
        expect(await manager().locator('[data-shortcut-id]').evaluateAll(rows => rows.map(row => row.getAttribute('data-shortcut-id')))).toEqual(['directory', 'wallet', 'find-vacancy'])
        await manager().getByRole('textbox', { name: 'Search shortcuts', exact: true }).fill('Saved posts')
        await expect(manager().locator('.qa-catalog-item')).toHaveCount(1)
        await activate(manager().getByRole('button', { name: 'Saved posts', exact: true }))
        await activate(manager().getByRole('button', { name: 'Clear search', exact: true }))
        await activate(manager().getByRole('button', { name: 'Move Saved posts up', exact: true }))
        await activate(manager().getByRole('button', { name: 'Remove Credential Wallet', exact: true }))
        await activate(manager().getByRole('button', { name: 'Move Directory down', exact: true }))
        expect(await manager().locator('[data-shortcut-id]').evaluateAll(rows => rows.map(row => row.getAttribute('data-shortcut-id')))).toEqual(['saved-posts', 'directory', 'find-vacancy'])
        await fits()
        await shot('manager-en')
        await save()
        expect(await quickLabels()).toEqual(['Saved posts', 'Directory', 'Find Vacancy'])
        await shot(mobile ? 'drawer-en' : 'sidebar-en')
        await page.reload({ waitUntil: 'domcontentloaded' })
        await expect(page.locator('main')).toHaveAttribute('data-route', '/home')
        expect(await quickLabels()).toEqual(['Saved posts', 'Directory', 'Find Vacancy'])

        await activate((await navigation()).getByRole('navigation', { name: 'Quick access', exact: true }).getByRole('link', { name: 'Directory', exact: true }))
        await expect(page.locator('main')).toHaveAttribute('data-route', '/directory')
        if (mobile) await expect(drawer()).toHaveCount(0)
        await fits()
        await activate(page.getByRole('button', { name: 'Remove Directory from quick access', exact: true }))
        await expect(page.getByRole('button', { name: 'Add Directory to quick access', exact: true })).toHaveAttribute('aria-pressed', 'false')
        await activate(page.getByRole('button', { name: 'Add Directory to quick access', exact: true }))
        await expect(page.getByRole('button', { name: 'Remove Directory from quick access', exact: true })).toHaveAttribute('aria-pressed', 'true')
        expect(await quickLabels()).toEqual(['Saved posts', 'Find Vacancy', 'Directory'])
        await customize()
        await activate(manager().getByRole('button', { name: 'Clear all', exact: true }))
        await activate(manager().getByRole('button', { name: 'Cancel', exact: true }))
        expect(await quickLabels()).toEqual(['Saved posts', 'Find Vacancy', 'Directory'])

        // Separate sign-in sessions must keep separate preferences, even on one device.
        await signOut()
        await signIn('Sara Nabil Adel')
        expect(await quickLabels()).toEqual([])
        await expect((await navigation()).getByRole('button', { name: /Add your shortcuts/ })).toBeVisible()
        await page.reload({ waitUntil: 'domcontentloaded' })
        await expect(page.locator('main')).toBeVisible()
        expect(await quickLabels()).toEqual([])
        await customize()
        await activate(manager().getByRole('button', { name: 'Reset suggestions', exact: true }))
        await save()
        expect(await quickLabels()).toEqual(['Directory', 'Credential Wallet', 'Find Vacancy'])
        await customize()
        await activate(manager().getByRole('button', { name: 'Clear all', exact: true }))
        await save()
        await expect((await navigation()).getByRole('button', { name: /Add your shortcuts/ })).toBeVisible()
        await signOut()
        await signIn('Hossam Kamal Fouad')
        expect(await quickLabels()).toEqual(['Saved posts', 'Find Vacancy', 'Directory'])

        // Change real user preferences through Settings, without importing source stores.
        await settings()
        await page.locator('#pref-theme').selectOption('dark')
        await page.locator('#pref-lang').selectOption('ar')
        ar = true
        await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
        await expect(page.locator('html')).toHaveClass(/dark/)
        await customize()
        await manager().getByRole('textbox', { name: 'البحث عن الاختصارات', exact: true }).fill('محفظة')
        await expect(manager().locator('.qa-catalog-item')).toHaveCount(1)
        await activate(manager().getByRole('button', { name: 'محفظة الشهادات', exact: true }))
        await fits()
        await shot('manager-ar-dark')
        await save()
        expect(await quickLabels()).toEqual(['المنشورات المحفوظة', 'البحث عن وظيفة', 'الدليل', 'محفظة الشهادات'])
        await activate((await navigation()).getByRole('navigation', { name: 'الوصول السريع', exact: true }).getByRole('link', { name: 'محفظة الشهادات', exact: true }))
        await expect(page.locator('main')).toHaveAttribute('data-route', '/settings/wallet')
        if (mobile) await expect(drawer()).toHaveCount(0)
        await fits()
        await shot('wallet-ar-dark')
        expect(errors).toEqual([])
        results.push({ engine, width, passed: true, interceptedStateRequests, flow: 'UI sign-in; per-person empty defaults and reload; opt into suggestions; search/add/remove/reorder/save; reload; navigation/page-pin; cancel; preserve saved choices across separate-user sessions; explicit empty selection; Arabic/dark mobile catalog/save/navigation' })
        console.log('PASS compiled quick access', engine, width)
      } catch (error) {
        await shot('failure').catch(() => {})
        results.push({ engine, width, passed: false, interceptedStateRequests, error: String(error), pageErrors: errors })
        await writeFile(output + '/results.json', JSON.stringify(results, null, 2))
        throw error
      } finally { await context.close() }
    }
  } finally { await browser.close() }
}
await writeFile(output + '/results.json', JSON.stringify(results, null, 2))
