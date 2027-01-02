// One check per feature, walked through as a person would. `it` throws when
// something isn't there in time; the runner also fails a check on page errors
// and on calls the stand-in has no answer for.
import { deepEqual, equal, ok } from 'node:assert/strict'
import { MEMBER } from './stand-in.mjs'

const COURSE = 'replication-consensus', PAGE = `/courses/${COURSE}`, TITLE = 'Replication & consensus'
const subscriber = { member: true, subscribed: true }
const taking = (n) => ({ ...subscriber, enrolled: { [COURSE]: n } })
const saving = { member: true, gates: { flag_course_bookmarking: true } }
const listed = { ...saving, saved: [COURSE], enrolled: { estimation: 2 } }
const several = [COURSE, 'storage-engines', 'tail-latency-queueing', 'estimation']
const at = (page, path) => page.waitForURL((url) => url.pathname + url.search === path)
const h1 = (page, name) => page.getByRole('heading', { level: 1, name }).waitFor()
const link = (page, name) => page.getByRole('main').getByRole('link', { name, exact: typeof name === 'string' }).first()
const button = (page, name) => page.getByRole('button', { name, exact: true })
const saveButton = (page, inactive = false) => page.locator(`#save-${COURSE}[aria-disabled=${inactive}]`)
/** The ids of the save buttons, in the list's order. */
const listedIds = (page) => page.locator('main li [id^=save-]').evaluateAll((all) => all.map((b) => b.id))
/** The columns of subjects with something in them, in the page's order: where each starts, and the ids of its save buttons. */
const columnsOf = (page) =>
  page.locator('main section').evaluateAll((all) =>
    [...new Set(all.map((s) => s.parentElement))].map((c) => ({ x: c.getBoundingClientRect().x, ids: [...c.querySelectorAll('[id^=save-]')].map((b) => b.id) })),
  )
/** What `columnsOf` should answer without some of the courses: all stay in their columns, and an emptied one gives its place to the next. */
const without = (columns, gone) =>
  columns
    .map((c) => c.ids.filter((id) => !gone.includes(id)))
    .filter((ids) => ids.length)
    .map((ids, n) => ({ x: columns[n].x, ids }))
/** Keeps calls to `url` waiting until the function it answers with is called. */
const hold = async (page, url) => {
  let release
  const held = new Promise((resolve) => (release = resolve))
  await page.route(url, (route) => held.then(() => route.fallback()))
  return release
}
const background = (page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor)

