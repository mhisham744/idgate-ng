import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    return route.fulfill({ status: path === '/api/state' ? 404 : 200, json: path === '/api/presence' ? { now: Date.now(), people: {} } : path === '/api/egypt-news' ? { items: [] } : {} })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor()
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/store/index.ts')).at(-1) ?? '/src/store/index.ts'
    const { useStore } = await import(url)
    ;(window as any).vacancyAuthorStore = useStore
    useStore.getState().signIn('n_hossam')
    const creator = useStore.getState().virtuals.find((role: any) => role.entityId === 'e_nestle' && role.positionName === 'CEO')
    ;(window as any).vacancyCreator = creator
    ;(window as any).vacancyFields = {
      entityId: creator.entityId, title: 'Research Lead', description: 'Research customer needs', country: 'Egypt', city: 'Cairo',
      workingHours: 'full-time', workingLocation: 'remote', industry: 'Manufacturing', requiredQualification: 'Bachelor degree',
      requiredSkills: 'Interviewing', mandatoryRequirements: 'Portfolio', keyResponsibilities: 'Lead research', whatWeOffer: 'Flexible hours',
      validUntil: '2099-12-31', searchVisibility: 'public', status: 'draft', notificationAlert: false,
    }
    useStore.setState({ vacancies: [], messages: [], active: { kind: 'virtual', virtualId: creator.id } })
  })
})

