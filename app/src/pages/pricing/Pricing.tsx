import { createEffect, createSignal, For, Match, Show, Switch, type JSX } from 'solid-js'
import Button from '../../components/Button'
import { ANIMALS } from '../../components/pixel/art/animals'
import PixelArt from '../../components/pixel/PixelArt'
import { COURSES, DOMAINS, plural } from '../../data/catalog'
import { authReady, user } from '../../lib/auth'
import { billing, CHECKOUT_HREF, loadBilling, SUBSCRIBE_HREF } from '../../lib/billing'
import { subject } from '../../lib/subject'
import { usePageTitle } from '../../lib/title'
import { FREE_COURSE, PRICE } from '../subscription/plans'
import styles from './Pricing.module.css'

const FREE_COURSE_HREF = `/courses/${FREE_COURSE.id}`

const FREE_FEATURES = [
  `The full ${FREE_COURSE.title} course`,
  `${plural(FREE_COURSE.lessonCount, 'lesson')}, ${FREE_COURSE.minutes} minutes`,
  'Your calibration score',
]

const SUBSCRIPTION_FEATURES = [
  `All ${COURSES.length} courses`,
  'New courses as they come out',
  'Calibration across every subject',
]

/** A subscription in one of these still stands when it gives no access: it is fixed or resumed, not bought again. */
const ON_HOLD = ['past_due', 'unpaid', 'paused']

type Plan = 'free' | 'subscription'

/**
 * Both plans, open to everyone. A visitor gets the ways to sign up; a member
 * sees which plan is theirs, and a subscriber manages it instead of
 * subscribing again.
 */
export default function Pricing() {
  usePageTitle('Pricing')

  const [failed, setFailed] = createSignal(false)
  createEffect(() => {
    if (!user()) return
    setFailed(false)
    loadBilling().catch(() => setFailed(true))
  })

  /** The member's plan; undefined for a visitor, and until it has loaded. */
  const plan = (): Plan | undefined => {
    const state = billing()
    if (!state) return undefined
    const sub = state.subscription
    return sub && (sub.entitled || ON_HOLD.includes(sub.status)) ? 'subscription' : 'free'
  }

  return (
    <main class={styles.page}>
      <h1 class={styles.title}>{`One course free. All of them for ${PRICE} a month.`}</h1>
      <div class={styles.plans}>
        <section class={`${styles.plan} ${styles.free}`} style={subject(FREE_COURSE.domain).vars}>
          <PlanHead name="Free" price="$0" period="forever" current={plan() === 'free'} />
          <Features items={FREE_FEATURES} />
          {/* The buttons wait for the session and the plan, so none changes under the pointer. */}
          <div class={styles.action}>
            <Show when={authReady()}>
              <Show
                when={user()}
                fallback={
                  <Button variant="card" size="lg" href={`/signup?redirect=${FREE_COURSE_HREF}`}>
                    Start the free course
                  </Button>
                }
              >
                <Button variant="card" size="lg" href={FREE_COURSE_HREF}>
                  Open the free course
                </Button>
              </Show>
            </Show>
          </div>
          <PixelArt art={ANIMALS[subject(FREE_COURSE.domain).animal]} class={styles.animal} />
        </section>

        <section class={`${styles.plan} ${styles.subscription}`}>
          <div class={styles.about}>
            <PlanHead name="Subscription" price={PRICE} period="a month" current={plan() === 'subscription'} />
            <Features items={SUBSCRIPTION_FEATURES} />
            <div class={styles.action}>
              <Switch>
                <Match when={authReady() && !user()}>
                  <Button size="lg" href={SUBSCRIBE_HREF}>
                    Subscribe
                  </Button>
                </Match>
                <Match when={plan() === 'free'}>
                  <Button size="lg" href={CHECKOUT_HREF}>
                    Subscribe
                  </Button>
                </Match>
                <Match when={plan() === 'subscription'}>
                  <Button size="lg" href="/subscription">
                    Manage subscription
                  </Button>
                </Match>
                {/* Not knowing their plan, offer the page that has it rather than a second subscription. */}
                <Match when={user() && failed()}>
                  <Button size="lg" href="/subscription">
                    See your plan
                  </Button>
                </Match>
              </Switch>
            </div>
          </div>
          <div class={styles.subjects}>
            <For each={DOMAINS}>
              {(d) => (
                <a href={`/catalog?domain=${d.id}`} class={styles.subject} style={subject(d.id).vars} aria-label={d.name}>
                  <PixelArt art={ANIMALS[subject(d.id).animal]} size={96} class={styles.subjectAnimal} />
                </a>
              )}
            </For>
          </div>
        </section>
      </div>
    </main>
  )
}

function PlanHead(props: { name: string; price: string; period: string; current: boolean }): JSX.Element {
  return (
    <>
      <div class={styles.head}>
        <h2 class={styles.name}>{props.name}</h2>
        <Show when={props.current}>
          <span class={styles.current}>Your plan</span>
        </Show>
      </div>
      <p class={styles.cost}>
        <span class={styles.price}>{props.price}</span> <span class={styles.period}>{props.period}</span>
      </p>
    </>
  )
}

function Features(props: { items: string[] }) {
  return (
    <ul class={styles.features}>
      <For each={props.items}>
        {(item) => (
          <li class={styles.feature}>
            <svg
              class={styles.tick}
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="3"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M4 12.5l5.5 5.5L20 7" />
            </svg>
            {item}
          </li>
        )}
      </For>
    </ul>
  )
}