export const CHECKS = {
  async 'catalog: search and the two views'(open) {
    const { page } = await open('/catalog')
    await page.getByRole('searchbox').fill('estimation')
    await link(page, /Storage engines/).waitFor({ state: 'detached' })
    await link(page, /^Estimation/).waitFor()
    await button(page, 'Cards').click()
    await page.waitForURL(/view=cards/)
  },
  async 'catalog: a failed load can be tried again'(open) {
    const { page, state } = await open('/catalog', { fail: ['GET /v1/catalog'] })
    await button(page, 'Try again').waitFor()
    state.fail.length = 0
    await button(page, 'Try again').click()
    await link(page, /Storage engines/).waitFor()
  },
  async 'course: Back returns to the filtered catalog'(open) {
    const { page } = await open('/catalog?domain=dist&view=cards')
    await link(page, new RegExp(TITLE)).click()
    await h1(page, TITLE)
    await link(page, 'Back').click()
    await at(page, '/catalog?domain=dist&view=cards')
  },
  async 'course: the preview is for people who are not enrolled'(open) {
    const gates = { course_previews: true }, watch = 'Watch course preview'
    const { page } = await open(PAGE, { gates })
    await button(page, watch).click()
    await page.getByRole('dialog').waitFor()
    await button(page, 'Close preview').click()
    await page.getByRole('dialog').waitFor({ state: 'detached' })
    const { page: enrolled } = await open(PAGE, { ...taking(2), gates })
    await link(enrolled, 'Continue').waitFor()
    await enrolled.waitForTimeout(500) // long enough for the flag to arrive
    equal(await button(enrolled, watch).count(), 0)
  },
  async 'course: a subscriber starts it'(open) {
    const { page, state } = await open(PAGE, subscriber)
    await page.getByRole('main').getByRole('button', { name: /^Start/ }).first().click()
    await at(page, `${PAGE}/lessons/l1/1`)
    ok(state.done.has(COURSE))
  },
  async 'course: feedback is sent'(open) {
    const { page, state } = await open(PAGE, taking(2))
    await page.getByRole('main').getByRole('button', { name: /feedback/i }).last().click()
    await page.getByRole('radio', { name: '4 stars' }).click()
    await button(page, 'Send feedback').click()
    await page.getByRole('dialog').waitFor({ state: 'detached' })
    equal(state.feedback[COURSE].rating, 4)
  },
  async 'save: a paid course, by keyboard, and take it back'(open) {
    const { page, state } = await open(PAGE, saving)
    const focused = () => saveButton(page).evaluate((b) => b === document.activeElement)
    const release = await hold(page, '**/saved')
    await button(page, 'Save for later').and(saveButton(page)).focus()
    await page.keyboard.press('Space')
    await button(page, 'Saved').and(saveButton(page, true)).waitFor()
    await page.keyboard.press('Space') // one change at a time, so this does nothing
    deepEqual(state.saved, [])
    release()
    await saveButton(page).waitFor()
    deepEqual(state.saved, [COURSE])
    ok(await focused())
    equal(await saveButton(page).getAttribute('aria-pressed'), 'true')
    await page.reload()
    await button(page, 'Saved').focus()
    await saveButton(page).waitFor()
    await page.keyboard.press('Enter')
    await button(page, 'Save for later').waitFor()
    await saveButton(page).waitFor()
    ok(await focused())
    deepEqual(state.saved, [])
    equal(state.calls.filter((c) => c.endsWith('/saved')).length, 2)
    await page.reload()
    await button(page, 'Save for later').waitFor()
  },
  async 'save: starting the course takes it off'(open) {
    const { page, state } = await open(PAGE, { ...saving, subscribed: true })
    await button(page, 'Save for later').and(saveButton(page)).click()
    await button(page, 'Saved').waitFor()
    await button(page, 'Start the course').click()
    await at(page, `${PAGE}/lessons/l1/1`)
    deepEqual(state.saved, [])
    await page.goBack()
    await link(page, 'Continue').waitFor()
    equal(await button(page, /^Save/).count(), 0)
  },
  async 'save: a failed change goes back and says so'(open) {
    const { page, state } = await open(PAGE, { ...saving, saved: [COURSE], fail: [`DELETE /v1${PAGE}/saved`] })
    const failure = page.getByText("That didn't save. Try again.")
    await button(page, 'Saved').and(saveButton(page)).click()
    await failure.waitFor()
    await button(page, 'Saved').waitFor()
    await failure.waitFor({ state: 'detached' })
    state.fail.length = 0
    await button(page, 'Saved').click()
    await button(page, 'Save for later').waitFor()
    equal(await failure.count(), 0)
  },
  async 'save: a course started elsewhere catches up'(open) {
    const { page, state } = await open(PAGE, { ...saving, subscribed: true })
    await button(page, 'Save for later').and(saveButton(page)).waitFor()
    state.done.set(COURSE, new Set(['l1']))
    await button(page, 'Save for later').click()
    await link(page, 'Continue').waitFor()
    equal(await button(page, /^Save/).count(), 0)
    equal(await page.getByText("That didn't save. Try again.").count(), 0)
  },
  async 'save: the button holds its place while the catalog loads'(open) {
    const { page, state } = await open(PAGE, { ...saving, saved: [COURSE] })
    const release = await hold(page, '**/v1/catalog')
    await page.reload()
    await button(page, 'Save for later').and(saveButton(page, true)).waitFor()
    const before = await saveButton(page, true).boundingBox()
    release()
    await button(page, 'Saved').waitFor()
    deepEqual(await saveButton(page).boundingBox(), before)
    state.fail.push('GET /v1/catalog')
    await page.reload()
    await page.waitForLoadState('networkidle')
    equal(await button(page, /^Save/).count(), 0)
  },
  async 'save: from the list, in both views'(open) {
    const { page, state } = await open('/catalog', { ...saving, enrolled: { estimation: 2 } })
    const save = button(page, `Save ${TITLE} for later`).and(saveButton(page)), course = link(page, new RegExp(TITLE))
    for (const [view, path] of [['By subject', '/catalog'], ['Cards', '/catalog?view=cards']]) {
      await page.getByText(view, { exact: true }).click()
      await at(page, path)
      await save.waitFor()
      equal(await page.locator('#save-estimation').count(), 0) // started, so its progress is there instead
      if (view === 'Cards') equal(await page.locator('main li [id^=save-]').count(), (await page.locator('main li').count()) - 1)
      const row = await course.elementHandle()
      await save.click()
      await page.locator(`#save-${COURSE}[aria-pressed=true][aria-disabled=false]`).waitFor()
      deepEqual(state.saved, [COURSE])
      await at(page, path)
      ok(await row.evaluate((a) => a.isConnected)) // saving doesn't rebuild the list
      await course.click()
      await h1(page, TITLE)
      await button(page, 'Saved').waitFor()
      await link(page, 'Back').click()
      await at(page, path)
      await save.click()
      await page.locator(`#save-${COURSE}[aria-pressed=false][aria-disabled=false]`).waitFor()
      deepEqual(state.saved, [])
    }
  },
  async 'save: from the list, by keyboard'(open) {
    for (const path of ['/catalog', '/catalog?view=cards']) {
      const { page, state } = await open(path, saving)
      const ringed = (el) => el.evaluate((e) => e === document.activeElement && getComputedStyle(e).outlineStyle === 'solid')
      await saveButton(page).waitFor()
      await link(page, new RegExp(TITLE)).focus()
      await page.keyboard.press('Tab')
      ok(await ringed(saveButton(page)))
      await page.keyboard.press('Shift+Tab')
      ok(await ringed(link(page, new RegExp(TITLE))))
      await page.keyboard.press('Tab')
      await page.keyboard.press('Enter')
      await page.locator(`#save-${COURSE}[aria-pressed=true][aria-disabled=false]`).waitFor()
      deepEqual(state.saved, [COURSE])
      ok(await ringed(saveButton(page)))
      await at(page, path)
    }
  },
  async 'save: the Saved filter, and a course taken off it'(open) {
    const saved = ['gone', 'storage-engines', 'crdts-local-first', COURSE, 'distributed-transactions', 'clocks-time-ordering', 'failure-detection-gossip']
    for (const view of ['', '&view=cards']) {
      const { page, state } = await open(`/catalog${view && '?view=cards'}`, { ...saving, saved, width: 390, height: 844 })
      const options = page.getByRole('group', { name: 'Show', exact: true }).getByRole('button')
      const count = (n) => page.getByText(`${n} courses`, { exact: true }).waitFor()
      await saveButton(page).waitFor()
      deepEqual(await options.allTextContents(), ['All', 'Saved', 'Started', 'Not started'])
      await button(page, 'Saved').click()
      await count(6) // all in sight, without the id the catalog doesn't have
      const before = await listedIds(page)
      equal(before.length, 6)
      const others = await page.locator('main li').filter({ hasNot: saveButton(page) }).elementHandles()
      await saveButton(page).evaluate((b) => b.scrollIntoView({ block: 'start' }))
      const scrolled = await page.evaluate(() => scrollY)
      ok(scrolled > 0)
      await saveButton(page).dblclick() // the next course's button is under the pointer by the second click
      await count(5)
      deepEqual(await listedIds(page), before.filter((id) => id !== `save-${COURSE}`))
      equal(await page.evaluate(() => scrollY), scrolled)
      for (const row of others) ok(await row.evaluate((li) => li.isConnected)) // only that row goes
      await page.waitForLoadState('networkidle')
      ok(!state.saved.includes(COURSE))
      await page.getByRole('searchbox').fill('storage engines')
      await link(page, /Storage engines/).waitFor()
      await button(page, 'Save Storage engines for later').click()
      await page.getByText('No course matches that.').waitFor() // others are still saved
    }
    const { page } = await open('/catalog?status=saved', { ...saving, saved: ['gone'] })
    await page.getByText("You haven't saved a course yet.").waitFor()
  },
  async 'save: taken off the Saved filter by keyboard, down to the last'(open) {
    for (const [view, width] of [['', 1440], ['', 1680], ['&view=cards', 1440]]) {
      const { page, state } = await open(`/catalog?status=saved${view}`, { ...saving, saved: several, width })
      await saveButton(page).waitFor()
      const ids = await listedIds(page), focused = () => page.evaluate(() => document.activeElement.id || document.activeElement.textContent)
      const columns = await columnsOf(page)
      if (!view) equal(columns.length, width === 1680 ? 3 : 2) // the wider one's middle column empties first
      await page.locator(`#${ids[1]}`).focus()
      await page.keyboard.down('Enter')
      await page.keyboard.down('Enter') // held: takes off one course, not the next as well
      await page.keyboard.up('Enter')
      deepEqual(await listedIds(page), [ids[0], ids[2], ids[3]])
      deepEqual(await columnsOf(page), without(columns, [ids[1]]))
      equal(await focused(), ids[2])
      await page.keyboard.press('Enter')
      deepEqual(await columnsOf(page), without(columns, [ids[1], ids[2]]))
      equal(await focused(), ids[3])
      await page.keyboard.press('Space')
      equal(await focused(), ids[0]) // the last in the list, so the one before
      equal(await page.locator('main section').count(), view ? 0 : 1) // a subject goes with its last course
      await page.keyboard.press('Enter')
      await page.getByText("You haven't saved a course yet.").waitFor()
      equal(await focused(), 'Saved')
      await page.waitForLoadState('networkidle')
      deepEqual(state.saved, [])
    }
  },
  async 'save: a course comes back to its place when taking it off fails'(open) {
    for (const view of ['', '&view=cards']) {
      for (const saved of [several, [COURSE]]) {
        // At this width the course has the first column to itself, which empties and comes back with it.
        const { page, state } = await open(`/catalog?status=saved${view}`, { ...saving, saved, fail: [`DELETE /v1${PAGE}/saved`], width: 1680 })
        const release = await hold(page, '**/saved')
        await saveButton(page).waitFor()
        const before = await listedIds(page), columns = await columnsOf(page)
        await saveButton(page).click()
        await page.locator(`#save-${COURSE}`).waitFor({ state: 'detached' }) // gone, not only inactive
        deepEqual(await columnsOf(page), without(columns, [`save-${COURSE}`]))
        release()
        await page.getByText("That didn't save. Try again.").waitFor()
        await page.locator(`#save-${COURSE}[aria-pressed=true][aria-disabled=false]`).waitFor()
        deepEqual(await listedIds(page), before)
        deepEqual(await columnsOf(page), columns)
        deepEqual(state.saved, saved)
      }
    }
  },
  async 'save: a link to the filter holds while the page loads'(open) {
    const { page, state } = await open('/catalog?status=saved', { ...saving, saved: [COURSE] })
    const waiting = async () => {
      await page.getByText('Loading courses…').waitFor()
      equal(await button(page, 'Saved').getAttribute('aria-pressed'), 'true')
    }
    await page.clock.pauseAt(Date.now() + 1000) // so the wait for the flag doesn't run out
    for (const gate of [true, false]) {
      state.gates = { flag_course_bookmarking: gate }
      const catalog = await hold(page, '**/v1/catalog'), flags = await hold(page, '**/initialize*')
      await page.reload()
      await waiting()
      const answered = page.waitForResponse('**/v1/catalog')
      catalog()
      await (await answered).finished()
      await waiting()
      flags()
      await link(page, new RegExp(TITLE)).waitFor()
      equal(await button(page, gate ? 'Saved' : 'All').getAttribute('aria-pressed'), 'true')
      equal(await link(page, /Storage engines/).count(), gate ? 0 : 1)
      equal(await button(page, 'Saved').count(), gate ? 1 : 0)
    }
  },
  async 'save: no Saved filter until the flag is known to be on'(open) {
    const { page, state } = await open('/catalog', saving)
    await page.clock.pauseAt(Date.now() + 1000)
    for (const gate of [false, true]) {
      state.gates = { flag_course_bookmarking: gate }
      const flags = await hold(page, '**/initialize*')
      await page.reload()
      await link(page, new RegExp(TITLE)).waitFor()
      equal(await button(page, 'Saved').count(), 0)
      flags()
      await page.waitForLoadState('networkidle') // not before the flag's answer is in
      equal(await button(page, 'Saved').count(), gate ? 1 : 0)
    }
  },
  async 'save: on the dashboard, until it is started'(open) {
    const { page, state } = await open('/dashboard', { ...saving, subscribed: true, saved: ['gone', COURSE, 'estimation'] })
    const row = (name) => page.locator('main ul').filter({ has: page.locator('a') }).nth(name === 'saved' ? 0 : 1).getByRole('link')
    await page.getByRole('heading', { name: 'Saved for later' }).waitFor()
    await page.getByRole('heading', { level: 2, name: /^Estimation/ }).waitFor() // the next step, still listed
    equal(await row('saved').count(), 2)
    await row('saved').first().getByText(TITLE).waitFor()
    equal(await row('picks').filter({ hasText: TITLE }).count(), 0)
    await link(page, 'See all saved').click()
    await at(page, '/catalog?status=saved')
    await page.getByText('2 courses', { exact: true }).waitFor()
    await link(page, new RegExp(TITLE)).click()
    await button(page, 'Start the course').click()
    await at(page, `${PAGE}/lessons/l1/1`)
    deepEqual(state.saved, ['gone', 'estimation'])
    await page.goBack()
    await link(page, 'Continue').waitFor()
    await link(page, 'Back').click()
    await at(page, '/catalog?status=saved')
    await page.getByText('1 course', { exact: true }).waitFor()
    await page.goto(new URL('/dashboard', page.url()).href)
    await page.getByRole('heading', { name: 'Saved for later' }).waitFor()
    equal(await row('saved').count(), 1)
  },
  async 'save: nothing to find without a list'(open) {
    for (const options of [{ member: true, saved: [COURSE] }, { ...saving, saved: null }]) {
      const { page } = await open('/catalog?status=saved', options)
      await page.waitForLoadState('networkidle')
      await link(page, /Storage engines/).waitFor()
      deepEqual(await page.getByRole('group', { name: 'Show', exact: true }).getByRole('button').allTextContents(), ['All', 'Started', 'Not started'])
      equal(await button(page, 'All').getAttribute('aria-pressed'), 'true')
    }
    for (const options of [{ member: true, saved: [COURSE] }, { ...saving, saved: null }, saving, { ...saving, saved: ['gone'] }]) {
      const { page } = await open('/dashboard', options)
      await page.waitForLoadState('networkidle')
      await link(page, new RegExp(TITLE)).waitFor() // among the picks, as it isn't saved
      equal(await page.getByText('Saved for later').count(), 0)
    }
  },
  async 'save: only for a member who can, with the gate on'(open) {
    const { gates } = saving
    for (const options of [{ member: true }, { gates }, { ...taking(2), gates }, { ...saving, saved: null }]) {
      const { page, state } = await open(PAGE, options)
      await page.waitForLoadState('networkidle') // the catalog and the gate are in
      equal(await button(page, /^Save/).count(), 0)
      ok(!state.calls.some((c) => c.endsWith('/saved')))
    }
    for (const options of [{ member: true }, { gates }, { ...saving, saved: null }])
      for (const path of ['/catalog', '/catalog?view=cards']) {
        const { page } = await open(path, options)
        await page.waitForLoadState('networkidle')
        await link(page, new RegExp(TITLE)).waitFor()
        equal(await page.locator('[id^=save-]').count(), 0)
      }
  },
  async 'lesson: every stage, then finish'(open) {
    const { page, state } = await open(`${PAGE}/lessons/l3`, taking(2))
    for (const stage of [2, 3, 4]) {
      await link(page, 'Next').click()
      await at(page, `${PAGE}/lessons/l3/${stage}`)
    }
    await button(page, 'Finish lesson').click()
    await page.waitForURL((url) => !url.pathname.includes('/lessons/l3'))
    ok(state.done.get(COURSE).has('l3'))
  },
  async 'lesson: locked without a subscription'(open) {
    const { page } = await open(`${PAGE}/lessons/l1`, { member: true })
    await h1(page, 'This lesson needs a subscription')
  },
  async 'dashboard: continues at the next lesson'(open) {
    const { page } = await open('/dashboard', taking(4))
    await link(page, 'Continue').click()
    await at(page, `${PAGE}/lessons/l5/1`)
  },
  async 'log in: members-only page, then back to it'(open) {
    const { page } = await open('/account')
    await at(page, '/login?redirect=%2Faccount')
    await page.getByLabel('Email').fill(MEMBER.email)
    await page.getByLabel('Password', { exact: true }).fill('password-123')
    await button(page, 'Log in').click()
    await at(page, '/account')
  },
  async 'log in: with Google'(open) {
    const { page } = await open('/login')
    await button(page, 'Continue with Google').click()
    await h1(page, /Ada/)
  },
  async 'sign up: with the emailed code'(open) {
    const { page } = await open(`/signup?redirect=${encodeURIComponent(PAGE)}`)
    await page.getByLabel('Full name').fill(MEMBER.name)
    await page.getByLabel('Email').fill(MEMBER.email)
    await page.getByLabel('Password', { exact: true }).fill('password-123')
    await page.getByLabel('Repeat password').fill('password-123')
    await button(page, 'Sign up').click()
    await page.getByLabel('Code').fill('123456')
    await page.locator('form button[type=submit]').click()
    await page.getByText('Go to the course').click()
    await h1(page, TITLE)
  },
  async 'log out'(open) {
    const { page, context } = await open('/account', subscriber)
    await button(page, 'Log out').click()
    await h1(page, 'Log in')
    equal((await context.cookies()).filter((c) => c.name.endsWith('Token')).length, 0)
  },
  async 'subscribe: pay, then come back subscribed'(open) {
    const { page, base, state } = await open('/subscription/checkout', { member: true })
    await button(page, 'Continue to payment').click()
    await h1(page, 'Creem stand-in')
    await page.goto(`${base}/subscription?checkout=success&subscription_id=sub_1`)
    await h1(page, /subscribed/i)
    ok(state.subscription.entitled)
  },
  async 'subscription: cancel, then keep it'(open) {
    const { page, state } = await open('/account', subscriber)
    await button(page, 'Cancel the subscription').click()
    await button(page, 'Cancel it').click()
    await button(page, 'Keep the subscription').waitFor()
    ok(state.subscription.cancelAtPeriodEnd)
    await button(page, 'Keep the subscription').click()
    await button(page, 'Cancel the subscription').waitFor()
  },
  async 'subscription: the cancel question outlives a visit to the portal'(open) {
    const { page, context, state } = await open('/account', subscriber)
    const question = page.getByText('Cancel the subscription?'), paymentCalls = () => state.calls.filter((c) => c === 'GET /v1/billing/payments').length
    await button(page, 'Receipt for 10 Dec 2026, on our payment provider’s page').waitFor()
    equal(paymentCalls(), 1)
    /** Goes to the portal and back, with the new answer held until the function it answers with is called. */
    const visitPortal = async () => {
      const [portal] = await Promise.all([context.waitForEvent('page'), button(page, 'Open your card and receipts on our payment provider’s page').click()])
      await portal.close()
      const release = await hold(page, '**/v1/billing/subscription')
      // A headless page is never hidden, so it doesn't notice the return by itself.
      await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
      return release
    }
    // Still the same plan, with a later end, which shows when the new answer has arrived.
    let release = await visitPortal()
    await button(page, 'Cancel the subscription').click()
    await question.waitFor()
    state.subscription.currentPeriodEnd = '2027-02-20T12:00:00Z'
    release()
    await page.getByText(/stay open until 20\sFebruary/).waitFor()
    await question.waitFor()
    equal(paymentCalls(), 2)
    // Cancelled in the portal: the question has nothing left to ask.
    release = await visitPortal()
    await question.waitFor()
    Object.assign(state.subscription, { status: 'scheduled_cancel', cancelAtPeriodEnd: true, nextChargeAt: null })
    release()
    await button(page, 'Keep the subscription').waitFor()
    equal(await question.count(), 0)
  },
  async 'theme: switches, and is remembered'(open) {
    const { page } = await open('/', { motion: true })
    const before = await background(page)
    await button(page, 'Dark mode').click()
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark')
    await page.reload()
    await h1(page)
    equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark')
    ok((await background(page)) !== before)
  },
  async 'cookies: the sheet asks once'(open) {
    const { page } = await open('/pricing', { cookies: false })
    const allow = page.getByRole('button', { name: /accept|allow/i }).last()
    await allow.click()
    await allow.waitFor({ state: 'detached' })
    equal(await page.evaluate(() => localStorage['sl-cookies']), 'all')
  },
}