test('publishing sends one complete BCC alert once, respects opt-ins and deduplicates Directory matches', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const store = (window as any).vacancyAuthorStore
    const creator = (window as any).vacancyCreator
    const get = () => store.getState()
    const matched = { kind: 'normal', normalId: 'n_mohamed' }
    const selected = { kind: 'normal', normalId: 'n_sara' }
    const optedOut = { kind: 'normal', normalId: 'n_hossam' }
    const outside = { kind: 'normal', normalId: 'qa-outsider' }
    const virtualRef = { kind: 'virtual', virtualId: 'qa-opted-in-role' }
    const blockedRef = { kind: 'virtual', virtualId: 'qa-blocked-role' }
    const staleRef = { kind: 'virtual', virtualId: 'qa-inactive-role' }
    const contact = (to: any, i: number) => ({ id: 'qa-' + i, status: 'accepted', from: { kind: 'virtual', virtualId: creator.id }, to, createdAt: new Date().toISOString() })
    store.setState({
      normals: [...get().normals.map((person: any) => ({ ...person, vacancyNotification: ['n_mohamed', 'n_sara'].includes(person.id), gender: person.id === 'n_mohamed' ? 'Female' : 'Male',
        dateOfBirth: '1995-01-01', nationalities: ['Egypt'], residenceCountry: 'Egypt', motherTongue: 'Arabic', languages: [{ language: 'English', level: 'Fluent' }, { language: 'French', level: 'Average' }] })),
        { ...get().normals[0], id: 'qa-outsider', gender: 'Male', vacancyNotification: true }],
      virtuals: [...get().virtuals,
        { ...creator, id: virtualRef.virtualId, linkedNormalId: 'n_sara', links: [{ normalId: 'n_sara', status: 'active' }] },
        { ...creator, id: blockedRef.virtualId, linkedNormalId: 'n_sara', links: [{ normalId: 'n_sara', status: 'blocked' }] },
        { ...creator, id: staleRef.virtualId, status: 'inactive', linkedNormalId: 'n_sara', links: [{ normalId: 'n_sara', status: 'active' }] }],
      contactRequests: [matched, selected, optedOut, virtualRef, blockedRef, staleRef].map(contact),
    })
    const id = get().postVacancy({ ...(window as any).vacancyFields, notificationAlert: true, prefGender: 'Female', prefAgeFrom: 20, prefAgeTo: 50,
      prefNationalities: ['Egypt'], prefResidence: ['Egypt'], prefMotherTongue: 'Arabic', prefLanguage1: 'English', prefLanguage1Level: 'Average',
      prefLanguage2: 'French', prefLanguage2Level: 'Basic', directoryAlerts: [matched, matched, selected, optedOut, outside, virtualRef, blockedRef, staleRef] })
    const draft = get().vacancies.find((v: any) => v.id === id)
    const silentDraft = get().messages.length === 0 && draft.status === 'draft'
    const posted = get().publishVacancy(id)
    const again = get().publishVacancy(id)
    const alerts = get().messages.map((message: any) => ({ to: message.to, cc: message.cc, bcc: message.bcc, from: message.from, body: message.body, thread: message.threadId }))
    const second = get().postVacancy({ ...(window as any).vacancyFields, title: 'Directory only', status: 'open', notificationAlert: false, directoryAlerts: [selected, optedOut] })
    const directoryOnly = get().messages.filter((message: any) => message.subject.endsWith('Directory only'))
    return { silentDraft, posted, again, address: draft.messageAddress, alerts, directoryOnly: directoryOnly.map((message: any) => message.bcc), secondStatus: get().vacancies.find((v: any) => v.id === second)?.status,
      canonicalSelections: draft.directoryAlerts, creatorId: creator.id }
  })
  expect(result.silentDraft).toBe(true)
  expect(result.posted).toBe(true)
  expect(result.again).toBe(false)
  expect(result.address).toBe('Hossam.Fouad,CEO@Nestle.Com.JSC')
  expect(result.alerts).toHaveLength(1)
  expect(new Set(result.alerts.map(alert => alert.thread)).size).toBe(1)
  expect(result.alerts.flatMap(alert => alert.bcc).map(ref => ref.kind === 'normal' ? ref.normalId : ref.virtualId).sort()).toEqual(['n_mohamed', 'n_sara', 'qa-opted-in-role'])
  for (const alert of result.alerts) {
    expect(alert.to).toHaveLength(0)
    expect(alert.cc).toBeUndefined(); expect(alert.bcc).toHaveLength(3)
    expect(alert.from.virtualId).toBe(result.creatorId)
    for (const part of ['Organization: Nestle', 'Job name: Research Lead', 'Job description: Research customer needs', 'Country: Egypt', 'City: Cairo',
      'Working hours: Full Time', 'Working location: Remote', 'Industry: Manufacturing', 'Required qualification: Bachelor degree',
      'Required skills: Interviewing', 'Mandatory requirements: Portfolio', 'Key responsibilities: Lead research', 'What we offer: Flexible hours', 'Message address: ' + result.address]) expect(alert.body).toContain(part)
  }
  expect(result.canonicalSelections).toHaveLength(5)
  expect(result.directoryOnly).toEqual([[{ kind: 'normal', normalId: 'n_sara' }]])
  expect(result.secondStatus).toBe('open')
})

