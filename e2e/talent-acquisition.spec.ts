import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

async function installCandidates(page: Page) {
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor()
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/store/index.ts')).at(-1) ?? '/src/store/index.ts'
    const { useStore } = await import(url)
    ;(window as any).talentStore = useStore
    useStore.getState().signIn('n_hossam')
    const state = useStore.getState()
    const owner = state.normals.find((person: any) => person.id === 'n_hossam')
    const publicPrivacy = { personalInfo: 'public', contactsInfo: 'public', education: 'public', career: 'public', languages: 'public' }
    const alpha = { ...owner, id: 'qa-alpha', firstName: 'Amina', middleName: 'Nadia', surname: 'Alpha', fullName: 'Amina Nadia Alpha', searchName: 'Amina QA', gender: 'Female', dateOfBirth: '1990-04-05', nationalities: ['Egypt', 'France'], residenceCountry: 'Egypt', city: 'Cairo', address1: '12 Lotus Street', nationalId: 'QA-ID-123', passports: ['QA-PASSPORT-123'], drivingLicense: 'QA-LICENSE-123', internalCode: 'Amina.Alpha@IDGate.201234', motherTongue: 'Arabic', languages: [{ language: 'Arabic', level: 'Fluent' }, { language: 'English', level: 'Fluent' }, { language: 'French', level: 'Average' }], contacts: { mobile: '+20 101 234 5678', email: 'amina@example.test', landline: '20212345678', linkedIn: 'https://linkedin.example/amina', whatsApp: '201012345678' }, education: { school: 'Lotus School', university: 'Cairo University', postgraduate: 'MBA Strategy', phd: 'Applied Design' }, career: { title: 'Product Lead', profession: 'Engineer', field: 'Software', industry: 'Technology', specialtiesSkills: 'React, Figma', trainingCertifications: 'PMP, Scrum Master', targetJob: 'Engineering Director', history: 'Ten years in product', projectExperience: 'Mobile platform' }, privacy: publicPrivacy }
    const beta = { ...alpha, id: 'qa-beta', firstName: 'Ben', middleName: 'Sam', surname: 'Beta', fullName: 'Ben Sam Beta', searchName: 'Ben QA', internalCode: 'Ben.Beta@IDGate.201235', city: 'Berlin', motherTongue: 'English', languages: [{ language: 'German', level: 'Fluent' }, { language: 'Hindi', level: 'Basic' }], contacts: { mobile: '+49 111 234 5678', email: 'ben@example.test' }, education: { school: 'Cedar School', university: 'Berlin University' }, career: { title: 'Data Scientist', profession: 'Analyst', industry: 'Finance' } }
    const hidden = { ...alpha, id: 'qa-hidden', fullName: 'Hidden QA Account', privacy: { ...publicPrivacy, personalInfo: 'closed' } }
    const contact = { ...alpha, id: 'qa-contact', fullName: 'Contact QA Account', privacy: Object.fromEntries(Object.keys(publicPrivacy).map(key => [key, 'contacts'])) }
    const entity = state.entities[0]
    const northstar = { ...entity, id: 'qa-northstar', commercialName: 'Northstar Labs' }
    const cedar = { ...entity, id: 'qa-cedar', commercialName: 'Cedar Studio' }
    const role = state.virtuals[0]
    const makeRole = (id: string, normalId: string, entityId: string, positionName: string, status = 'active') => ({ ...role, id, entityId, positionName, linkedNormalId: normalId, status, displayHistory: true, connectedAt: '2020-01-01', links: [{ normalId, status, connectedAt: '2020-01-01', disconnectedAt: status === 'active' ? undefined : '2024-01-01' }] })
    useStore.setState({ normals: [owner, alpha, beta, hidden, contact], entities: [...state.entities, northstar, cedar], contactRequests: [], virtuals: [...state.virtuals, makeRole('qa-current', alpha.id, northstar.id, 'Engineering Manager'), makeRole('qa-former', alpha.id, cedar.id, 'Designer', 'unlinked'), makeRole('qa-beta-role', beta.id, cedar.id, 'Engineering Manager')], messages: [] })
    location.hash = '#/tools/talent'
  })
  await expect(page.getByRole('heading', { name: 'Talent Acquisition', exact: true })).toBeVisible()
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', route => route.fulfill({ status: 404, json: { isolated: true } }))
  await page.route('**/api/state**', route => route.fulfill({ status: 404, json: {} }))
  await page.route('**/api/egypt-news**', route => route.fulfill({ json: { items: [] } }))
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await installCandidates(page)
})