/** Every page, for the tour: a path and open()'s options. */
export const PAGES = {
  landing: ['/'],
  catalog: ['/catalog'],
  'catalog-cards': ['/catalog?view=cards', taking(4)],
  'catalog-saving': ['/catalog', listed],
  'catalog-saving-cards': ['/catalog?view=cards', listed],
  'catalog-saving-subject': ['/catalog?domain=dist', listed],
  'catalog-saved': ['/catalog?status=saved', { ...saving, saved: several }],
  'catalog-error': ['/catalog', { fail: ['GET /v1/catalog'] }],
  course: [PAGE, { gates: { course_previews: true } }],
  'course-saved': [PAGE, { ...saving, saved: [COURSE], gates: { ...saving.gates, course_previews: true } }],
  'course-enrolled': [PAGE, taking(4)],
  'lesson-learn': [`${PAGE}/lessons/l2/1`, taking(1)],
  'lesson-lab': [`${PAGE}/lessons/l2/2`, taking(1)],
  'lesson-questions': [`${PAGE}/lessons/l2/3`, taking(1)],
  'lesson-review': [`${PAGE}/lessons/l2/4`, taking(1)],
  'lesson-locked': [`${PAGE}/lessons/l2`, { member: true }],
  dashboard: ['/dashboard', taking(4)],
  'dashboard-saved': ['/dashboard', { ...saving, saved: several }],
  'dashboard-new': ['/dashboard', { member: true }],
  account: ['/account', subscriber],
  'account-free': ['/account', { member: true }],
  checkout: ['/subscription/checkout', { member: true }],
  pricing: ['/pricing'],
  login: ['/login'],
  signup: ['/signup'],
  terms: ['/terms'],
  privacy: ['/privacy'],
  'not-found': ['/nowhere'],
}