for (const replyAction of ['Reply', 'Reply all']) test(`BCC vacancy ${replyAction} stays private between candidate and sender`, async ({ page }) => {
  const original = await page.evaluate(() => {
    const store = (window as any).vacancyAuthorStore
    const get = () => store.getState()
    const creator = (window as any).vacancyCreator
    const recipients = ['n_mohamed', 'n_sara'].map(normalId => ({ kind: 'normal', normalId }))
    store.setState({ normals: get().normals.map((person: any) => ({ ...person, vacancyNotification: recipients.some(ref => ref.normalId === person.id) })),
      contactRequests: recipients.map((to, index) => ({ id: 'private-contact-' + index, status: 'accepted',
        from: { kind: 'virtual', virtualId: creator.id }, to, createdAt: new Date().toISOString() })) })
    get().postVacancy({ ...(window as any).vacancyFields, title: 'QA private vacancy', status: 'open', directoryAlerts: recipients })
    const envelopes = get().messages.filter((message: any) => message.subject.endsWith('QA private vacancy'))
    get().signIn('n_mohamed')
    get().setActive({ kind: 'normal', normalId: 'n_mohamed' })
    location.hash = '#/messages'
    return { envelopes, creatorId: creator.id }
  })
  expect(original.envelopes).toHaveLength(1)
  await page.locator('.classic-mail-open').filter({ hasText: 'QA private vacancy' }).click()
  await expect(page.locator('.classic-mail-thread-dialog')).not.toContainText('Sara')
  await expect(page.locator('.classic-mail-thread-dialog').getByRole('button', { name: replyAction, exact: true })).toBeEnabled()
  await page.locator('.classic-mail-thread-dialog').getByRole('button', { name: replyAction, exact: true }).click()
  await expect(page.locator('.classic-mail-compose-dialog')).toContainText('1 recipient')
  await expect(page.locator('.classic-mail-compose-dialog')).not.toContainText('Sara')
  await page.locator('.classic-mail-compose-dialog textarea').fill('My private application details')
  await page.locator('.classic-mail-compose-dialog').getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.locator('.classic-mail-compose-dialog')).toHaveCount(0)
  const reply = await page.evaluate(() => {
    const store = (window as any).vacancyAuthorStore
    const message = store.getState().messages.find((item: any) => item.body === 'My private application details')
    store.getState().signIn('n_sara')
    store.getState().setActive({ kind: 'normal', normalId: 'n_sara' })
    return message
  })
  expect(reply.to).toEqual([{ kind: 'virtual', virtualId: original.creatorId }])
  expect(reply.cc ?? []).toEqual([])
  expect(reply.bcc ?? []).toEqual([])
  expect(reply.threadId).toBe(original.envelopes[0].threadId)
  // The shared original envelope must not expose another candidate's private reply.
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.locator('.classic-mail-open').filter({ hasText: 'QA private vacancy' }).click()
  await expect(page.locator('.classic-mail-thread-dialog')).not.toContainText('My private application details')
  await expect(page.locator('.classic-mail-thread-dialog')).not.toContainText('Mohamed.Hisham')
  await page.evaluate(async ({ creatorId, threadId }) => {
    const url = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/store/index.ts')).at(-1) ?? '/src/store/index.ts'
    const { useStore } = await import(url)
    const get = () => useStore.getState()
    get().signIn('n_hossam'); get().setActive({ kind: 'virtual', virtualId: creatorId })
    get().sendMessage({ to: [{ kind: 'normal', normalId: 'n_mohamed' }], subject: 'QA private vacancy', body: 'Private interview invitation', threadId })
    get().signIn('n_sara'); get().setActive({ kind: 'normal', normalId: 'n_sara' })
  }, { creatorId: original.creatorId, threadId: original.envelopes[0].threadId })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.locator('.classic-mail-open').filter({ hasText: 'QA private vacancy' }).click()
  await expect(page.locator('.classic-mail-thread-dialog')).not.toContainText('Private interview invitation')
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/store/index.ts')).at(-1) ?? '/src/store/index.ts'
    const { useStore } = await import(url)
    useStore.getState().signIn('n_mohamed'); useStore.getState().setActive({ kind: 'normal', normalId: 'n_mohamed' })
  })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.locator('.classic-mail-open').filter({ hasText: 'QA private vacancy' }).click()
  await expect(page.locator('.classic-mail-thread-dialog')).toContainText('Private interview invitation')
})

