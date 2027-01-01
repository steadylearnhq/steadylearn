import { createEffect, createSignal, on, onCleanup, onMount } from 'solid-js'
import { ApiError } from '../../lib/api'
import {
  billing,
  cancelSubscription,
  loadBilling,
  loadPayments,
  openPortal,
  payments,
  preloadPortal,
  resumeSubscription,
  type Payment,
  type Subscription,
} from '../../lib/billing'

/**
 * Which of the page's states a subscription puts the member in. A subscription
 * that no longer gives access, whatever Creem calls it, leaves them on the free
 * plan with the way to subscribe again.
 */
export type PlanView = 'free' | 'ended' | 'active' | 'ending' | 'pastDue' | 'paused'

export type BillingAction = 'cancel' | 'resume' | 'portal'

function viewOf(subscription: Subscription | null): PlanView {
  if (!subscription) return 'free'
  switch (subscription.status) {
    case 'active':
    case 'trialing':
      return 'active'
    case 'past_due':
    case 'unpaid':
      return 'pastDue'
    case 'paused':
      return 'paused'
    case 'scheduled_cancel':
      return subscription.entitled ? 'ending' : 'ended'
    default:
      return 'ended'
  }
}

/** The failed payments since the last that went through, newest first. */
export const declinedPayments = (payments: Payment[] | null | undefined) => {
  const declined: Payment[] = []
  for (const p of payments ?? []) {
    if (p.status === 'paid') break
    if (p.status === 'failed') declined.push(p)
  }
  return declined
}

/** What a failed billing call tells the member. */
const FAILURE = 'Billing is unavailable right now. Try again in a minute.'

/**
 * The member's subscription and payments, and what they can do about them.
 * `onChanged` is called once the subscription has changed, here or elsewhere,
 * with what was done when it was done here.
 */
export function useSubscription(onChanged: (action?: BillingAction) => void) {
  const [failed, setFailed] = createSignal(false)
  const [paymentsFailed, setPaymentsFailed] = createSignal(false)
  const [busy, setBusy] = createSignal<BillingAction | null>(null)
  const [failure, setFailure] = createSignal('')

  const subscription = () => billing()?.subscription ?? null
  /** Undefined until the plan has loaded. */
  const view = (): PlanView | undefined => (billing() ? viewOf(subscription()) : undefined)

  const load = () => {
    setFailed(false)
    loadBilling().catch(() => setFailed(true))
  }
  onMount(load)

  // A subscriber's payments come from the payment provider, so they load after
  // the plan, and only for a member who has one.
  const fetchPayments = (fresh = false) => {
    setPaymentsFailed(false)
    loadPayments(fresh).catch(() => setPaymentsFailed(true))
  }
  const hasPlan = () => !!view() && view() !== 'free' && view() !== 'ended'
  createEffect(on(hasPlan, (has) => has && fetchPayments()))

  // Anyone who has subscribed has the portal a click away, so its link is asked
  // for ahead and the click redirects at once.
  createEffect(
    on(
      () => !!view() && view() !== 'free',
      (subscriber) => subscriber && preloadPortal(),
    ),
  )

  // The portal opens in another tab, where the member may change their card or
  // cancel; coming back to this one shows what they did.
  let leftForPortal = false
  const onReturn = () => {
    if (document.visibilityState !== 'visible' || !leftForPortal) return
    leftForPortal = false
    loadBilling(true).catch(() => {})
    if (hasPlan()) fetchPayments(true)
  }
  document.addEventListener('visibilitychange', onReturn)
  onCleanup(() => document.removeEventListener('visibilitychange', onReturn))

  const toPortal = async () => {
    setFailure('')
    leftForPortal = true
    const opening = openPortal()
    if (!opening) return
    setBusy('portal')
    try {
      await opening
    } catch {
      leftForPortal = false
      setFailure(FAILURE)
    }
    setBusy(null)
  }

  const act = async (action: BillingAction) => {
    if (busy()) return
    if (action === 'portal') return toPortal()
    setFailure('')
    setBusy(action)
    let done: BillingAction | undefined
    try {
      await (action === 'cancel' ? cancelSubscription() : resumeSubscription())
      done = action
    } catch (error) {
      // The subscription changed elsewhere, in the portal or another tab: show it as it is now.
      if (!(error instanceof ApiError && error.status === 409)) {
        setFailure(FAILURE)
        setBusy(null)
        return
      }
      await loadBilling(true).catch(() => {})
    }
    // Before the caller hears of it, so the button it gives the keyboard to is enabled again.
    setBusy(null)
    onChanged(done)
  }

  return {
    subscription,
    view,
    failed,
    load,
    /** Undefined while loading; null when they couldn't be loaded. */
    payments: () => (paymentsFailed() ? null : payments()),
    retryPayments: () => fetchPayments(true),
    busy,
    failure,
    clearFailure: () => setFailure(''),
    act: (action: BillingAction) => void act(action),
  }
}
