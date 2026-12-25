import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jvX0AAAAASUVORK5CYII=', 'base64')
type MockFiles = { uploads: any[]; reads: number; failNext: boolean; delayNext?: Promise<void>; files: Map<string, { metadata: any; bytes: Buffer; owner: string }> }
const mocks = new WeakMap<Page, MockFiles>()
async function bind(page: Page) {
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/store/index.ts')).at(-1) ?? '/src/store/index.ts'
    ;(window as any).notes19 = (await import(url)).useStore
  })
}
async function choose(page: Page, name = 'Alpha') {
  await page.getByRole('combobox', { name: /^Account/ }).fill(name)
  await page.getByRole('option', { name: new RegExp(name + ' Tester') }).click()
}
async function fill(page: Page, subject = 'Meeting details') {
  await choose(page)
  await page.getByRole('textbox', { name: /^Subject/ }).fill(subject)
  await page.getByRole('textbox', { name: /^Note/ }).fill('Invoice 12345\nBudget 42.50')
}
async function notes(page: Page) { return page.evaluate(() => (window as any).notes19.getState().storedNotes ?? []) }
test.beforeEach(async ({ page }) => {
  const mock: MockFiles = { uploads: [], reads: 0, failNext: false, files: new Map() }; mocks.set(page, mock)
  await page.route('**/api/**', async route => {
    const request = route.request(), url = new URL(request.url()), headers = request.headers()
    if (url.pathname === '/api/note-files') {
      const owner = headers['x-idgate-person'] + ':' + headers['x-idgate-account-kind'] + ':' + headers['x-idgate-account-id']
      if (request.method() === 'POST') {
        const input = request.postDataJSON(); mock.uploads.push(input)
        if (mock.delayNext) { const pending = mock.delayNext; mock.delayNext = undefined; await pending }
        if (mock.failNext) { mock.failNext = false; return route.fulfill({ status: 503, json: { error: 'note-file-unavailable' } }) }
        const existing = [...mock.files.values()].find(file => file.metadata.requestId === input.requestId && file.owner === owner)
        if (existing) return route.fulfill({ status: 201, json: existing.metadata })
        const id = (mock.files.size + 1).toString(16).padStart(48, '0'), bytes = Buffer.from(input.content, 'base64')
        const metadata = { id, requestId: input.requestId, name: input.name, type: input.type, size: bytes.length, kind: input.type.startsWith('image/') ? 'image' : 'file', url: '/api/note-files?id=' + id }
        mock.files.set(id, { metadata, bytes, owner })
        return route.fulfill({ status: 201, json: metadata })
      }
      const file = mock.files.get(url.searchParams.get('id') ?? ''); mock.reads++
      return file && file.owner === owner ? route.fulfill({ status: 200, contentType: file.metadata.type, body: file.bytes }) : route.fulfill({ status: 404, json: {} })
    }
    return route.fulfill({ status: url.pathname === '/api/state' ? 404 : 200, json: url.pathname === '/api/presence' ? { now: Date.now(), people: {} } : url.pathname === '/api/egypt-news' ? { items: [] } : {} })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor()
  await bind(page)
  await page.evaluate(() => {
    const store = (window as any).notes19; store.getState().signIn('n_hossam')
    const state = store.getState(), person = state.normals.find((item: any) => item.id === 'n_hossam')
    const alpha = { ...person, id: 'notes-alpha', fullName: 'Alpha Tester', firstName: 'Alpha', surname: 'Tester', searchName: 'Alpha Directory', internalCode: 'ALPHA001' }
    const beta = { ...alpha, id: 'notes-beta', fullName: 'Beta Tester', firstName: 'Beta', searchName: 'Beta Directory', internalCode: 'BETA002' }
    const outside = { ...alpha, id: 'notes-outside', fullName: 'Outside Tester', firstName: 'Outside', searchName: 'Outside Directory', internalCode: 'OUTSIDE003' }
    const role = { ...state.virtuals.find((item: any) => item.entityId === 'e_nestle'), id: 'notes-role', entityId: 'notes-org', positionName: 'Notes Manager', linkedNormalId: person.id, status: 'active', duration: { open: true }, links: [{ normalId: person.id, status: 'active' }, { normalId: alpha.id, status: 'active' }], structure: {}, profileIds: [] }
    const ref = (id: string) => ({ kind: 'normal', normalId: id })
    store.setState({ normals: [person, alpha, beta, outside], virtuals: [role], entities: [{ ...state.entity('e_nestle'), id: 'notes-org', status: 'active' }], active: ref(person.id), messages: [], notifications: [], groups: [], linkRequests: [], storedNotes: [],
      contactRequests: [alpha, beta].map((item, index) => ({ id: 'note-contact-' + index, status: 'accepted', from: ref(person.id), to: ref(item.id), createdAt: new Date().toISOString() })),
    })
    location.hash = '#/settings/note-store'
  })
  await expect(page.getByRole('heading', { name: 'Note Store', exact: true })).toBeVisible()
})

test('single matching account selection, durable text/image/document save, reload, search, download, edit and delete', async ({ page }) => {
  const mock = mocks.get(page)!
  const search = page.getByRole('combobox', { name: /^Account/ })
  await search.focus(); await expect(page.getByRole('option')).toHaveCount(0)
  await search.fill('Outside'); await expect(page.getByRole('option')).toHaveCount(0)
  await choose(page); await choose(page, 'Beta')
  await expect(page.getByRole('button', { name: 'Remove Alpha Tester', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Remove Beta Tester', exact: true })).toBeVisible()
  await choose(page)
  await page.getByRole('textbox', { name: /^Subject/ }).fill('Meeting details')
  await page.getByRole('textbox', { name: /^Note/ }).fill('Invoice 12345\nBudget 42.50')
  await page.getByLabel('Upload note files').setInputFiles([{ name: 'photo.png', mimeType: 'image/png', buffer: png }, { name: 'numbers.txt', mimeType: 'text/plain', buffer: Buffer.from('12345\n42.50') }])
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Note saved.', { exact: true })).toBeVisible()
  const original = (await notes(page))[0]
  expect(original).toMatchObject({ subject: 'Meeting details', account: { kind: 'normal', normalId: 'notes-alpha' }, note: 'Invoice 12345\nBudget 42.50', ownerNormalId: 'n_hossam' })
  expect(original.attachments).toHaveLength(2); expect(mock.files.size).toBe(2)
  expect(JSON.stringify(original)).not.toContain(png.toString('base64')); expect(JSON.stringify(original)).not.toContain('data:')
  await page.reload({ waitUntil: 'domcontentloaded' }); await bind(page)
  await page.getByRole('tab', { name: /^Log/ }).click()
  await page.getByRole('textbox', { name: 'Search notes by account name' }).fill('No Match')
  await expect(page.getByTestId('stored-note')).toHaveCount(0)
  await page.getByRole('textbox', { name: 'Search notes by account name' }).fill('Alpha')
  await expect(page.getByTestId('stored-note')).toHaveCount(1)
  await page.getByRole('button', { name: 'Display', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('img', { name: 'photo.png' })).toBeVisible()
  await expect(dialog.getByRole('alert')).toHaveCount(0)
  const pending = page.waitForEvent('download')
  await dialog.getByRole('button', { name: 'Download numbers.txt', exact: true }).click()
  const download = await pending
  expect(download.suggestedFilename()).toBe('numbers.txt'); expect(await readFile((await download.path())!, 'utf8')).toBe('12345\n42.50')
  await dialog.getByRole('button', { name: 'Edit', exact: true }).click()
  await page.getByRole('textbox', { name: /^Subject/ }).fill('Updated details')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  expect((await notes(page))[0]).toMatchObject({ id: original.id, createdAt: original.createdAt, subject: 'Updated details' })
  expect(mock.uploads).toHaveLength(2)
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click(); await expect(page.getByTestId('stored-note')).toHaveCount(1)
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await dialog.getByRole('button', { name: 'Delete note', exact: true }).click()
  await expect(page.getByTestId('stored-note')).toHaveCount(0); expect(await notes(page)).toEqual([])
})

test('upload and persistence failures keep the draft and retry without duplicate note or files', async ({ page }) => {
  const mock = mocks.get(page)!; mock.failNext = true
  await fill(page)
  await page.getByLabel('Upload note files').setInputFiles({ name: 'retry.txt', mimeType: 'text/plain', buffer: Buffer.from('Retry 123') })
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('draft is still here'); expect(await notes(page)).toEqual([])
  await expect(page.getByRole('textbox', { name: /^Subject/ })).toHaveValue('Meeting details')
  await page.evaluate(() => {
    const original = Storage.prototype.setItem; (window as any).failNoteSave = true
    Storage.prototype.setItem = function(key, value) { if (key === 'idgate.app' && (window as any).failNoteSave) throw new DOMException('full', 'QuotaExceededError'); original.call(this, key, value) }
  })
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('draft is still here'); expect(await notes(page)).toEqual([])
  expect(mock.files.size).toBe(1); expect(mock.uploads).toHaveLength(2); expect(mock.uploads[0].requestId).toBe(mock.uploads[1].requestId)
  await page.evaluate(() => { (window as any).failNoteSave = false })
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Note saved.', { exact: true })).toBeVisible(); expect(await notes(page)).toHaveLength(1); expect(mock.uploads).toHaveLength(2)
})

test('a delayed upload locks notebook navigation and an account switch aborts the draft', async ({ page }) => {
  const mock = mocks.get(page)!
  let release!: () => void; mock.delayNext = new Promise(resolve => { release = resolve })
  await fill(page, 'Pending upload')
  await page.getByLabel('Upload note files').setInputFiles({ name: 'slow.txt', mimeType: 'text/plain', buffer: Buffer.from('Pending 123') })
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('tab', { name: /^Log/ })).toBeDisabled()
  await expect(page.getByRole('tab', { name: 'New note', exact: true })).toBeDisabled()
  await expect(page.getByRole('textbox', { name: /^Subject/ })).toBeDisabled()
  await page.evaluate(() => (window as any).notes19.getState().setActive({ kind: 'virtual', virtualId: 'notes-role' }))
  await expect(page.getByRole('textbox', { name: /^Subject/ })).toHaveValue('')
  release(); await page.waitForTimeout(100)
  expect(await notes(page)).toEqual([])
  await page.evaluate(() => (window as any).notes19.getState().setActive({ kind: 'normal', normalId: 'n_hossam' }))
  await expect(page.getByRole('textbox', { name: /^Subject/ })).toHaveValue('')
})

test('Directory changes are checked at save while historic notes remain editable and notebooks stay owner-scoped', async ({ page }) => {
  await fill(page)
  await page.evaluate(() => (window as any).notes19.setState({ contactRequests: [] }))
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('no longer in your directory'); expect(await notes(page)).toEqual([])
  await page.evaluate(() => (window as any).notes19.setState({ contactRequests: [{ id: 'restored', status: 'accepted', from: { kind: 'normal', normalId: 'n_hossam' }, to: { kind: 'normal', normalId: 'notes-alpha' } }] }))
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByTestId('stored-note')).toHaveCount(1)
  await page.evaluate(() => (window as any).notes19.setState({ contactRequests: [] }))
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await page.getByRole('textbox', { name: /^Note/ }).fill('Historic details retained 42')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByTestId('stored-note')).toContainText('Historic details retained 42')
  await page.evaluate(() => (window as any).notes19.getState().setActive({ kind: 'virtual', virtualId: 'notes-role' }))
  await page.getByRole('tab', { name: /^Log/ }).click(); await expect(page.getByTestId('stored-note')).toHaveCount(0)
  await page.evaluate(() => { const store = (window as any).notes19; store.setState({ normalId: 'notes-alpha', active: { kind: 'virtual', virtualId: 'notes-role' } }) })
  await page.getByRole('tab', { name: /^Log/ }).click(); await expect(page.getByTestId('stored-note')).toHaveCount(0)
  expect(await notes(page)).toHaveLength(1)
})

for (const variant of [{ lang: 'en', dark: false }, { lang: 'ar', dark: true }]) test('320px notebook, files and display without horizontal overflow: ' + variant.lang, async ({ page }) => {
  await fill(page, 'Long subject ' + 'X'.repeat(100))
  await page.getByLabel('Upload note files').setInputFiles({ name: 'Long-file-name-' + 'X'.repeat(100) + '.txt', mimeType: 'text/plain', buffer: Buffer.from('Mobile 123') })
  await page.setViewportSize({ width: 320, height: 740 })
  await page.evaluate(async variant => {
    const url = performance.getEntriesByType('resource').map(entry => entry.name).find(name => name.includes('/src/i18n/index.ts'))!
    const { useI18n } = await import(url); useI18n.getState().setLang(variant.lang)
    document.documentElement.classList.toggle('dark', variant.dark)
  }, variant)
  const noOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)
  expect(await noOverflow()).toBe(true)
  await page.getByRole('button', { name: variant.lang === 'en' ? 'Save' : 'حفظ', exact: true }).click()
  await expect(page.getByTestId('stored-note')).toHaveCount(1); expect(await noOverflow()).toBe(true)
  await page.getByRole('button', { name: variant.lang === 'en' ? 'Display' : 'عرض', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible(); expect(await noOverflow()).toBe(true)
})
