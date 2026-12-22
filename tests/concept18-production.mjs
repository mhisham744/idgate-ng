// Compiled classic release / rollback checks. All APIs and fixture writes stay local.
// Release: TEST_BASE_URL=http://127.0.0.1:5188 node tests/concept18-production.mjs
// Rollback: TEST_ROLLBACK=true TEST_BASE_URL=http://127.0.0.1:5189 node tests/concept18-production.mjs
import { chromium, webkit, expect } from '@playwright/test'
import { build } from 'esbuild'
import { mkdir, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:5188'
const rollback = process.env.TEST_ROLLBACK === 'true'
const out = process.env.TEST_OUTPUT_DIR || '/tmp/idgate-concept18-compiled' + (rollback ? '-rollback' : '')
await mkdir(out, { recursive: true })
const bundled = await build({ entryPoints: ['src/data/seed.ts'], bundle: true, platform: 'node', format: 'esm', write: false, tsconfig: 'tsconfig.json', define: { 'import.meta.env': '{}' } })
await writeFile(out + '/seed.mjs', bundled.outputFiles[0].text)
const { buildSeed } = await import(pathToFileURL(out + '/seed.mjs').href)

function fixture() {
  const seed = buildSeed(), owner = { ...seed.normals.find(person => person.id === 'n_hossam'), vacancyNotification: false }
  const full = { create: true, change: true, display: true, delete: true }
  const privacy = { personalInfo: 'public', contactsInfo: 'public', education: 'public', career: 'public', languages: 'public' }
  const person = (id, firstName, mobile) => ({ ...owner, id, firstName, surname: 'Tester', fullName: firstName + ' Tester', searchName: firstName + ' Directory', internalCode: 'C18' + id.toUpperCase(), contacts: { ...owner.contacts, mobile }, privacy, followMe: true, vacancyNotification: false, motherTongue: 'Arabic' })
  const alpha = { ...person('release-alpha', 'Alpha', '+20 101 234 5678'), vacancyNotification: true }
  const beta = { ...person('release-beta', 'Beta', '+20 102 222 3344'), vacancyNotification: true, privacy: { ...privacy, languages: 'closed' } }
  const outside = { ...person('release-outside', 'Outside', '+20 109 999 8877'), vacancyNotification: true, motherTongue: 'English' }
  const formerAuthor = person('release-former-author', 'Former Author', '+20 108 111 2233')
  const currentAuthor = person('release-current-author', 'Current Author', '+20 108 444 5566')
  const org = { ...seed.entities.find(entity => entity.id === 'e_nestle'), commercialName: 'Release Organization', status: 'active', marketingServices: true, adminNormalId: owner.id, managingDirectorNormalId: owner.id }
  const template = seed.virtuals.find(role => role.entityId === org.id && role.positionName === 'CEO')
  const role = { ...template, id: 'release-sender', positionName: 'Release Manager', status: 'active', linkedNormalId: owner.id, links: [{ normalId: owner.id, status: 'active', connectedAt: '2020-01-01', validity: { open: true } }], duration: { open: true }, delegation: undefined, delegations: undefined, validity: { open: true }, profileIds: ['release-profile'], structure: {} }
  const grant = { subject: 'COMPILED_PRIVATE_GRANT', limit: 'COMPILED_PRIVATE_LIMIT', limitAmount: 999999, validity: { open: true }, authorizationsRequired: 4, remarks: 'COMPILED_PRIVATE_REMARKS' }
  const talentRole = { ...role, id: 'release-talent', positionName: 'Engineering Lead', linkedNormalId: alpha.id, delegationDisplay: true, displayHistory: true, links: [{ normalId: alpha.id, status: 'active', connectedAt: '2020-01-01', validity: { open: true }, delegations: [grant] }] }
  const emptyRole = { ...role, id: 'release-unlinked', positionName: 'Available Position', linkedNormalId: null, status: 'unlinked', links: [] }
  const from = { kind: 'virtual', virtualId: role.id }, ref = normalId => ({ kind: 'normal', normalId })
  const post = (id, authorId, createdAt) => ({ id, body: id, author: ref(authorId), category: 'friend', createdAt, reactionsBy: {}, comments: [], savedBy: [] })
  const started = '2026-12-01T12:00:00.000Z', ended = '2026-12-01T12:05:00.000Z'
  return { ...seed, normalId: owner.id, active: from, onboarded: true, normals: [owner, alpha, beta, outside, formerAuthor, currentAuthor], entities: [org], virtuals: [role, talentRole, emptyRole],
    profiles: [{ id: 'release-profile', entityId: org.id, name: 'Requirement 18 release fixture', permissions: Object.fromEntries(['tool.advertising', 'tool.talentAcquisition', 'tool.createVacancy', 'tool.contactRequest', 'admin.createLinkRequest', 'admin.createGroupVirtual', 'admin.group.edit', 'admin.group.display', 'msg.send', 'msg.reply'].map(key => [key, full])) }],
    contactRequests: [alpha, beta].map(person => ({ id: 'contact-' + person.id, from, to: ref(person.id), status: 'accepted', createdAt: started })),
    groups: [{ id: 'release-group', entityId: org.id, name: 'Preserved recipient group', ownerVirtualId: role.id, explicitNormalIds: [alpha.id, beta.id], explicitMemberIds: [role.id] }],
    follows: [{ id: 'current-follow', followerNormalId: owner.id, followeeNormalId: currentAuthor.id, createdAt: started }],
    followHistory: [{ id: 'completed-follow', followerNormalId: owner.id, followeeNormalId: formerAuthor.id, createdAt: started, endedAt: ended }],
    posts: [post('RETAINED_FOLLOW_DELIVERY', formerAuthor.id, '2026-12-01T12:03:00.000Z'), post('EXCLUDED_AFTER_UNFOLLOW', formerAuthor.id, ended), post('EXCLUDED_BEFORE_FOLLOW', currentAuthor.id, '2026-12-01T11:59:00.000Z'), post('CURRENT_FOLLOW_DELIVERY', currentAuthor.id, '2026-12-01T12:03:00.000Z')],
    messages: [{ id: 'retained-vacancy-bcc', threadId: 'retained-vacancy-thread', from, to: [], bcc: [ref(alpha.id), ref(beta.id)], subject: 'Preserved private vacancy message', body: 'One message retained for both BCC candidates.', createdAt: started, readBy: [], savedBy: [] }],
    notifications: [], linkRequests: [], credentials: [], tawkeels: [], delegationShares: [], idgatePasses: [], vacancies: [], structures: [],
    quickAccessByNormal: { [owner.id]: [] }, inboxScopeByNormal: { [owner.id]: 'active' }, newsFeedByNormal: { [owner.id]: { enabled: false, scope: 'all' } },
  }
}

const results = []
for (const [engine, launcher] of [['chromium', chromium], ['webkit', webkit]]) {
  if (process.env.TEST_ENGINE && process.env.TEST_ENGINE !== engine) continue
  const browser = await launcher.launch()
  try {
    for (const width of [1440, 320]) {
      const initial = fixture(), errors = [], apis = [], mobile = width === 320
      const context = await browser.newContext({ viewport: { width, height: mobile ? 780 : 1000 }, isMobile: mobile, hasTouch: mobile })
      await context.route('**/api/**', route => {
        const path = new URL(route.request().url()).pathname; apis.push(path)
        return route.fulfill({ status: path === '/api/state' ? 404 : 200, headers: { 'access-control-allow-origin': '*' }, json: path === '/api/presence' ? { now: Date.now(), people: {} } : path === '/api/egypt-news' ? { items: [] } : {} })
      })
      await context.addInitScript(state => { if (!localStorage.getItem('idgate.app')) localStorage.setItem('idgate.app', JSON.stringify({ state, version: 12 })) }, initial)
      const page = await context.newPage(); page.setDefaultTimeout(15_000)
      page.on('pageerror', error => errors.push(error.message))
      const go = async path => {
        if (page.url().startsWith(base)) await page.evaluate(path => { location.hash = '#' + path }, path)
        else await page.goto(base + '/#' + path, { waitUntil: 'commit' })
        await expect(page.locator('main')).toHaveAttribute('data-route', path.split('?')[0])
        await page.waitForLoadState('networkidle')
      }
      const reload = async () => {
        const route = new URL(page.url()).hash.slice(1).split('?')[0]
        await page.reload({ waitUntil: 'commit' })
        await expect(page.locator('main')).toHaveAttribute('data-route', route)
        await page.waitForLoadState('networkidle')
      }
      const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('idgate.app')).state)
      const patch = async value => {
        await page.evaluate(patch => { const saved = JSON.parse(localStorage.getItem('idgate.app')); localStorage.setItem('idgate.app', JSON.stringify({ ...saved, state: { ...saved.state, ...patch } })) }, value)
        await reload()
      }
      const fits = async () => expect(await page.evaluate(() => [document.documentElement, ...document.querySelectorAll('main, [role="dialog"]')].filter(element => element.getClientRects().length).every(element => element.scrollWidth <= element.clientWidth + 2))).toBe(true)
      const shot = name => page.screenshot({ path: out + '/' + engine + '-' + width + '-' + name + '.png', animations: 'disabled' })
      const close = async () => page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).first().click()
      let stage = 'navigation'
      try {
        await go('/home')
        const home = rollback ? 'Overview' : 'Home'
        await expect(page.locator('.classic-breadcrumb > strong')).toHaveText(home)
        if (mobile) {
          await expect(page.getByRole('navigation', { name: 'Mobile navigation' }).getByRole('link', { name: home, exact: true })).toBeVisible()
          await page.getByRole('button', { name: /^Open navigation/ }).click()
          await expect(page.getByRole('dialog').getByRole('link', { name: home, exact: true })).toBeVisible()
          await close()
        } else await expect(page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: home, exact: true })).toBeVisible()
        await fits(); await shot('navigation')

        stage = 'personal address'
        await go('/settings/personal')
        const address = page.getByTestId('personal-virtual-address')
        await expect(address).toContainText(rollback ? 'Virtual internal address' : 'Full address')
        await expect(address).toContainText('Hossam.Fouad,Release Manager@')
        if (!rollback) expect(await address.evaluate(element => element.previousElementSibling?.textContent)).toBe('Release Organization')
        await fits(); await shot('personal-address')

        stage = 'link search'
        await go('/settings/link-position')
        const linkResults = page.getByTestId('link-person-results')
        await expect(linkResults.getByRole('button')).toHaveCount(rollback ? initial.normals.length : 0)
        await page.getByRole('textbox', { name: 'Find person (name / internal code / mobile)' }).fill('1012345678')
        await expect(linkResults.getByRole('button')).toHaveCount(1)
        await expect(linkResults.getByRole('button', { name: /Alpha Tester/ })).toBeVisible()
        await fits(); await shot('link-search')

        stage = 'contact search'
        await go('/settings')
        await page.getByRole('button', { name: 'Contact Request', exact: true }).click()
        const contact = page.getByRole('dialog')
        if (rollback) expect(await contact.getByRole('button', { name: 'Send', exact: true }).count()).toBeGreaterThan(0)
        else await expect(contact.getByRole('button', { name: 'Send', exact: true })).toHaveCount(0)
        await contact.getByRole('textbox', { name: 'Find contact' }).fill('1099998877')
        await expect(contact.getByText('Outside Tester', { exact: true })).toBeVisible()
        await expect(contact.getByRole('button', { name: 'Send', exact: true })).toHaveCount(1)
        await fits(); await shot('contact-search'); await close()

        stage = 'group selection'
        await go('/settings/groups')
        await page.getByRole('button', { name: 'Create Group', exact: true }).click()
        const group = page.getByRole('dialog'), groupSearch = group.getByRole('combobox', { name: 'People (from your directory)' })
        if (rollback) {
          await expect(groupSearch).toHaveCount(0)
          for (const name of ['Alpha', 'Beta']) await expect(group.getByRole('button').filter({ has: page.getByText(name + ' Tester', { exact: true }) })).toBeVisible()
        } else {
          await groupSearch.focus(); await expect(group.getByRole('option')).toHaveCount(0)
          for (const name of ['Alpha', 'Beta']) { await groupSearch.fill(name); await group.getByRole('option', { name: new RegExp('C18RELEASE-' + name.toUpperCase()) }).click() }
          for (const name of ['Alpha', 'Beta']) await expect(group.getByRole('button', { name: 'Remove ' + name + ' Tester', exact: true })).toBeVisible()
          await groupSearch.clear(); await expect(group.getByRole('option')).toHaveCount(0)
        }
        await fits(); await shot('group-selection'); await close()

        stage = 'vacancy selection'
        await go('/tools/vacancies/create')
        const directorySearch = page.getByRole('combobox', { name: 'Directory alert', exact: true })
        if (rollback) {
          await expect(directorySearch).toHaveCount(0)
          await page.getByRole('button', { name: 'Directory alert', exact: true }).click()
          await expect(page.getByRole('group', { name: 'Directory alert', exact: true }).getByRole('checkbox', { name: 'C18RELEASE-ALPHA', exact: true })).toBeVisible()
          for (const name of ['Alpha', 'Beta']) await page.getByRole('group', { name: 'Directory alert', exact: true }).getByRole('checkbox', { name: 'C18RELEASE-' + name.toUpperCase(), exact: true }).check()
          await page.getByRole('button', { name: 'Directory alert', exact: true }).click()
        } else {
          await directorySearch.focus(); await expect(page.locator('.rp-option')).toHaveCount(0)
          for (const name of ['Alpha', 'Beta']) { await directorySearch.fill(name); await page.getByRole('option', { name: new RegExp('C18RELEASE-' + name.toUpperCase()) }).click() }
          for (const name of ['Alpha', 'Beta']) await expect(page.getByRole('button', { name: 'Remove ' + name + ' Tester', exact: true })).toBeVisible()
          await directorySearch.clear(); await expect(page.locator('.rp-option')).toHaveCount(0)
        }
        await fits(); await shot('vacancy-selection')

        stage = 'vacancy publication and BCC envelopes'
        const vacancyTitle = 'Compiled private vacancy ' + engine + ' ' + width
        const editor = page.getByTestId('vacancy-editor')
        const field = label => editor.locator('label').filter({ has: page.locator('span').filter({ hasText: new RegExp('^' + label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$') }) })
        for (const [label, value] of [['Job name', vacancyTitle], ['Job description', 'Research customer needs and improve workflows.'], ['Country', 'Egypt'], ['City', 'Cairo'], ['Validity (open until)', '2099-12-31']]) {
          await field(label).locator('input, textarea').fill(value)
        }
        for (const [label, value] of [['Working hours', 'full-time'], ['Working location', 'remote'], ['Mother tongue', 'Arabic'], ['Notification alert', 'yes']]) {
          await field(label).locator('select').selectOption(value)
        }
        await editor.getByRole('button', { name: 'Save & post', exact: true }).click()
        await expect(page.getByRole('status')).toContainText('Vacancy posted.')
        const publishedState = await read(), publishedVacancy = publishedState.vacancies.find(vacancy => vacancy.title === vacancyTitle)
        expect(publishedVacancy).toMatchObject({ status: 'open', postedByVirtualId: 'release-sender', notificationAlert: true, prefMotherTongue: 'Arabic' })
        const expectedCandidateIds = ['release-alpha', 'release-beta']
        expect(publishedVacancy.directoryAlerts.map(ref => ref.normalId).sort()).toEqual(expectedCandidateIds)
        const envelopes = publishedState.messages.filter(message => message.subject === 'Vacancy — ' + vacancyTitle)
        expect(envelopes).toHaveLength(rollback ? 2 : 1)
        expect(new Set(envelopes.map(message => message.id)).size).toBe(envelopes.length)
        expect(new Set(envelopes.map(message => message.threadId)).size).toBe(rollback ? 2 : 1)
        expect(envelopes.flatMap(message => message.bcc.map(ref => ref.normalId)).sort()).toEqual(expectedCandidateIds)
        for (const envelope of envelopes) {
          expect(envelope.from).toMatchObject(initial.active)
          expect(envelope.to).toEqual([])
          expect(envelope.cc ?? []).toEqual([])
          expect(envelope.bcc).toHaveLength(rollback ? 1 : 2)
          for (const value of ['Organization: Release Organization', 'Job name: ' + vacancyTitle, 'Job description: Research customer needs and improve workflows.', 'Country: Egypt', 'City: Cairo', 'Message address: ' + publishedVacancy.messageAddress]) expect(envelope.body).toContain(value)
        }
        await reload()
        expect((await read()).messages.filter(message => message.subject === 'Vacancy — ' + vacancyTitle)).toEqual(envelopes)
        await fits(); await shot('vacancy-published')

        stage = 'private candidate Reply and Reply all'
        const replyBodies = { 'release-alpha': 'Compiled private Alpha application details', 'release-beta': 'Compiled private Beta application details' }
        const switchCandidate = async id => {
          const state = await read()
          await patch({ normalId: id, active: { kind: 'normal', normalId: id }, inboxScopeByNormal: { ...state.inboxScopeByNormal, [id]: 'active' }, newsFeedByNormal: { ...state.newsFeedByNormal, [id]: { enabled: false, scope: 'all' } } })
          await go('/messages')
          await page.locator('.classic-mail-open').filter({ hasText: vacancyTitle }).click()
        }
        for (const [candidateId, replyAction] of [['release-alpha', 'Reply'], ['release-beta', 'Reply all']]) {
          const otherId = expectedCandidateIds.find(id => id !== candidateId), other = initial.normals.find(person => person.id === otherId)
          await switchCandidate(candidateId)
          const thread = page.locator('.classic-mail-thread-dialog')
          for (const value of [other.fullName, other.searchName, other.internalCode, replyBodies[otherId]]) await expect(thread).not.toContainText(value)
          await thread.getByRole('button', { name: replyAction, exact: true }).click()
          const composer = page.locator('.classic-mail-compose-dialog')
          await expect(composer).toContainText('1 recipient')
          for (const value of [other.fullName, other.searchName, other.internalCode]) await expect(composer).not.toContainText(value)
          await composer.locator('textarea').fill(replyBodies[candidateId])
          await fits(); await shot('vacancy-' + replyAction.toLowerCase().replaceAll(' ', '-'))
          await composer.getByRole('button', { name: 'Send', exact: true }).click()
          await expect(composer).toHaveCount(0)
          const replies = (await read()).messages.filter(message => message.body === replyBodies[candidateId])
          expect(replies).toHaveLength(1)
          expect(replies[0].from).toEqual({ kind: 'normal', normalId: candidateId })
          expect(replies[0].to).toHaveLength(1)
          expect(replies[0].to[0]).toMatchObject(initial.active)
          expect(replies[0].cc ?? []).toEqual([])
          expect(replies[0].bcc ?? []).toEqual([])
          expect(replies[0].threadId).toBe(envelopes.find(message => message.bcc.some(ref => ref.normalId === candidateId)).threadId)
        }
        // Even a shared original envelope must not reveal another candidate's reply.
        await switchCandidate('release-alpha')
        await expect(page.locator('.classic-mail-thread-dialog')).toContainText(replyBodies['release-alpha'])
        await expect(page.locator('.classic-mail-thread-dialog')).not.toContainText(replyBodies['release-beta'])
        await fits(); await shot('vacancy-private-thread')
        await patch({ normalId: initial.normalId, active: initial.active })

        stage = 'marketing defaults'
        await go('/tools/advertising')
        for (const name of ['Gender', 'Nationality 1', 'Nationality 2', 'Nationality 3', 'Residence country', 'Mother tongue']) await expect(page.getByRole('button', { name, exact: true })).toContainText(rollback ? 'Select…' : 'Any')
        await expect(page.getByRole('combobox', { name: 'Age · Required', exact: true })).toHaveValue(rollback ? '' : 'any')
        await page.getByRole('button', { name: 'Mother tongue', exact: true }).click()
        const languages = page.getByRole('group', { name: 'Mother tongue', exact: true })
        if (rollback) await expect(languages.getByRole('checkbox', { name: 'Any', exact: true })).toHaveCount(0)
        else await expect(languages.getByRole('checkbox', { name: 'Any', exact: true })).toBeChecked()
        await page.getByRole('button', { name: 'Mother tongue', exact: true }).click()
        if (!rollback) {
          await page.getByRole('textbox', { name: 'Title · Required', exact: true }).fill('Compiled open audience')
          await page.getByRole('button', { name: 'Send post', exact: true }).click()
          await expect(page.getByText('Post sent and saved', { exact: true })).toBeVisible()
          const campaign = (await read()).posts.find(post => post.advertising?.title === 'Compiled open audience')
          expect(campaign.audience).toEqual(expect.arrayContaining(['n:release-alpha', 'n:release-beta']))
          expect(campaign.savedBy).toEqual(['v:release-sender'])
          await expect(page.getByRole('button', { name: 'Mother tongue', exact: true })).toContainText('Any')
        }
        await fits(); await shot('marketing-defaults')

        stage = 'talent delegation privacy'
        await go('/tools/talent')
        await page.getByRole('textbox', { name: 'First name', exact: true }).fill('Alpha')
        await page.getByRole('button', { name: 'Run', exact: true }).click()
        await expect(page.getByTestId('talent-result')).toHaveCount(1)
        await page.getByTestId('talent-result').click()
        const talent = page.getByRole('dialog', { name: 'Account master data' })
        for (const value of ['Release Organization', 'Engineering Lead', '2020']) await expect(talent).toContainText(value)
        for (const value of ['COMPILED_PRIVATE_GRANT', 'COMPILED_PRIVATE_LIMIT', '999,999']) {
          if (rollback) await expect(talent).toContainText(value)
          else await expect(talent).not.toContainText(value)
        }
        await fits(); await shot('talent-profile'); await close()

        stage = 'follow history and retention'
        await patch({ active: { kind: 'normal', normalId: initial.normalId } })
        await go('/home')
        await expect(page.getByText('CURRENT_FOLLOW_DELIVERY', { exact: true })).toBeVisible()
        await expect(page.getByText('EXCLUDED_AFTER_UNFOLLOW', { exact: true })).toHaveCount(0)
        if (rollback) {
          await expect(page.getByText('RETAINED_FOLLOW_DELIVERY', { exact: true })).toHaveCount(0)
          await expect(page.getByText('EXCLUDED_BEFORE_FOLLOW', { exact: true })).toBeVisible()
        } else {
          await expect(page.getByText('RETAINED_FOLLOW_DELIVERY', { exact: true })).toBeVisible()
          await expect(page.getByText('EXCLUDED_BEFORE_FOLLOW', { exact: true })).toHaveCount(0)
        }
        await reload()
        await expect(page.getByText('CURRENT_FOLLOW_DELIVERY', { exact: true })).toBeVisible()
        const retained = await read()
        expect(retained.followHistory).toEqual(initial.followHistory)
        expect(retained.follows).toEqual(initial.follows)
        for (const message of initial.messages) expect(retained.messages.find(saved => saved.id === message.id)).toEqual(message)
        expect(retained.messages.filter(message => message.subject === 'Vacancy — ' + vacancyTitle && envelopes.some(original => original.id === message.id))).toHaveLength(envelopes.length)
        for (const body of Object.values(replyBodies)) expect(retained.messages.filter(message => message.body === body)).toHaveLength(1)
        expect(retained.groups).toEqual(initial.groups)
        for (const post of initial.posts) expect(retained.posts.find(saved => saved.id === post.id)).toEqual(post)
        expect(retained.virtuals.find(role => role.id === 'release-talent').links[0].delegations).toEqual(initial.virtuals.find(role => role.id === 'release-talent').links[0].delegations)
        await fits(); await shot('retained-feed')

        stage = 'Arabic dark mobile layout'
        await patch({ active: initial.active })
        await go('/settings')
        await page.locator('#pref-theme').selectOption('dark')
        await page.locator('#pref-lang').selectOption('ar')
        await go('/tools/advertising')
        await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
        await expect(page.locator('html')).toHaveClass(/dark/)
        await expect(page.getByRole('button', { name: 'اللغة الأم', exact: true })).toContainText(rollback ? 'اختر…' : 'الكل')
        await fits(); await shot('arabic-dark')
        expect(errors).toEqual([])
        results.push({ engine, width, rollback, passed: true, interceptedRequests: apis.length, verified: ['navigation', 'address placement', 'query-only selections', 'authored vacancy BCC publication', 'private candidate Reply and Reply all', 'marketing defaults', 'talent grants', 'feed history', 'retained BCC and follow records', 'RTL dark layout'] })
        console.log('PASS compiled requirement18', rollback ? 'rollback' : 'release', engine, width)
      } catch (error) { await shot('failure-' + stage.replaceAll(' ', '-')).catch(() => {}); results.push({ engine, width, rollback, passed: false, stage, error: String(error), errors }); throw error }
      finally { await context.close(); await writeFile(out + '/results.json', JSON.stringify(results, null, 2)) }
    }
  } finally { await browser.close() }
}
