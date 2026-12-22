import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jvX0AAAAASUVORK5CYII=', 'base64')

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', route => route.fulfill({ status: 404, json: { isolated: true } }))
  await page.route('**/api/state**', route => route.fulfill({ status: 404, json: { isolated: true } }))
  await page.route('**/api/egypt-news**', route => route.fulfill({ json: { items: [] } }))
  await page.route('**/api/media**', route => route.request().method() === 'GET' ? route.fulfill({ contentType: 'image/png', body: png }) : route.fulfill({ status: 503, json: { error: 'media-unavailable' } }))
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor()
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/store/index.ts')).at(-1) ?? '/src/store/index.ts'
    const { useStore } = await import(url)
    const { emptyAdvertisingCriteria } = await import('/src/lib/advertising.ts')
    ;(window as any).adStore = useStore
    useStore.getState().signIn('n_hossam')
    const state = useStore.getState(), person = state.normals.find((p: any) => p.id === 'n_hossam')
    const role = { ...state.virtuals.find((v: any) => v.entityId === 'e_nestle' && v.positionName === 'CEO'), profileIds: ['ad-profile'], links: [{ normalId: 'n_hossam', status: 'active' }], structure: { corporate: 'ad-node' } }
    const privacy = { personalInfo: 'public', contacts: 'public', education: 'public', career: 'public', languages: 'public', virtualEntities: 'public' }
    const alpha = { ...person, id: 'ad-alpha', fullName: 'Alpha Tester', firstName: 'Alpha', surname: 'Tester', internalCode: 'ALPHA@IDGate.123', gender: 'Female', dateOfBirth: '1990-01-01', nationalities: ['Egypt', 'France', 'India'], residenceCountry: 'Egypt', city: 'Cairo', motherTongue: 'Arabic', privacy, education: { school: 'Lotus', university: 'Cairo', postgraduate: 'MBA', phd: 'Design' }, career: { specialtiesSkills: 'React Figma', profession: 'Engineer', title: 'Lead', industry: 'Technology' } }
    const beta = { ...alpha, id: 'ad-beta', fullName: 'Beta Tester', motherTongue: 'English', gender: 'Male' }
    const hidden = { ...alpha, id: 'ad-hidden', fullName: 'Private Tester', privacy: { ...privacy, languages: 'closed' } }
    const outsider = { ...alpha, id: 'ad-outside', fullName: 'Outside Tester' }
    const ref = (id: string) => ({ kind: 'normal', normalId: id })
    const virtual = { ...role, id: 'ad-target', linkedNormalId: 'ad-alpha', links: [{ normalId: 'ad-alpha', status: 'active' }], structure: { corporate: 'ad-child' } }
    useStore.setState({ normals: [person, alpha, beta, hidden, outsider], entities: state.entities.map((e: any) => e.id === role.entityId ? { ...e, marketingServices: true } : e),
      virtuals: [role, virtual], active: { kind: 'virtual', virtualId: role.id }, posts: [], messages: [],
      profiles: [{ id: 'ad-profile', entityId: role.entityId, name: 'QA', permissions: { 'tool.advertising': { create: true, display: true, change: true, delete: true } } }],
      contactRequests: ['ad-alpha', 'ad-beta', 'ad-hidden'].map((id, index) => ({ id: 'ad-contact-' + index, status: 'accepted', from: { kind: 'virtual', virtualId: role.id }, to: ref(id), createdAt: new Date().toISOString() })),
      groups: [{ id: 'ad-group', entityId: role.entityId, ownerVirtualId: role.id, name: 'Campaign group', explicitNormalIds: ['ad-alpha', 'ad-outside'], explicitMemberIds: [virtual.id] }],
      structures: [{ id: 'ad-node', entityId: role.entityId, kind: 'corporate', name: 'Root' }, { id: 'ad-child', entityId: role.entityId, kind: 'corporate', parentId: 'ad-node', name: 'Child' }],
    })
    ;(window as any).adRole = role
    ;(window as any).adInput = { type: 'advertising', title: 'QA campaign', to: [], groupIds: [], criteria: { ...emptyAdvertisingCriteria(), gender: ['any'], age: { mode: 'any', from: '', to: '' }, nationality1: ['any'], nationality2: ['any'], nationality3: ['any'], residenceCountry: ['any'], motherTongue: ['Arabic'] } }
    location.hash = '#/tools/advertising'
  })
  await expect(page.getByRole('heading', { name: 'Advertising', exact: true })).toBeVisible()
})

