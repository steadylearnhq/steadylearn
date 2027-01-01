import { createSignal, For, Match, Show, Switch } from 'solid-js'
import Button from '../../components/Button'
import { COURSES } from '../../data/catalog'
import { CHECKOUT_HREF, formatAmount, formatDayLong, formatShortDate, type Payment } from '../../lib/billing'
import { FREE_COURSE, PRICE } from '../subscription/plans'
import type { RowId } from './Account'
import styles from './Account.module.css'
import { Ask, Card, Row } from './Row'
import { declinedPayments, useSubscription } from './useSubscription'

/** How many payments show before "Show all". */
const RECENT = 3

const STATUS: Record<string, string> = { paid: 'paid', failed: 'failed', refunded: 'refunded', pending: 'pending' }

type SubscriptionCardProps = {
  open: RowId | null
  onOpen: (row: RowId) => void
  /** Closes the open row, with what to confirm when something changed. */
  onClose: (saved?: string) => void
}

/**
 * The member's plan: subscribing, cancelling or resuming, a failed payment,
 * their payments, and the way to Creem's portal, where their card and
 * receipts are.
 */
export default function SubscriptionCard(props: SubscriptionCardProps) {
  const plan = useSubscription((action) => {
    if (action === 'cancel') props.onClose('Your subscription is cancelled.')
    else if (action === 'resume') props.onClose('Your subscription goes on.')
    else if (props.open === 'plan') props.onClose()
  })
  const busy = () => !!plan.busy()
  const end = () => plan.subscription()?.currentPeriodEnd ?? null
  const next = () => plan.subscription()?.nextChargeAt ?? null
  const all = `All ${COURSES.length} courses`

  const askCancel = () => {
    plan.clearFailure()
    props.onOpen('plan')
  }

  const cancelText = () => {
    const kept = `you keep your progress and the free ${FREE_COURSE.title} course.`
    // Without a payment that went through there's no paid period left to run.
    if (plan.view() === 'pastDue') return `The paid courses lock right away. After that ${kept}`
    return end()
      ? `${all} stay open until ${formatDayLong(end()!)}. After that ${kept}`
      : `${all} stay open until the period you paid for ends. After that ${kept}`
  }

  const declinedText = () => {
    const last = declinedPayments(plan.payments())[0]
    const what = last ? `The ${PRICE} payment on ${formatDayLong(last.date)} was declined.` : `Your last ${PRICE} payment was declined.`
    return next()
      ? `${what} We’ll try again on ${formatDayLong(next()!)}. Update your card before then to keep every course open.`
      : `${what} Update your card to keep every course open.`
  }

  const priceRow = (note?: string) => (
    <Show
      when={props.open === 'plan'}
      fallback={
        <Row value={`${PRICE} a month`} note={note}>
          <Button id="row-plan" variant="soft" size="sm" aria-label="Cancel the subscription" disabled={busy()} onClick={askCancel}>
            Cancel
          </Button>
        </Row>
      }
    >
      <Ask
        title="Cancel the subscription?"
        text={cancelText()}
        yes={plan.busy() === 'cancel' ? 'Cancelling…' : 'Cancel it'}
        no="Keep it"
        busy={busy()}
        onYes={() => plan.act('cancel')}
        onNo={() => props.onClose()}
      />
    </Show>
  )

  const resume = (label: string) => (
    <Button id="row-plan" variant="soft" size="sm" aria-label="Keep the subscription" disabled={busy()} onClick={() => plan.act('resume')}>
      {plan.busy() === 'resume' ? 'Resuming…' : label}
    </Button>
  )

  const portal = (
    <Row value="Card and receipts" note="On our payment provider’s page">
      <Button
        variant="soft"
        size="sm"
        aria-label="Open your card and receipts on our payment provider’s page"
        disabled={busy()}
        onClick={() => plan.act('portal')}
      >
        {plan.busy() === 'portal' ? 'Opening…' : 'Open'}
      </Button>
    </Row>
  )

  const free = (label: string) => (
    <Row value="Free" note={`The full ${FREE_COURSE.title} course`}>
      <Button id="row-plan" size="sm" href={CHECKOUT_HREF}>
        {label}
      </Button>
    </Row>
  )

  return (
    <Card title="Subscription">
      <Switch fallback={<Row value="Loading your plan…" />}>
        <Match when={plan.view() === 'free'}>{free('Subscribe')}</Match>
        <Match when={plan.view() === 'ended'}>
          {free('Subscribe again')}
          {portal}
        </Match>
        <Match when={plan.view() === 'active'}>
          {priceRow(next() ? `Next payment on ${formatDayLong(next()!)}` : undefined)}
          {portal}
        </Match>
        <Match when={plan.view() === 'ending'}>
          <Row value={end() ? `Ends on ${formatDayLong(end()!)}` : 'Cancelled'} note={`${all} stay open until then`}>
            {resume('Keep it')}
          </Row>
          {portal}
        </Match>
        <Match when={plan.view() === 'paused'}>
          <Row value="Paused" note={`Resume for ${PRICE} a month to open every course again`}>
            {resume('Resume')}
          </Row>
          {portal}
        </Match>
        <Match when={plan.view() === 'pastDue'}>
          <Row value="We couldn’t charge your card" note={declinedText()} alert stacked>
            <Button size="sm" disabled={busy()} onClick={() => plan.act('portal')}>
              {plan.busy() === 'portal' ? 'Opening…' : 'Update card'}
            </Button>
          </Row>
          {priceRow()}
        </Match>
        <Match when={plan.failed()}>
          <Row value="We couldn’t load your plan">
            <Button variant="soft" size="sm" onClick={plan.load}>
              Try again
            </Button>
          </Row>
        </Match>
      </Switch>
      <Show when={plan.view() && plan.view() !== 'free' && plan.view() !== 'ended'}>
        <Payments payments={plan.payments()} disabled={busy()} onRetry={plan.retryPayments} onPortal={() => plan.act('portal')} />
      </Show>
      <Show when={plan.failure()}>
        <p class={`${styles.error} ${styles.cardError}`} role="alert">
          {plan.failure()}
        </p>
      </Show>
    </Card>
  )
}

