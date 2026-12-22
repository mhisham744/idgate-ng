import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { isolated: true } }))
  await page.route('**/api/presence**', route => route.fulfill({ json: { now: Date.now(), people: {} } }))
  await page.route('**/api/state**', route => route.fulfill({ status: 404, json: {} }))
  await page.route('**/api/egypt-news**', route => route.fulfill({ json: { items: [] } }))
  await page.goto('/', { waitUntil: 'domcontentloaded' })
})

test('vacancy search contract: every Job Details filter and multiple preferred selections contribute', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { EMPTY_VACANCY_SEARCH: empty, matchesVacancySearch: matches } = await import('/src/lib/vacancySearch.ts')
    const vacancy = {
      id: 'qa', entityId: 'qa-org', postedByVirtualId: 'qa-role', title: 'Senior Designer',
      description: 'Research customer workflows', createdAt: new Date().toISOString(), applicants: [],
      country: 'Egypt', city: 'Cairo', workingHours: 'full-time', workingLocation: 'remote',
      requiredQualification: 'BA Design', requiredSkills: 'Figma', mandatoryRequirements: 'Portfolio', keyResponsibilities: 'Prototype and test',
      prefGender: 'Female', prefNationalities: ['Egypt', 'France'], prefResidence: ['Egypt'],
    }
    const criteria = { ...empty, organization: 'design STUDIO', jobName: 'Designer', description: 'workflows', country: 'Egypt', city: 'Cairo',
      workingHours: 'full-time', workingLocation: 'remote', requiredQualification: 'Design', requiredSkills: 'Figma',
      mandatoryRequirements: 'Portfolio', keyResponsibilities: 'Prototype', gender: 'Female', nationalities: ['India', 'France'], residence: ['Germany', 'Egypt'] }
    return {
      fullMatch: matches(vacancy, criteria, 'The Design Studio'),
      eachTextMiss: ['organization', 'jobName', 'description', 'country', 'city', 'requiredQualification', 'requiredSkills', 'mandatoryRequirements', 'keyResponsibilities']
        .map(key => matches(vacancy, { ...criteria, [key]: 'does not exist' }, 'The Design Studio')),
      wrongHours: matches(vacancy, { ...criteria, workingHours: 'part-time' }, 'The Design Studio'),
      wrongLocation: matches(vacancy, { ...criteria, workingLocation: 'on-site' }, 'The Design Studio'),
      wrongGender: matches(vacancy, { ...criteria, gender: 'Male' }, 'The Design Studio'),
      wrongNationality: matches(vacancy, { ...criteria, nationalities: ['India'] }, 'The Design Studio'),
      wrongResidence: matches(vacancy, { ...criteria, residence: ['Germany'] }, 'The Design Studio'),
      unrestricted: matches({ ...vacancy, prefGender: undefined, prefNationalities: [], prefResidence: [] }, { ...criteria, gender: 'Male', nationalities: ['India'], residence: ['Germany'] }, 'The Design Studio'),
      legacyCity: matches({ ...vacancy, city: undefined, location: 'Cairo' }, { ...empty, city: 'cairo' }, 'The Design Studio'),
    }
  })
  expect(result.fullMatch).toBe(true)
  expect(result.eachTextMiss).toEqual(Array(9).fill(false))
  for (const key of ['wrongHours', 'wrongLocation', 'wrongGender', 'wrongNationality', 'wrongResidence'] as const) expect(result[key]).toBe(false)
  expect(result.unrestricted).toBe(true)
  expect(result.legacyCity).toBe(true)
})