test('talent matcher: every filter participates, OR alternatives and AND criteria', async ({ page }) => {
  const outcome = await page.evaluate(async () => {
    const { emptyTalentCriteria, matchesTalent, validTalentAge } = await import('/src/lib/talentSearch.ts')
    const context = (window as any).talentStore.getState()
    const person = context.normals.find((item: any) => item.id === 'qa-alpha')
    const now = new Date('2026-12-11T12:00:00')
    const criteria = { ...emptyTalentCriteria(), firstName: 'Amina', middleName: 'Nadia', surname: 'Alpha', gender: 'Female', ageFrom: '36', ageTo: '36', nationality: 'France', residence: 'Egypt', city: 'Cairo', title: 'Product', profession: 'Engineer', industry: 'Tech', skills: 'Figma', motherTongues: ['English', 'Arabic'], language1: ['German', 'English'], language1Level: 'Fluent', language2: ['Hindi', 'French'], language2Level: 'Average', internalCodes: ['unknown', 'AMINA.ALPHA@IDGATE.201234'], mobiles: ['999', '+201012345678'], emails: ['no@example.test', 'AMINA@EXAMPLE.TEST'], schools: ['Missing', 'Lotus'], universities: ['Missing', 'Cairo'], postgraduates: ['Missing', 'MBA'], phds: ['Missing', 'Design'], certifications: ['Missing', 'PMP'], targetJobs: ['Missing', 'Director'], positions: ['Missing', 'Engineering Manager'], organizations: ['Missing', 'Northstar'] }
    const check = (patch: any) => matchesTalent(person, { ...criteria, ...patch }, context, now)
    const textFields = ['firstName', 'middleName', 'surname', 'city', 'title', 'profession', 'industry', 'skills']
    const entryFields = ['internalCodes', 'mobiles', 'emails', 'schools', 'universities', 'postgraduates', 'phds', 'certifications', 'targetJobs', 'positions', 'organizations']
    return { full: check({}), textMiss: textFields.map(key => check({ [key]: 'NO SUCH VALUE' })), entriesMiss: entryFields.map(key => check({ [key]: ['NO SUCH VALUE'] })),
      choices: [check({ gender: 'Male' }), check({ nationality: 'USA' }), check({ residence: 'Germany' }), check({ motherTongues: ['Hindi'] }), check({ language1: ['French'] }), check({ language2: ['English'] }), check({ language2Level: 'Fluent' })],
      ages: [check({ ageFrom: '37', ageTo: '' }), check({ ageFrom: '', ageTo: '35' }), check({ ageFrom: '35', ageTo: '37' })],
      invalidAge: ['-1', '2.5', 'oops'].map(ageFrom => validTalentAge({ ageFrom, ageTo: '' })), reversedAge: validTalentAge({ ageFrom: '40', ageTo: '20' }),
      roles: [check({ organizations: ['Cedar'] }), check({ positions: ['Designer'], organizations: ['Cedar'] })],
      partialCodes: [check({ internalCodes: ['AMINA'] }), check({ emails: ['amina'] }), check({ mobiles: ['5678'] })],
    }
  })
  expect(outcome).toEqual({ full: true, textMiss: Array(8).fill(false), entriesMiss: Array(11).fill(false), choices: Array(7).fill(false), ages: [false, false, true], invalidAge: [false, false, false], reversedAge: false, roles: [false, true], partialCodes: [false, false, false] })
})