test('criteria combine OR alternatives and AND fields, nationality slots, age and privacy', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { matchesAdvertisingPerson: matches, validAdvertisingCriteria: valid, exclusiveAny } = await import('/src/lib/advertising.ts')
    const s = (window as any).adStore.getState(), p = s.normals.find((x: any) => x.id === 'ad-alpha'), now = new Date('2026-12-14T12:00:00')
    const c = { ...(window as any).adInput.criteria, gender: ['Male', 'Female'], age: { mode: 'range', from: '36', to: '36' }, nationality1: ['Germany', 'Egypt'], nationality2: ['France'], nationality3: ['India'], residenceCountry: ['Egypt'], motherTongue: ['English', 'Arabic'], cities: ['Missing', 'Cairo'], schools: ['Lotus'], universities: ['Cairo'], postgraduates: ['MBA'], phds: ['Design'], skills: ['Figma'], professions: ['Engineer'], titles: ['Lead'], industries: ['Tech'] }
    const check = (patch: any) => matches(p, { ...c, ...patch }, s, now)
    return { valid: valid(c), matches: check({}), misses: ['cities', 'schools', 'universities', 'postgraduates', 'phds', 'skills', 'professions', 'titles', 'industries'].map(k => check({ [k]: ['Missing'] })),
      slots: [check({ nationality1: ['France'] }), check({ nationality2: ['Egypt'] }), check({ nationality3: ['France'] })],
      age: [check({ age: { mode: 'range', from: '37', to: '40' } }), check({ age: { mode: 'range', from: '20', to: '35' } })],
      closed: ['personalInfo', 'education', 'career', 'languages'].map(key => matches({ ...p, privacy: { ...p.privacy, [key]: 'closed' } }, c, s, now)),
      invalid: [{ gender: [] }, { nationality1: ['any', 'Egypt'] }, { motherTongue: [] }, { age: { mode: 'range', from: '40', to: '20' } }].map(patch => valid({ ...c, ...patch })),
      any: [exclusiveAny(['Male'], ['Male', 'any']), exclusiveAny(['any'], ['any', 'Female'])] }
  })
  expect(result).toEqual({ valid: true, matches: true, misses: Array(9).fill(false), slots: [false, false, false], age: [false, false], closed: Array(4).fill(false), invalid: Array(4).fill(false), any: [['any'], ['Female']] })
})

test('Directory, groups and nodes dedupe and exclude blocked hosts; one host must satisfy all filters', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { advertisingRecipients } = await import('/src/lib/advertising.ts')
    const store = (window as any).adStore, input = (window as any).adInput, get = () => store.getState()
    const names = (i: any, s = get()) => advertisingRecipients(i, s).map((r: any) => r.kind === 'normal' ? r.normalId : r.virtualId).sort()
    const directory = names(input), group = names({ ...input, groupIds: ['ad-group', 'node:ad-child'], to: [{ kind: 'normal', normalId: 'ad-alpha' }] })
    const outside = names({ ...input, to: [{ kind: 'normal', normalId: 'ad-outside' }] }), forgedGroup = names({ ...input, groupIds: ['missing'] })
    store.setState({ virtuals: get().virtuals.map((v: any) => v.id === 'ad-target' ? { ...v, links: [{ normalId: 'ad-alpha', status: 'blocked' }] } : v) })
    const blocked = names(input)
    store.setState({ virtuals: get().virtuals.map((v: any) => v.id === 'ad-target' ? { ...v, links: [{ normalId: 'ad-alpha', status: 'active' }, { normalId: 'ad-beta', status: 'active' }] } : v) })
    const mixed = names({ ...input, criteria: { ...input.criteria, gender: ['Male'], motherTongue: ['Arabic'] } })
    return { directory, group, outside, forgedGroup, blocked, mixed }
  })
  expect(result).toEqual({ directory: ['ad-alpha', 'ad-target'], group: ['ad-alpha', 'ad-outside', 'ad-target'], outside: [], forgedGroup: [], blocked: ['ad-alpha'], mixed: [] })
})