test('BCC publication rolls back completely on a failed save and retries once', async ({ page }) => {
  const result = await page.evaluate(() => {
    const store = (window as any).vacancyAuthorStore, get = () => store.getState()
    store.setState({ normals: get().normals.map((person: any) => ({ ...person, vacancyNotification: true })) })
    const id = get().postVacancy({ ...(window as any).vacancyFields, notificationAlert: true })
    const baseline = { vacancies: get().vacancies, messages: get().messages }
    const storage = store.persist.getOptions().storage
    store.persist.setOptions({ storage: { ...storage, setItem: () => { throw new Error('QA storage failure') } } })
    let rejected, intact
    try {
      rejected = get().publishVacancy(id) === false
      intact = JSON.stringify({ vacancies: get().vacancies, messages: get().messages }) === JSON.stringify(baseline)
    } finally { store.persist.setOptions({ storage }) }
    const retry = get().publishVacancy(id), duplicate = get().publishVacancy(id)
    return { rejected, intact, retry, duplicate, count: get().messages.length, recipients: get().messages[0].bcc.length }
  })
  expect(result).toMatchObject({ rejected: true, intact: true, retry: true, duplicate: false, count: 1 })
  expect(result.recipients).toBeGreaterThan(1)
})

test('candidate matching applies opt-in, inclusive ages, nationality, residence, mother tongue and each language level', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { candidateMatchesVacancy: matches } = await import('/src/lib/vacancyAuthoring.ts')
    const { ageFromDate } = await import('/src/lib/recruitment.ts')
    const person = { ...(window as any).vacancyAuthorStore.getState().normals[0], vacancyNotification: true, gender: 'Female', dateOfBirth: '1995-01-01', nationalities: ['Egypt'], residenceCountry: 'Egypt',
      motherTongue: 'Arabic', languages: [{ language: 'Arabic', level: 'Fluent' }, { language: 'English', level: 'Average' }, { language: 'French', level: 'Basic' }] }
    const age = ageFromDate(person.dateOfBirth)
    const vacancy = { ...(window as any).vacancyFields, prefGender: 'Female', prefAgeFrom: age, prefAgeTo: age, prefNationalities: ['India', 'Egypt'], prefResidence: ['Egypt'],
      prefMotherTongue: 'Arabic', prefLanguage1: 'English', prefLanguage1Level: 'Average', prefLanguage2: 'French', prefLanguage2Level: 'Basic' }
    return { match: matches(person, vacancy), noOptIn: matches({ ...person, vacancyNotification: false }, vacancy),
      misses: [{ gender: 'Male' }, { dateOfBirth: undefined }, { nationalities: ['India'] }, { residenceCountry: 'France' }, { motherTongue: 'Hindi' },
        { languages: [{ language: 'French', level: 'Fluent' }, { language: 'English', level: 'Fluent' }] },
        { languages: [{ language: 'English', level: 'Basic' }, { language: 'French', level: 'Basic' }] },
        { languages: [{ language: 'English', level: 'Average' }] }].map(patch => matches({ ...person, ...patch }, { ...vacancy, prefNationalities: ['Egypt'] })),
      tooYoung: matches(person, { ...vacancy, prefAgeFrom: age! + 1, prefAgeTo: 130 }), tooOld: matches(person, { ...vacancy, prefAgeFrom: 0, prefAgeTo: age! - 1 }),
      unqualifiedAllowed: matches({ ...person, languages: [], dateOfBirth: undefined }, (window as any).vacancyFields) }
  })
  expect(result).toEqual({ match: true, noOptIn: false, misses: Array(8).fill(false), tooYoung: false, tooOld: false, unqualifiedAllowed: true })
})