test('talent privacy: private fields cannot influence results and Directory scope follows the active identity', async ({ page }) => {
  const outcome = await page.evaluate(async () => {
    const { emptyTalentCriteria, matchesTalent, talentRoles } = await import('/src/lib/talentSearch.ts')
    const context = (window as any).talentStore.getState()
    const alpha = context.normals.find((item: any) => item.id === 'qa-alpha')
    const contact = context.normals.find((item: any) => item.id === 'qa-contact')
    const closed = { ...alpha, privacy: Object.fromEntries(Object.keys(alpha.privacy).map(key => [key, 'closed'])) }
    const privateSections = { ...closed, privacy: { ...closed.privacy, personalInfo: 'public' } }
    const patches = [{ mobiles: ['201012345678'] }, { emails: ['amina@example.test'] }, { motherTongues: ['Arabic'] }, { language1: ['English'] }, { language2: ['French'] }, { schools: ['Lotus'] }, { universities: ['Cairo'] }, { postgraduates: ['MBA'] }, { phds: ['Design'] }, { title: 'Product' }, { profession: 'Engineer' }, { industry: 'Tech' }, { skills: 'Figma' }, { certifications: ['PMP'] }, { targetJobs: ['Director'] }, { positions: ['Manager'] }, { organizations: ['Northstar'] }]
    const contactsContext = { ...context, contactRequests: [{ status: 'accepted', from: context.active, to: { kind: 'normal', normalId: contact.id } }] }
    const virtualContext = { ...contactsContext, active: { kind: 'virtual', virtualId: context.virtuals[0].id } }
    return { closed: matchesTalent(closed, emptyTalentCriteria(), context), publicNameOnly: matchesTalent(privateSections, emptyTalentCriteria(), context), sectionMisses: patches.map(patch => matchesTalent(privateSections, { ...emptyTalentCriteria(), ...patch }, context)),
      contacts: [matchesTalent(contact, emptyTalentCriteria(), context), matchesTalent(contact, emptyTalentCriteria(), contactsContext), matchesTalent(contact, emptyTalentCriteria(), virtualContext)],
      own: matchesTalent(closed, { ...emptyTalentCriteria(), emails: ['amina@example.test'] }, { ...context, normalId: alpha.id, active: { kind: 'normal', normalId: alpha.id } }),
      history: talentRoles(alpha, { ...context, virtuals: context.virtuals.map((role: any) => role.id === 'qa-former' ? { ...role, displayHistory: false } : role) }).map(role => role.virtual.id),
      trainingPrivacy: [matchesTalent({ ...alpha, privacy: { ...alpha.privacy, education: 'closed' } }, { ...emptyTalentCriteria(), certifications: ['PMP'] }, context), matchesTalent({ ...alpha, privacy: { ...alpha.privacy, career: 'closed' } }, { ...emptyTalentCriteria(), certifications: ['PMP'] }, context)],
    }
  })
  expect(outcome).toEqual({ closed: false, publicNameOnly: true, sectionMisses: Array(17).fill(false), contacts: [false, true, false], own: true, history: ['qa-current'], trainingPrivacy: [false, true] })
})