test('Send validates permissions and audience again, snapshots recipients and saves durably', async ({ page }) => {
  const result = await page.evaluate(() => {
    const store = (window as any).adStore, get = () => store.getState(), input = (window as any).adInput, role = (window as any).adRole
    const rejected = () => { try { get().sendAdvertising(input); return false } catch { return true } }
    store.setState({ active: { kind: 'normal', normalId: 'n_hossam' } }); const personal = rejected()
    store.setState({ active: { kind: 'virtual', virtualId: role.id }, entities: get().entities.map((e: any) => ({ ...e, marketingServices: false })) }); const marketing = rejected()
    store.setState({ entities: get().entities.map((e: any) => ({ ...e, marketingServices: true })), virtuals: get().virtuals.map((v: any) => v.id === role.id ? { ...v, links: [{ normalId: 'n_hossam', status: 'blocked' }] } : v) }); const blocked = rejected()
    store.setState({ virtuals: get().virtuals.map((v: any) => v.id === role.id ? role : v) })
    const id = get().sendAdvertising({ ...input, type: 'publishing' }), post = get().posts.find((p: any) => p.id === id)
    return { personal, marketing, blocked, count: get().posts.length, post, roleId: role.id }
  })
  expect(result.personal && result.marketing && result.blocked).toBe(true)
  expect(result.count).toBe(1); expect(result.post.audience.sort()).toEqual(['n:ad-alpha', 'v:ad-target'])
  expect(result.post.savedBy).toEqual(['v:' + result.roleId]); expect(result.post.advertising.type).toBe('publishing')
  await page.reload()
  // Persistence keys are selected by the running edition; inspect the stored snapshots.
  const persisted = await page.evaluate(() => Object.values(localStorage).some(value => typeof value === 'string' && value.includes('QA campaign') && value.includes('ad-alpha')))
  expect(persisted).toBe(true)
})

async function fillAudience(page: Page) {
  await page.getByRole('textbox', { name: 'Title · Required', exact: true }).fill('UI campaign')
  for (const label of ['Gender', 'Nationality 1', 'Nationality 2', 'Nationality 3', 'Residence country']) {
    await page.getByRole('button', { name: label, exact: true }).click()
    await page.getByRole('group', { name: label, exact: true }).getByRole('checkbox', { name: 'Any', exact: true }).check()
    await page.getByRole('button', { name: label, exact: true }).click()
  }
  await page.getByRole('combobox', { name: 'Age · Required', exact: true }).selectOption('any')
  await page.getByRole('button', { name: 'Mother tongue', exact: true }).click()
  await page.getByRole('checkbox', { name: 'Arabic', exact: true }).check()
  await page.getByRole('button', { name: 'Mother tongue', exact: true }).click()
}