test('vacancy search contract: exact age, inclusive ranges, language slots and minimum fluency', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { EMPTY_VACANCY_SEARCH: empty, matchesVacancySearch: matches, validVacancySearch: valid } = await import('/src/lib/vacancySearch.ts')
    const vacancy = { id: 'qa', entityId: 'org', postedByVirtualId: 'role', title: 'Designer', description: 'Role', createdAt: '', applicants: [],
      prefAgeFrom: 21, prefAgeTo: 35, prefMotherTongue: 'Arabic', prefLanguage1: 'English', prefLanguage1Level: 'Average', prefLanguage2: 'French', prefLanguage2Level: 'Basic' }
    const query = (patch: Record<string, unknown>) => matches(vacancy, { ...empty, ...patch }, '')
    return {
      exact: [query({ ageFrom: '20' }), query({ ageFrom: '21' }), query({ ageFrom: '35' }), query({ ageFrom: '36' })],
      ranges: [query({ ageFrom: '18', ageTo: '22' }), query({ ageFrom: '35', ageTo: '40' }), query({ ageFrom: '36', ageTo: '45' })],
      invalid: [valid({ ...empty, ageFrom: '-1' }), valid({ ...empty, ageFrom: '20.5' }), valid({ ...empty, ageFrom: '40', ageTo: '30' })],
      languages: [query({ motherTongue: 'French' }), query({ language1: 'French' }), query({ language1: 'English', language1Level: 'Basic' }), query({ language1: 'English', language1Level: 'Average' }), query({ language1: 'English', language1Level: 'Fluent', language2: 'French', language2Level: 'Basic' })],
      unrestricted: matches({ ...vacancy, prefMotherTongue: undefined, prefLanguage1: undefined, prefLanguage2: undefined }, { ...empty, motherTongue: 'Hindi', language1: 'German', language1Level: 'Basic' }, ''),
    }
  })
  expect(result).toEqual({ exact: [false, true, true, false], ranges: [true, true, false], invalid: [false, false, false], languages: [false, false, false, true, true], unrestricted: true })
})

test('vacancy search contract: visibility excludes drafts, closed and expired posts and respects the creator Directory', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { vacancyVisible } = await import('/src/lib/recruitment.ts')
    const base = { id: 'qa', entityId: 'org-a', postedByVirtualId: 'creator', title: 'Role', description: 'Details', applicants: [], createdAt: '', validUntil: '2099-12-31', status: 'open' }
    const context = {
      active: { kind: 'normal', normalId: 'viewer' }, normalId: 'viewer', normals: [{ id: 'viewer' }],
      virtuals: [{ id: 'creator', status: 'active', entityId: 'org-a' }, { id: 'peer', status: 'active', entityId: 'org-b' }],
      entities: [{ id: 'org-a', communicationAreaId: 'shared' }, { id: 'org-b', communicationAreaId: 'shared' }], contactRequests: [],
    }
    const show = (patch: Record<string, unknown>, ctx = context) => vacancyVisible({ ...base, ...patch }, ctx)
    const accepted = { ...context, contactRequests: [{ status: 'accepted', from: { kind: 'virtual', virtualId: 'creator' }, to: context.active }] }
    return {
      public: show({ searchVisibility: 'public' }),
      terminal: [show({ status: 'draft' }), show({ status: 'closed' }), show({ validUntil: '2000-01-01' })],
      directory: [show({ searchVisibility: 'directory' }), show({ searchVisibility: 'directory' }, accepted)],
      closed: [show({ searchVisibility: 'closed' }, accepted), show({ searchVisibility: 'closed' }, { ...context, active: { kind: 'virtual', virtualId: 'creator' } })],
      sameArea: show({ searchVisibility: 'directory' }, { ...context, active: { kind: 'virtual', virtualId: 'peer' } }),
    }
  })
  expect(result).toEqual({ public: true, terminal: [false, false, false], directory: [false, true], closed: [false, true], sameArea: true })
})