test('talent UI: multi-entry filters commit before Run and results retain applied criteria until Run', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator('summary').filter({ hasText: 'Account & contact details' }).click()
  await page.getByLabel('Email', { exact: true }).fill('unknown@example.test;amina@example.test')
  await page.getByRole('button', { name: 'Run', exact: true }).click()
  await expect(page.getByTestId('talent-result')).toHaveCount(1)
  await expect(page.getByTestId('talent-result')).toContainText('Amina Nadia Alpha')
  await page.getByLabel('First name', { exact: true }).fill('Ben')
  await expect(page.getByRole('status').filter({ hasText: 'Filters changed.' })).toBeVisible()
  await expect(page.getByTestId('talent-result')).toHaveCount(1)
  await page.getByRole('button', { name: 'Run', exact: true }).click()
  await expect(page.getByText('No matching accounts', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(page.getByTestId('talent-result')).toHaveCount(0)
  await expect(page.getByLabel('First name', { exact: true })).toHaveValue('')
  await page.locator('summary').filter({ hasText: 'Account & contact details' }).click()
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue('')
  await expect(page.getByRole('button', { name: 'Remove amina@example.test', exact: true })).toHaveCount(0)
  await page.locator('summary').filter({ hasText: 'Languages' }).click()
  await page.getByRole('button', { name: 'Mother tongue', exact: true }).click()
  await page.getByRole('checkbox', { name: 'Arabic', exact: true }).check()
  await page.getByRole('checkbox', { name: 'Hindi', exact: true }).check()
  await page.getByRole('button', { name: 'Language 1', exact: true }).click()
  await page.getByRole('checkbox', { name: 'English', exact: true }).check()
  await page.getByRole('combobox', { name: 'Language 1 fluency · Minimum', exact: true }).selectOption('Fluent')
  await page.getByRole('button', { name: 'Language 2', exact: true }).click()
  await page.getByRole('checkbox', { name: 'French', exact: true }).check()
  await page.getByRole('combobox', { name: 'Language 2 fluency · Minimum', exact: true }).selectOption('Average')
  for (const [label, value] of [['Internal code', 'Amina.Alpha@IDGate.201234'], ['Mobile', '201012345678'], ['Email', 'amina@example.test']] as const) {
    await page.getByLabel(label, { exact: true }).fill(value)
    await page.getByLabel(label, { exact: true }).press('Enter')
  }
  await page.locator('summary').filter({ hasText: 'Education' }).click()
  for (const [label, value] of [['School', 'Lotus'], ['University', 'Cairo'], ['Postgraduate', 'MBA'], ['PhD', 'Applied Design'], ['Training and certifications', 'Scrum']] as const) {
    await page.getByLabel(label, { exact: true }).fill(value)
    await page.getByLabel(label, { exact: true }).press('Enter')
  }
  await page.locator('summary').filter({ hasText: 'Career & virtual accounts' }).click()
  for (const [label, value] of [['Target job', 'Director'], ['Virtual accounts — position', 'Manager'], ['Virtual accounts — organization', 'Northstar']] as const) {
    await page.getByLabel(label, { exact: true }).fill(value)
    await page.getByLabel(label, { exact: true }).press('Enter')
  }
  await page.getByRole('button', { name: 'Run', exact: true }).click()
  await expect(page.getByTestId('talent-result')).toHaveCount(1)
})

test('talent profile opens by click, double click and keyboard; details remain read-only and privacy is live', async ({ page }) => {
  await page.getByLabel('First name', { exact: true }).fill('Amina')
  await page.getByRole('button', { name: 'Run', exact: true }).click()
  const result = page.getByTestId('talent-result')
  await expect(result).toHaveCount(1)
  await result.click()
  const dialog = page.getByRole('dialog', { name: 'Account master data' })
  await expect(dialog).toBeVisible()
  for (const value of ['amina@example.test', 'Lotus School', 'Cairo University', 'MBA Strategy', 'Applied Design', 'PMP, Scrum Master', 'Engineering Director', 'Northstar Labs', 'Cedar Studio']) await expect(dialog).toContainText(value)
  await expect(dialog.locator('input, select, textarea')).toHaveCount(0)
  await expect(dialog.getByRole('button', { name: /edit|save/i })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await result.dblclick({ position: { x: 12, y: 12 }, delay: 120 })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await result.focus()
  await result.press('Enter')
  await expect(dialog).toBeVisible()
  await page.evaluate(() => {
    const store = (window as any).talentStore
    store.setState({ normals: store.getState().normals.map((person: any) => person.id === 'qa-alpha' ? { ...person, privacy: { ...person.privacy, contactsInfo: 'closed', career: 'closed', education: 'closed', languages: 'closed' } } : person) })
  })
  for (const value of ['amina@example.test', 'Lotus School', 'Cairo University', 'PMP, Scrum Master', 'Northstar Labs', 'English']) await expect(dialog).not.toContainText(value)
  await expect(dialog.getByText('This section is private.', { exact: true })).toHaveCount(4)
  await page.evaluate(() => {
    const store = (window as any).talentStore
    store.setState({ normals: store.getState().normals.map((person: any) => person.id === 'qa-alpha' ? { ...person, privacy: { ...person.privacy, personalInfo: 'closed' } } : person) })
  })
  await expect(dialog).toHaveCount(0)
  await expect(result).toHaveCount(0)
})

test('talent profile excludes all delegation details and retains visible employment details', async ({ page }) => {
  await page.evaluate(() => {
    const store = (window as any).talentStore
    store.setState({ virtuals: store.getState().virtuals.map((role: any) => role.id === 'qa-current' ? { ...role, delegationDisplay: false, links: role.links.map((link: any) => ({ ...link, delegations: [{ subject: 'CONFIDENTIAL_PURCHASING_GRANT', limit: 'PRIVATE_APPROVAL_LIMIT', limitAmount: 999999 }] })) } : role.id === 'qa-former' ? { ...role, delegationDisplay: true, links: role.links.map((link: any) => ({ ...link, delegation: { subject: 'PUBLIC_LEGACY_GRANT', limit: 'PUBLIC_APPROVAL_LIMIT' }, delegations: undefined })) } : role) })
  })
  await page.getByLabel('First name', { exact: true }).fill('Amina')
  await page.getByRole('button', { name: 'Run', exact: true }).click()
  await page.getByTestId('talent-result').click()
  const dialog = page.getByRole('dialog', { name: 'Account master data' })
  for (const value of ['Northstar Labs', 'Engineering Manager', 'Cedar Studio', '2020', '2024']) await expect(dialog).toContainText(value)
  for (const value of ['CONFIDENTIAL_PURCHASING_GRANT', 'PRIVATE_APPROVAL_LIMIT', '999,999', 'PUBLIC_LEGACY_GRANT', 'PUBLIC_APPROVAL_LIMIT']) await expect(dialog).not.toContainText(value)
  await page.evaluate(() => {
    const store = (window as any).talentStore
    store.setState({ virtuals: store.getState().virtuals.map((role: any) => role.id === 'qa-current' ? { ...role, delegationDisplay: true } : role) })
  })
  await expect(dialog).not.toContainText('CONFIDENTIAL_PURCHASING_GRANT')
  await page.evaluate(() => {
    const store = (window as any).talentStore
    store.setState({ virtuals: store.getState().virtuals.map((role: any) => role.id === 'qa-current' ? { ...role, delegationDisplay: false } : role) })
  })
  await expect(dialog).not.toContainText('CONFIDENTIAL_PURCHASING_GRANT')
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await page.evaluate(() => (window as any).talentStore.getState().signIn('qa-alpha'))
  await page.getByLabel('First name', { exact: true }).fill('Amina')
  await page.getByRole('button', { name: 'Run', exact: true }).click()
  await page.getByTestId('talent-result').click()
  for (const value of ['Northstar Labs', 'Engineering Manager', 'Cedar Studio']) await expect(dialog).toContainText(value)
  for (const value of ['CONFIDENTIAL_PURCHASING_GRANT', 'PRIVATE_APPROVAL_LIMIT', '999,999', 'PUBLIC_LEGACY_GRANT', 'PUBLIC_APPROVAL_LIMIT']) await expect(dialog).not.toContainText(value)
})

test.describe('talent touch interaction', () => {
test.use({ hasTouch: true })
test('direct Run tap commits unfinished entry; account tap opens details; identity change clears results', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.locator('summary').filter({ hasText: 'Account & contact details' }).tap()
  await page.getByLabel('Email', { exact: true }).fill('amina@example.test')
  await page.getByRole('button', { name: 'Run', exact: true }).tap()
  await expect(page.getByTestId('talent-result')).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Remove amina@example.test', exact: true })).toHaveCount(1)
  await page.getByTestId('talent-result').tap()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.evaluate(() => {
    const store = (window as any).talentStore
    store.setState({ active: { kind: 'virtual', virtualId: store.getState().virtuals[0].id } })
  })
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByTestId('talent-result')).toHaveCount(0)
  await expect(page.getByLabel('First name', { exact: true })).toHaveValue('')
})
})

