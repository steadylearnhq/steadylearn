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
const at = (page, path) => page.waitForURL((url) => url.pathname + url.search === path)
const h1 = (page, name) => page.getByRole('heading', { level: 1, name }).waitFor()
const link = (page, name) => page.getByRole('main').getByRole('link', { name, exact: typeof name === 'string' }).first()
const button = (page, name) => page.getByRole('button', { name, exact: true })
const saveButton = (page, inactive = false) => page.locator(`#save-${COURSE}[aria-disabled=${inactive}]`)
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
