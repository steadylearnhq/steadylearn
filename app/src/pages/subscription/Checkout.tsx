import { A, Navigate, useNavigate } from '@solidjs/router'
import { createSignal, For, Match, onMount, Show, Switch } from 'solid-js'
import Button from '../../components/Button'
import Logo from '../../components/Logo'
import Tick from '../../components/Tick'
import { ApiError } from '../../lib/api'
import { billing, loadBilling, startCheckout, subscribed } from '../../lib/billing'
import { usePageTitle } from '../../lib/title'
import { PERIOD, PRICE, SUBSCRIPTION_FEATURES } from './plans'
import styles from './Checkout.module.css'

/**
 * The review before payment: what the subscription costs and gives, and the
 * way on to Creem's payment page. It stands alone, without the header and
 * footer. A member who already has access is sent back to their account, and so
 * is one whose subscription is paused, since they resume it there.
 */
export default function Checkout() {
  usePageTitle('Review your subscription')
  const navigate = useNavigate()
  const [leaving, setLeaving] = createSignal(false)
  const [failure, setFailure] = createSignal('')
  const [loading, setLoading] = createSignal(false)
  const [failed, setFailed] = createSignal(false)
  let title: HTMLHeadingElement | undefined

  const load = async () => {
    if (loading()) return
    setLoading(true)
    try {
      await loadBilling()
    } catch {
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }
  onMount(() => void load())

  const elsewhere = () => subscribed() || billing()?.subscription?.status === 'paused'
  // The review waits for the member's plan, so nobody is offered a payment they shouldn't make.
  const ready = () => !!billing() && !elsewhere()

  // The error stays up while it's tried again, so the button keeps its focus; the review's title takes it over.
  const retry = async () => {
    await load()
    if (ready() && document.activeElement === document.body) title?.focus({ preventScroll: true })
  }

  const pay = async () => {
    if (leaving()) return
    setFailure('')
    setLeaving(true)
    try {
      await startCheckout()
    } catch (error) {
      setLeaving(false)
      // Already subscribed, perhaps in another tab: their plan says so.
      if (error instanceof ApiError && error.status === 409) {
        navigate('/account', { replace: true })
        return
      }
      setFailure('Payments are unavailable right now. Try again in a minute.')
    }
  }

  return (
    <div class={styles.page}>
      <Show when={elsewhere()}>
        <Navigate href="/account" />
      </Show>
      <header class={styles.top}>
        <Logo />
      </header>
      <main class={styles.main} aria-busy={loading()}>
        <A href="/account" class={styles.back}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M14.5 5.5L8 12l6.5 6.5" />
          </svg>
          Back to your account
        </A>
        <Switch
          fallback={
            <div class={styles.card}>
              <p class={styles.loading} role="status">
                Loading your plan…
              </p>
            </div>
          }
        >
          <Match when={ready()}>
            <div class={styles.card}>
              <h1 ref={title} tabindex={-1} class={styles.title}>Monthly subscription</h1>
              <p class={styles.priceLine}>
                <span class={styles.price}>{PRICE}</span> <span class={styles.period}>{PERIOD}</span>
              </p>
              <ul class={styles.features}>
                <For each={SUBSCRIPTION_FEATURES}>
                  {(f) => (
                    <li class={styles.feature}>
                      <Tick class={styles.check} />
                      <span>
                        {f.label}
                        <Show when={f.meta}>
                          <span class={styles.meta}>{f.meta}</span>
                        </Show>
                      </span>
                    </li>
                  )}
                </For>
              </ul>
              <Button size="lg" class={styles.pay} aria-disabled={leaving()} onClick={() => void pay()}>
                {leaving() ? 'Opening payment…' : 'Continue to payment'}
              </Button>
              <Show when={failure()}>
                <p class={styles.failure} role="alert">
                  {failure()}
                </p>
              </Show>
            </div>
            <p class={styles.note}>You’ll enter your card on our payment provider’s page. It renews every month until you cancel.</p>
          </Match>
          <Match when={failed() && !billing()}>
            <div class={styles.card} role="alert">
              <h1 class={styles.title}>We couldn’t load your plan</h1>
              <p class={styles.text}>Check your connection and try again.</p>
              <Button size="lg" class={styles.pay} classList={{ [styles.waiting]: loading() }} aria-disabled={loading()} onClick={() => void retry()}>
                {loading() ? 'Trying again…' : 'Try again'}
              </Button>
            </div>
          </Match>
        </Switch>
      </main>
    </div>
  )
}