test('talent layout fits 320px in English, Arabic and dark mode with long chips and profile data', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  const checkOverflow = async () => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    const overflowing = await page.locator('main, main form, main details, [role=dialog]').evaluateAll(elements => elements.filter(element => element.scrollWidth > element.clientWidth + 2).map(element => ({ tag: element.tagName, width: element.clientWidth, scroll: element.scrollWidth })))
    expect(overflowing).toEqual([])
  }
  await page.locator('summary').filter({ hasText: 'Account & contact details' }).click()
  await page.getByLabel('Email', { exact: true }).fill('a'.repeat(100) + '@example.test')
  await page.getByLabel('Email', { exact: true }).press('Enter')
  await checkOverflow()
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/i18n/index.ts')).at(-1) ?? '/src/i18n/index.ts'
    const { useI18n } = await import(url)
    useI18n.getState().setLang('ar')
    const themeUrl = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/theme.ts')).at(-1) ?? '/src/theme.ts'
    const { useTheme } = await import(themeUrl)
    useTheme.getState().setTheme('dark')
  })
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page.locator('html')).toHaveClass(/dark/)
  await checkOverflow()
  await page.getByRole('button', { name: 'مسح', exact: true }).click()
  await page.getByLabel('الاسم الأول', { exact: true }).fill('Amina')
  await page.getByRole('button', { name: 'تشغيل', exact: true }).click()
  await page.getByTestId('talent-result').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await checkOverflow()
  await page.screenshot({ path: '/tmp/idgate-talent-320-ar-dark.png', fullPage: true })
  expect(errors).toEqual([])
})