test('draft editing preserves identity and address and rejects invalid or unauthorized changes', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const store = (window as any).vacancyAuthorStore
    const get = () => store.getState()
    const creator = (window as any).vacancyCreator
    const fields = (window as any).vacancyFields
    const id = get().postVacancy({ ...fields, postedByVirtualId: 'injected', messageAddress: 'injected', applicants: ['n_sara'] })
    const original = get().vacancies[0]
    const edited = get().updateVacancy(id, { title: 'Updated title', id: 'injected', entityId: 'injected', createdAt: 'injected', postedByVirtualId: 'injected', messageAddress: 'injected', status: 'open', applicants: ['n_sara'], hires: ['injected'] })
    const current = get().vacancies[0]
    const identityPreserved = ['id', 'entityId', 'createdAt', 'postedByVirtualId', 'messageAddress', 'status', 'applicants', 'hires'].every(key => JSON.stringify(current[key]) === JSON.stringify(original[key]))
    const invalid = [{ title: '' }, { validUntil: '2099-02-30' }, { prefAgeFrom: 40, prefAgeTo: 30 }, { prefAgeFrom: -1 }, { prefAgeTo: 20.5 }, { prefResidence: ['Invalid'] }, { prefMotherTongue: 'Invalid' }, { prefLanguage1Level: 'Average' }]
      .map(patch => get().updateVacancy(id, patch))
    get().setActive({ kind: 'normal', normalId: 'n_hossam' })
    const personal = [!!get().postVacancy(fields), get().updateVacancy(id, { title: 'Rejected' }), get().publishVacancy(id)]
    const otherEntity = get().entities.find((entity: any) => entity.id !== creator.entityId)
    store.setState({ virtuals: [...get().virtuals, { ...creator, id: 'qa-other-org', entityId: otherEntity.id }] })
    get().setActive({ kind: 'virtual', virtualId: 'qa-other-org' })
    const otherOrg = [!!get().postVacancy(fields), get().updateVacancy(id, { title: 'Rejected' }), get().publishVacancy(id)]
    get().setActive({ kind: 'virtual', virtualId: creator.id })
    store.setState({ virtuals: get().virtuals.map((v: any) => v.id === creator.id ? { ...v, links: [{ normalId: 'n_hossam', status: 'blocked' }] } : v) })
    const blocked = [!!get().postVacancy(fields), get().updateVacancy(id, { title: 'Rejected' }), get().publishVacancy(id)]
    store.setState({ virtuals: get().virtuals.map((v: any) => v.id === creator.id ? creator : v) })
    const expiredId = get().postVacancy({ ...fields, validUntil: '2000-01-01' })
    const expiredPublish = get().publishVacancy(expiredId)
    const posted = get().publishVacancy(id)
    const postedEdit = get().updateVacancy(id, { title: 'Rejected' })
    return { edited, identityPreserved, title: current.title, invalid, personal, otherOrg, blocked, expiredPublish, posted, postedEdit, messages: get().messages.length }
  })
  expect(result).toEqual({ edited: true, identityPreserved: true, title: 'Updated title', invalid: Array(8).fill(false), personal: [false, false, false], otherOrg: [false, false, false], blocked: [false, false, false], expiredPublish: false, posted: true, postedEdit: false, messages: 0 })
})

test('applications reject drafts, expiry, hidden posts and virtual identities; public applications are individual and idempotent', async ({ page }) => {
  const result = await page.evaluate(() => {
    const store = (window as any).vacancyAuthorStore
    const get = () => store.getState()
    const base = { ...(window as any).vacancyFields, postedByVirtualId: (window as any).vacancyCreator.id, createdAt: new Date().toISOString(), applicants: [], status: 'open' }
    const cases = [{ id: 'draft', status: 'draft' }, { id: 'expired', validUntil: '2000-01-01' }, { id: 'closed', status: 'closed' }, { id: 'private', searchVisibility: 'closed' }, { id: 'directory', searchVisibility: 'directory' }, { id: 'public' }]
    store.setState({ vacancies: cases.map(patch => ({ ...base, ...patch })), contactRequests: [] })
    get().applyVacancy('public')
    const virtualBlocked = get().vacancies.every((vacancy: any) => vacancy.applicants.length === 0)
    get().setActive({ kind: 'normal', normalId: 'n_sara' })
    get().applyVacancy('public')
    const impersonationBlocked = get().vacancies.every((vacancy: any) => vacancy.applicants.length === 0)
    get().signIn('n_sara')
    for (const testCase of cases) { get().applyVacancy(testCase.id); get().applyVacancy(testCase.id) }
    return { virtualBlocked, impersonationBlocked, applicants: get().vacancies.map((vacancy: any) => [vacancy.id, vacancy.applicants]),
      messages: get().messages.map((message: any) => ({ to: message.to, from: message.from })) }
  })
  expect(result.virtualBlocked).toBe(true); expect(result.impersonationBlocked).toBe(true)
  expect(result.applicants).toEqual([['draft', []], ['expired', []], ['closed', []], ['private', []], ['directory', []], ['public', ['n_sara']]])
  expect(result.messages).toHaveLength(1)
  expect(result.messages[0].to).toHaveLength(1)
  expect(result.messages[0].from).toEqual({ kind: 'normal', normalId: 'n_sara' })
})