/**
 * What the member has paid, newest first. Creem gives no links to receipts, so
 * a receipt, like paying a failed charge, opens its portal.
 */
function Payments(props: {
  payments: Payment[] | null | undefined
  disabled: boolean
  onRetry: () => void
  onPortal: () => void
}) {
  const [showAll, setShowAll] = createSignal(false)
  const count = () => props.payments?.length ?? 0
  const shown = () => (showAll() ? props.payments! : props.payments!.slice(0, RECENT))
  // One that a later payment made good has nothing left to pay.
  const owed = (p: Payment) => declinedPayments(props.payments).includes(p)

  return (
    <Switch>
      <Match when={props.payments === null}>
        <Row value="Payments" note="We couldn’t load them">
          <Button variant="soft" size="sm" onClick={() => props.onRetry()}>
            Try again
          </Button>
        </Row>
      </Match>
      <Match when={props.payments === undefined}>
        <Row value="Payments" note="Loading…" />
      </Match>
      <Match when={count() === 0}>
        <Row value="Payments" note="None yet" />
      </Match>
      <Match when={true}>
        <div class={styles.row}>
          <div class={styles.line}>
            <div class={styles.lineText}>
              <p class={styles.value}>Payments</p>
              <p class={styles.dim}>VAT included</p>
            </div>
            <Show when={count() > RECENT}>
              <Button variant="soft" size="sm" aria-expanded={showAll()} aria-controls="payments" onClick={() => setShowAll((all) => !all)}>
                {showAll() ? 'Show fewer' : `Show all ${count()}`}
              </Button>
            </Show>
          </div>
          <ul id="payments" class={styles.payments}>
            <For each={shown()}>
              {(p) => (
                <li class={styles.payment}>
                  <span class={styles.paymentDate}>{formatShortDate(p.date)}</span>
                  <span class={styles.dim} classList={{ [styles.alert]: p.status === 'failed' }}>
                    {formatAmount(p.amount, p.currency)}, {STATUS[p.status] ?? STATUS.pending}
                  </span>
                  <Show when={p.status === 'paid' || owed(p)}>
                    <button
                      type="button"
                      class={styles.link}
                      disabled={props.disabled}
                      aria-label={`${p.status === 'paid' ? 'Receipt for' : 'Pay'} ${formatShortDate(p.date)}, on our payment provider’s page`}
                      onClick={() => props.onPortal()}
                    >
                      {p.status === 'paid' ? 'Receipt' : 'Pay now'}
                    </button>
                  </Show>
                </li>
              )}
            </For>
          </ul>
        </div>
      </Match>
    </Switch>
  )
}