test('requirement 18: Any defaults include private or missing languages without using their data', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { emptyAdvertisingCriteria, validAdvertisingCriteria, matchesAdvertisingPerson, advertisingRecipients } = await import('/src/lib/advertising.ts')
    const state = (window as any).adStore.getState(), criteria = emptyAdvertisingCriteria()
    const person = state.normals.find((item: any) => item.id === 'ad-alpha')
    const privatePerson = { ...person, privacy: { ...person.privacy, languages: 'closed' } }
    const unreadable = { ...privatePerson, get motherTongue() { throw new Error('Private language must not be read for Any') } }
    const defaults = structuredClone([criteria.gender, criteria.age.mode, criteria.nationality1, criteria.nationality2, criteria.nationality3, criteria.residenceCountry, criteria.motherTongue])
    const missing = matchesAdvertisingPerson({ ...person, motherTongue: undefined }, criteria, state)
    const privateAny = matchesAdvertisingPerson(unreadable, criteria, state)
    const specific = ['Arabic', 'English'].map(language => matchesAdvertisingPerson(person, { ...criteria, motherTongue: [language] }, state))
    const privateSpecific = matchesAdvertisingPerson(unreadable, { ...criteria, motherTongue: ['Arabic'] }, state)
    const invalid = [[], ['any', 'Arabic'], ['any', 'any'], ['not-a-language']].map(motherTongue => validAdvertisingCriteria({ ...criteria, motherTongue }))
    const recipients = advertisingRecipients({ ...(window as any).adInput, criteria }, state).map((ref: any) => ref.kind === 'normal' ? ref.normalId : ref.virtualId).sort()
    criteria.gender.push('Female')
    return { defaults, valid: validAdvertisingCriteria(emptyAdvertisingCriteria()), missing, privateAny, specific, privateSpecific, invalid, recipients, fresh: emptyAdvertisingCriteria().gender }
  })
  expect(result.defaults).toEqual([['any'], 'any', ['any'], ['any'], ['any'], ['any'], ['any']])
  expect(result).toMatchObject({ valid: true, missing: true, privateAny: true, specific: [true, false], privateSpecific: false, invalid: [false, false, false, false], recipients: ['ad-alpha', 'ad-beta', 'ad-hidden', 'ad-target'], fresh: ['any'] })
})