test('mobile Create saves all fields, Log edits the same draft and keeps full details and hiring accessible', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 320, height: 740 })
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.evaluate(() => {
    const store = (window as any).vacancyAuthorStore
    const get = () => store.getState()
    store.setState({ contactRequests: [{ id: 'qa-contact', status: 'accepted', from: { kind: 'virtual', virtualId: (window as any).vacancyCreator.id }, to: { kind: 'normal', normalId: 'n_mohamed' }, createdAt: new Date().toISOString() }], normals: get().normals.map((person: any) => ({ ...person, vacancyNotification: person.id === 'n_mohamed' })) })
    location.hash = '#/tools/vacancies/create'
  })
  await expect(page.getByRole('heading', { name: 'Create Vacancy', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Find Vacancy', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Vacancy Log', exact: true })).toHaveCount(0)
  await expect(page.getByLabel('Message address', { exact: true })).toHaveAttribute('readonly', '')
  const address = await page.getByLabel('Message address', { exact: true }).inputValue()
  expect(address).toBe('Hossam.Fouad,CEO@Nestle.Com.JSC')
  for (const [label, value] of [['Job name', 'Mobile research lead'], ['Job description', 'Research and improve workflows'], ['Country', 'Egypt'], ['City', 'Cairo'], ['Required qualification', 'BA Design'], ['Required skills', 'Research'], ['Mandatory requirements', 'Portfolio'], ['Key responsibilities', 'Manage research'], ['What we offer', 'Flexible hours'], ['Age from', '20'], ['Age to', '40'], ['Validity (open until)', '2099-12-31']] as const) {
    await page.locator('label').filter({ has: page.getByText(label, { exact: true }) }).locator('input, textarea').fill(value)
  }
  for (const [label, value] of [['Working hours', 'full-time'], ['Working location', 'remote'], ['Industry', 'Manufacturing'], ['Residence country', 'Egypt'], ['Mother tongue', 'Arabic'], ['Language 1', 'English'], ['Language 1 fluency', 'Average'], ['Language 2', 'French'], ['Language 2 fluency', 'Basic'], ['Notification alert', 'no']] as const) {
    const control = page.locator('label').filter({ has: page.locator('span').filter({ hasText: new RegExp('^' + label + '$') }) }).locator('select')
    await control.selectOption(value)
  }
  await page.getByRole('button', { name: 'Nationality', exact: true }).click()
  await page.getByRole('checkbox', { name: 'Egyptian', exact: true }).check()
  await page.getByRole('checkbox', { name: 'French', exact: true }).check()
  const selectedAddress = await page.evaluate(() => (window as any).vacancyAuthorStore.getState().normals.find((n: any) => n.id === 'n_mohamed').internalCode)
  await page.getByRole('combobox', { name: 'Directory alert', exact: true }).fill(selectedAddress)
  await page.locator('.rp-option').filter({ hasText: selectedAddress }).click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: testInfo.outputPath('create-vacancy-320.png'), fullPage: true })
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Vacancy saved')
  const draft = await page.evaluate(() => {
    const state = (window as any).vacancyAuthorStore.getState()
    return { ...state.vacancies[0], messages: state.messages.length }
  })
  expect(draft.messages).toBe(0)
  expect(draft.prefNationalities).toEqual(['Egypt', 'France'])
  expect(draft.prefResidence).toEqual(['Egypt'])
  expect([draft.prefMotherTongue, draft.prefLanguage1, draft.prefLanguage1Level, draft.prefLanguage2, draft.prefLanguage2Level]).toEqual(['Arabic', 'English', 'Average', 'French', 'Basic'])
  expect(draft.directoryAlerts).toEqual([{ kind: 'normal', normalId: 'n_mohamed' }])
  expect(draft.messageAddress).toBe(address)
  await page.evaluate(() => { location.hash = '#/notifications' })
  await page.getByRole('button', { name: 'Vacancy Log', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Vacancy Log', exact: true })).toBeVisible()
  await expect(page.getByTestId('vacancy-editor')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Create Vacancy', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Find Vacancy', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await page.getByLabel(/^Job name/).fill('Updated mobile vacancy')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Vacancy Log', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Updated mobile vacancy', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Display', exact: true }).click()
  const detail = page.getByRole('dialog')
  await expect(detail).toContainText(address)
  await expect(detail).toContainText('English · Average')
  await expect(detail).toContainText('French · Basic')
  await expect(detail).toContainText('Flexible hours')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Post', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Post', exact: true })).toHaveCount(0)
  const persisted = await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/src/store/index.ts')).at(-1) ?? '/src/store/index.ts'
    const { useStore } = await import(url)
    ;(window as any).vacancyAuthorStore = useStore
    const state = useStore.getState()
    const v = state.vacancies[0]
    useStore.setState({ vacancies: [{ ...v, applicants: ['n_sara'] }] })
    return { ...v, messageCount: state.messages.length }
  })
  expect(persisted.id).toBe(draft.id); expect(persisted.createdAt).toBe(draft.createdAt); expect(persisted.messageAddress).toBe(address)
  expect(persisted.messageCount).toBe(1)
  await page.getByRole('button', { name: 'Display', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Shortlist', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Hire', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Shortlist', exact: true }).click()
  await expect(detail).toContainText('Shortlisted')
  await page.screenshot({ path: testInfo.outputPath('vacancy-log-detail-320.png'), fullPage: true })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('button', { name: 'Hire', exact: true }).click()
  await expect(detail.getByText('Hired', { exact: true })).toBeVisible()
  const hired = await page.evaluate(() => {
    const state = (window as any).vacancyAuthorStore.getState()
    const record = state.vacancies[0].hires[0]
    const role = state.virtuals.find((v: any) => v.id === record.virtualId)
    const credential = state.credentials.find((c: any) => c.id === record.credentialId)
    return { count: state.vacancies[0].hires.length, normalId: record.normalId, linkedNormalId: role?.linkedNormalId,
      position: role?.positionName, credentialType: credential?.credType, holder: credential?.holder, sourceId: credential?.sourceId }
  })
  expect(hired).toEqual({ count: 1, normalId: 'n_sara', linkedNormalId: 'n_sara', position: 'Updated mobile vacancy', credentialType: 'employment', holder: { kind: 'normal', normalId: 'n_sara' }, sourceId: draft.id })
  await page.getByRole('button', { name: 'Close vacancy', exact: true }).click()
  await expect(detail.getByText('Closed', { exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.evaluate(() => { location.hash = '#/settings' })
  await page.locator('#pref-theme').selectOption('dark')
  await page.locator('#pref-lang').selectOption('ar')
  await page.evaluate(() => { location.hash = '#/tools/vacancies/create' })
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page.getByTestId('vacancy-editor')).toBeVisible()
  await page.getByRole('button', { name: 'الجنسية', exact: true }).click()
  await page.getByRole('checkbox', { name: 'مصري', exact: true }).check()
  await page.getByRole('checkbox', { name: 'هندي', exact: true }).check()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: testInfo.outputPath('create-vacancy-arabic-dark-320.png'), fullPage: true })
  expect(errors).toEqual([])
})
