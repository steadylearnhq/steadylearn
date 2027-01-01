// One check per feature, walked through as a person would. `it` throws when
// something isn't there in time; the runner also fails a check on page errors
// and on calls the stand-in has no answer for.
import { equal, ok } from 'node:assert/strict'
import { MEMBER } from './stand-in.mjs'

const COURSE = 'replication-consensus', PAGE = `/courses/${COURSE}`, TITLE = 'Replication & consensus'
const subscriber = { member: true, subscribed: true }
const taking = (n) => ({ ...subscriber, enrolled: { [COURSE]: n } })
const at = (page, path) => page.waitForURL((url) => url.pathname + url.search === path)
const h1 = (page, name) => page.getByRole('heading', { level: 1, name }).waitFor()
const link = (page, name) => page.getByRole('main').getByRole('link', { name, exact: typeof name === 'string' }).first()
const button = (page, name) => page.getByRole('button', { name, exact: true })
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
  'catalog-error': ['/catalog', { fail: ['GET /v1/catalog'] }],
  course: [PAGE, { gates: { course_previews: true } }],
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