test('requirement 18: mobile audience defaults, Any exclusivity, send and account reset work together', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  const choiceLabels = ['Gender', 'Nationality 1', 'Nationality 2', 'Nationality 3', 'Residence country', 'Mother tongue']
  const expectDefaults = async () => {
    for (const name of choiceLabels) await expect(page.getByRole('button', { name, exact: true })).toContainText('Any')
    await expect(page.getByRole('combobox', { name: 'Age · Required', exact: true })).toHaveValue('any')
  }
  await expectDefaults()
  await expect(page.getByText('4 matching accounts', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Mother tongue', exact: true }).click()
  const languages = page.getByRole('group', { name: 'Mother tongue', exact: true })
  await expect(languages.getByRole('checkbox', { name: 'Any', exact: true })).toBeChecked()
  await languages.getByRole('checkbox', { name: 'Arabic', exact: true }).check()
  await expect(languages.getByRole('checkbox', { name: 'Any', exact: true })).not.toBeChecked()
  await expect(page.getByText('2 matching accounts', { exact: true })).toBeVisible()
  await languages.getByRole('checkbox', { name: 'Any', exact: true }).check()
  await expect(languages.getByRole('checkbox', { name: 'Arabic', exact: true })).not.toBeChecked()
  await page.getByRole('button', { name: 'Mother tongue', exact: true }).click()
  await page.getByRole('textbox', { name: 'Title · Required', exact: true }).fill('An open audience')
  await page.getByRole('button', { name: 'Send post', exact: true }).click()
  await expect(page.getByText('Post sent and saved', { exact: true })).toBeVisible()
  const post = await page.evaluate(() => (window as any).adStore.getState().posts[0])
  expect(post.audience.sort()).toEqual(['n:ad-alpha', 'n:ad-beta', 'n:ad-hidden', 'v:ad-target'])
  expect(post.savedBy).toHaveLength(1)
  await expectDefaults()
  await expect(page.getByRole('textbox', { name: 'Title · Required', exact: true })).toHaveValue('')
  await page.getByRole('button', { name: 'Mother tongue', exact: true }).click()
  await languages.getByRole('checkbox', { name: 'Arabic', exact: true }).check()
  await page.evaluate(() => (window as any).adStore.setState({ active: { kind: 'normal', normalId: 'n_hossam' } }))
  await expect(page.getByText('Advertising is not available for this account', { exact: true })).toBeVisible()
  await page.evaluate(() => (window as any).adStore.setState({ active: { kind: 'virtual', virtualId: (window as any).adRole.id } }))
  await expectDefaults()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('mobile composer validates upload failures, retains draft, then sends a durable image post', async ({ page, browserName }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await fillAudience(page)
  await expect(page.getByText('2 matching accounts', { exact: true })).toBeVisible()
  await page.screenshot({ path: '/tmp/idgate-concept16-advertising-en-' + browserName + '.png', fullPage: true })
  await page.getByLabel('Upload file', { exact: true }).setInputFiles({ name: 'sample.png', mimeType: 'image/png', buffer: png })
  await expect(page.getByAltText('Attachment preview')).toBeVisible()
  await page.getByRole('button', { name: 'Send post', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Your draft is still here')
  await expect(page.getByRole('textbox', { name: 'Title · Required', exact: true })).toHaveValue('UI campaign')
  expect(await page.evaluate(() => (window as any).adStore.getState().posts.length)).toBe(0)
  const mediaId = 'b'.repeat(48)
  await page.route('**/api/media', route => route.fulfill({ status: 201, json: { id: mediaId, url: '/api/media?id=' + mediaId, kind: 'image', type: 'image/png', size: png.length, name: 'sample.png' } }))
  await page.getByRole('button', { name: 'Send post', exact: true }).click()
  await expect(page.getByText('Post sent and saved', { exact: true })).toBeVisible()
  const post = await page.evaluate(() => (window as any).adStore.getState().posts[0])
  expect(post.advertising.media.url).toBe('/api/media?id=' + mediaId)
  await page.getByRole('button', { name: 'Open Post Store', exact: true }).click()
  await expect(page.getByAltText('UI campaign', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('account switch while upload is pending cannot send from the new identity', async ({ page }) => {
  await fillAudience(page)
  let release: (() => void) | undefined
  await page.route('**/api/media', async route => { await new Promise<void>(resolve => { release = resolve }); await route.fulfill({ status: 201, json: { id: 'b'.repeat(48), url: '/api/media?id=' + 'b'.repeat(48), kind: 'image', type: 'image/png', size: png.length, name: 'sample.png' } }).catch(() => {}) })
  await page.getByLabel('Upload file').setInputFiles({ name: 'sample.png', mimeType: 'image/png', buffer: png })
  await expect(page.getByAltText('Attachment preview')).toBeVisible()
  await page.getByRole('button', { name: 'Send post', exact: true }).click()
  await expect.poll(() => !!release).toBe(true)
  await page.evaluate(() => (window as any).adStore.setState({ active: { kind: 'normal', normalId: 'n_hossam' } }))
  release?.()
  await expect(page.getByText('Advertising is not available for this account', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => (window as any).adStore.getState().posts.length)).toBe(0)
})

test('Arabic dark composer at 320px has every field without horizontal scrolling', async ({ page, browserName }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.evaluate(async () => { const { useI18n } = await import(performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/i18n/index.ts')).at(-1) ?? '/src/i18n/index.ts'); useI18n.getState().setLang('ar'); document.documentElement.classList.add('dark') })
  await page.locator('summary').filter({ hasText: 'التعليم والبيانات المهنية' }).click()
  await expect(page.getByLabel('الدكتوراه', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'الجنسية 1', exact: true }).click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await expect(page.getByRole('button', { name: 'إرسال المنشور', exact: true })).toBeDisabled()
  await page.screenshot({ path: '/tmp/idgate-concept16-advertising-ar-' + browserName + '.png', fullPage: true })
})

test('oversized and malformed attachments are rejected before uploading or posting', async ({ page }) => {
  let uploads = 0
  await page.route('**/api/media', route => { uploads++; return route.fulfill({ status: 503, json: {} }) })
  await page.getByLabel('Upload file').setInputFiles({ name: 'large.png', mimeType: 'image/png', buffer: Buffer.alloc(3 * 1024 * 1024 + 1) })
  await expect(page.getByRole('alert')).toContainText('Choose a file up to 3 MB')
  await page.getByLabel('Upload file').setInputFiles({ name: 'broken.mp4', mimeType: 'video/mp4', buffer: Buffer.from('not a video') })
  await expect(page.getByRole('alert')).toContainText('Choose a valid JPG')
  expect(uploads).toBe(0)
  expect(await page.evaluate(() => (window as any).adStore.getState().posts.length)).toBe(0)
})
