import { A } from '@solidjs/router'
import { createSignal, For, onCleanup, onMount, Show } from 'solid-js'
import Button from '../../components/Button'
import AnimalArt from '../../components/pixel/AnimalArt'
import { COURSES } from '../../data/catalog'
import { PICKABLE } from '../../lib/animal'
import { ApiError } from '../../lib/api'
import { billing, formatDayLong, loadBilling, syncSubscription } from '../../lib/billing'
import { usePageTitle } from '../../lib/title'
import { PRICE } from '../subscription/plans'
import styles from './Joined.module.css'

/** Waits between tries at confirming a payment, so a slow webhook or Creem gets time to catch up. */
const CONFIRM_DELAYS = [0, 2000, 4000, 8000]

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Where Creem's checkout sends a member who has paid: it confirms the payment,
 * then says every course is open. There's no way to subscribe here, so nobody
 * pays twice while it waits.
 */
export default function Joined(props: { subscriptionId?: string }) {
  const [state, setState] = createSignal<'waiting' | 'slow' | 'done'>('waiting')
  usePageTitle(() => (state() === 'done' ? 'You’re subscribed' : 'Confirming your payment'))

  let gone = false
  onCleanup(() => (gone = true))

  // Creem sends the member back with the subscription's id. Syncing it reads
  // the subscription straight from Creem, so this is usually confirmed on the
  // first try; the webhook catches up either way.
  const confirm = async () => {
    setState('waiting')
    for (const delay of CONFIRM_DELAYS) {
      if (delay) await sleep(delay)
      if (gone) return
      try {
        const { subscription } = props.subscriptionId ? await syncSubscription(props.subscriptionId) : await loadBilling(true)
        if (gone) return
        if (subscription?.entitled) {
          setState('done')
          return
        }
      } catch (error) {
        // Not the member's subscription, or not one Creem knows: retrying won't change that.
        if (error instanceof ApiError && error.status === 404) break
      }
    }
    if (!gone) setState('slow')
  }
  onMount(() => void confirm())

  const title = () =>
    ({ waiting: 'Confirming your payment…', slow: 'This is taking longer than usual', done: 'You’re subscribed' })[state()]
  const text = () =>
    ({
      waiting: 'This takes a few seconds.',
      slow: 'Your courses open as soon as the payment is confirmed. Check again in a minute.',
      done: `All ${COURSES.length} courses are open now.`,
    })[state()]
  const next = () => billing()?.subscription?.nextChargeAt

  return (
    <main class={styles.page}>
      <div class={styles.column}>
        <div class={styles.crew} classList={{ [styles.hopping]: state() === 'done' }} aria-hidden="true">
          <For each={PICKABLE}>{(animal) => <AnimalArt animal={animal} class={styles.animal} />}</For>
        </div>
        <div class={styles.card}>
          <div aria-live="polite">
            <h1 class={styles.title}>{title()}</h1>
            <p class={styles.text}>{text()}</p>
          </div>
          <Show when={state() === 'done'}>
            <Button size="lg" href="/catalog" class={styles.action}>
              Pick a course
            </Button>
          </Show>
          <Show when={state() === 'slow'}>
            <Button size="lg" class={styles.action} onClick={() => void confirm()}>
              Check again
            </Button>
          </Show>
        </div>
        <Show when={state() === 'done'}>
          <p class={styles.note}>
            {PRICE} a month{next() ? `, next payment on ${formatDayLong(next()!)}` : ''}. You can cancel in{' '}
            <A href="/account" class={styles.link}>
              your account
            </A>
            .
          </p>
        </Show>
      </div>
    </main>
  )
}