for (const width of [390, 1440]) test(`Find Vacancy ${width === 390 ? 'mobile' : 'desktop'}: Run applies filters, Display reveals details, and Apply is individual and idempotent`, async ({ page }) => {
  await page.setViewportSize({ width, height: 844 })
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor()
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/store/index.ts')).at(-1) ?? '/src/store/index.ts'
    const { useStore } = await import(url)
    ;(window as any).vacancyFindStore = useStore
    useStore.getState().signIn('n_hossam')
    const state = useStore.getState()
    const role = state.virtuals.find((item: any) => item.status === 'active')
    const base = { id: 'qa-match', entityId: role.entityId, postedByVirtualId: role.id, title: 'QA Designer', description: 'Research customer workflows',
      createdAt: new Date().toISOString(), applicants: [], status: 'open', validUntil: '2099-12-31', searchVisibility: 'public',
      country: 'Egypt', city: 'Cairo', workingHours: 'full-time', workingLocation: 'remote', requiredQualification: 'BA Design', requiredSkills: 'Figma',
      mandatoryRequirements: 'Portfolio', keyResponsibilities: 'Prototype and test', whatWeOffer: 'Flexible hours', messageAddress: 'Creator@Design.Com.LLC',
      prefGender: 'Female', prefAgeFrom: 21, prefAgeTo: 35, prefNationalities: ['Egypt', 'France'], prefResidence: ['Egypt'], prefMotherTongue: 'Arabic',
      prefLanguage1: 'English', prefLanguage1Level: 'Average', prefLanguage2: 'French', prefLanguage2Level: 'Basic' }
    useStore.setState({ messages: [], entities: state.entities.map((entity: any) => entity.id === role.entityId ? { ...entity, commercialName: 'QA Design Studio' } : entity),
      vacancies: [base, { ...base, id: 'qa-other', title: 'QA Engineer', description: 'Build systems' }, { ...base, id: 'qa-expired', title: 'QA Expired', validUntil: '2000-01-01' }, { ...base, id: 'qa-draft', title: 'QA Draft', status: 'draft' }, { ...base, id: 'qa-closed', title: 'QA Closed', status: 'closed' }] })
    location.hash = '#/tools/vacancies/find'
  })
  await expect(page.locator('main')).toHaveAttribute('data-route', '/tools/vacancies/find')
  await expect(page.getByRole('heading', { name: 'Find Vacancy', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Create Vacancy', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Vacancy Log', exact: true })).toHaveCount(0)
  for (const [label, value] of [['Organization', 'Design Studio'], ['Job Name', 'Designer'], ['Job Description', 'workflows'], ['Country', 'Egypt'], ['City', 'Cairo'], ['Required Qualification', 'Design'], ['Required Skills', 'Figma'], ['Mandatory Requirements', 'Portfolio'], ['Key Responsibilities', 'Prototype']] as const) await page.getByLabel(label, { exact: true }).fill(value)
  await page.getByLabel('Working hours', { exact: true }).selectOption('full-time')
  await page.getByLabel('Working Location', { exact: true }).selectOption('remote')
  await page.getByLabel('Gender', { exact: true }).selectOption('Female')
  await page.getByLabel('Age from', { exact: true }).fill('25')
  await page.getByRole('button', { name: 'Nationality', exact: true }).click()
  await page.getByRole('checkbox', { name: 'French', exact: true }).check()
  await page.getByRole('button', { name: 'Residence Country', exact: true }).click()
  await page.getByRole('checkbox', { name: 'Egypt', exact: true }).check()
  await page.getByLabel('Mother Tongue', { exact: true }).selectOption('Arabic')
  await page.getByLabel('Language 1', { exact: true }).selectOption('English')
  await page.getByLabel('Language 1 · Fluency', { exact: true }).selectOption('Fluent')
  await page.getByLabel('Language 2', { exact: true }).selectOption('French')
  await page.getByLabel('Language 2 · Fluency', { exact: true }).selectOption('Basic')
  await page.getByRole('button', { name: 'Run', exact: true }).click()
  const results = page.getByRole('region', { name: 'Vacancy results', exact: true })
  await expect(results.getByRole('button')).toHaveCount(1)
  await page.getByLabel('Job Name', { exact: true }).fill('No matching role')
  await expect(results.getByRole('button', { name: 'Display QA Designer', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Run', exact: true }).click()
  await expect(results.getByText('No matching vacancies', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Clear', exact: true }).click()
  await page.getByRole('button', { name: 'Run', exact: true }).click()
  await expect(results.getByRole('button')).toHaveCount(2)
  await results.getByRole('button', { name: 'Display QA Designer', exact: true }).dblclick({ position: { x: 12, y: 12 }, delay: 120 })
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Flexible hours')
  await expect(dialog).toContainText('Creator@Design.Com.LLC')
  await expect(dialog).toContainText('French')
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  const resultButton = results.getByRole('button', { name: 'Display QA Designer', exact: true })
  await resultButton.focus()
  await resultButton.press('Enter')
  await expect(dialog).toContainText('Flexible hours')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await resultButton.click()
  await expect(dialog).toContainText('Creator@Design.Com.LLC')
  await dialog.getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(dialog.getByRole('button', { name: 'Applied', exact: true })).toBeDisabled()
  const applied = await page.evaluate(() => {
    const state = (window as any).vacancyFindStore.getState()
    return { applicants: state.vacancies.find((vacancy: any) => vacancy.id === 'qa-match').applicants, messages: state.messages.length }
  })
  expect(applied).toEqual({ applicants: ['n_hossam'], messages: 1 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 2)).toBe(true)
  expect(errors).toEqual([])
})

test('Find Vacancy narrow Arabic dark mode: criteria, long result content and details fit without sideways scrolling', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await page.evaluate(() => {
    localStorage.setItem('idgate.lang', JSON.stringify({ state: { lang: 'ar', ui: 'ar' }, version: 0 }))
    localStorage.setItem('idgate.theme', JSON.stringify({ state: { theme: 'dark' }, version: 0 }))
  })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/store/index.ts')).at(-1) ?? '/src/store/index.ts'
    const { useStore } = await import(url)
    useStore.getState().signIn('n_hossam')
    const state = useStore.getState()
    const role = state.virtuals.find((item: any) => item.status === 'active')
    const longText = 'VeryLongUnbrokenRecruitmentValue'.repeat(4)
    useStore.setState({
      entities: state.entities.map((entity: any) => entity.id === role.entityId ? { ...entity, commercialName: longText } : entity),
      vacancies: [{ id: 'qa-long', title: longText, description: longText, country: 'Egypt', city: longText, entityId: role.entityId,
        postedByVirtualId: role.id, createdAt: new Date().toISOString(), applicants: [], status: 'open', searchVisibility: 'public',
        requiredSkills: longText, messageAddress: longText + '@Example.Com.LLC', prefNationalities: ['Egypt', 'USA', 'France', 'Germany', 'India'] }],
    })
    location.hash = '#/tools/vacancies/find'
  })
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page.locator('html')).toHaveClass(/dark/)
  await expect(page.locator('main')).toHaveAttribute('data-route', '/tools/vacancies/find')
  const fits = async () => expect(await page.evaluate(() => [document.documentElement, ...document.querySelectorAll('main, form, .cw-page, [role=group], .ui-dialog-panel, .ui-dialog-body, [aria-label="نتائج الوظائف"]')]
    .filter(element => element.getClientRects().length && element.scrollWidth > element.clientWidth + 2)
    .map(element => ({ tag: element.tagName, className: element.className, width: element.clientWidth, scrollWidth: element.scrollWidth })))).toEqual([])
  await fits()
  await page.getByRole('button', { name: 'الجنسية', exact: true }).click()
  for (const option of await page.getByRole('checkbox').all()) await option.check()
  await fits()
  await page.getByRole('button', { name: 'تشغيل', exact: true }).click()
  const results = page.getByRole('region', { name: 'نتائج الوظائف', exact: true })
  await expect(results.getByRole('button')).toHaveCount(1)
  await fits()
  await results.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `/tmp/idgate-vacancy-find-320-ar-dark-${testInfo.project.name}.png`, fullPage: true })
  await results.getByRole('button').click()
  await expect(page.getByRole('dialog')).toContainText('@Example.Com.LLC')
  await fits()
  await page.screenshot({ path: `/tmp/idgate-vacancy-find-details-320-ar-dark-${testInfo.project.name}.png`, fullPage: true })
})
