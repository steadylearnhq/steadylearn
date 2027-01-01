import { useNavigate, useSearchParams } from '@solidjs/router'
import { createSignal, For, onCleanup, Show } from 'solid-js'
import Button from '../../components/Button'
import Switch from '../../components/Switch'
import Toast from '../../components/Toast'
import { animal, setAnimal } from '../../lib/animal'
import { signOut, user } from '../../lib/auth'
import { useMedia } from '../../lib/media'
import { theme, toggleTheme } from '../../lib/theme'
import { usePageTitle } from '../../lib/title'
import styles from './Account.module.css'
import AnimalCard from './AnimalCard'
import Joined from './Joined'
import ProfileCard from './ProfileCard'
import { Card, Row } from './Row'
import SubscriptionCard from './SubscriptionCard'
import type { BillingAction } from './useSubscription'

/** The rows that open in place. */
export type RowId = 'name' | 'mail' | 'pass' | 'plan'

/**
 * What the cards share. One row is open at a time, and one change runs at a
 * time: while it does, no row opens or closes, so its answer always finds the
 * row it is about.
 */
export type Rows = {
  open: () => RowId | null
  show: (row: RowId) => void
  /** Closes `row` if it is open, with what to confirm when something was saved. Another row's form is left alone. */
  close: (row: RowId, saved?: string) => void
  /** The change that is running. */
  busy: () => 'profile' | BillingAction | null
  setBusy: (change: 'profile' | BillingAction | null) => void
}

/** How long a confirmation stays up. */
const TOAST_MS = 2600

/** The member's account, or the thank-you after subscribing when Creem's checkout sends them back (?checkout=success). */
export default function Account() {
  const [params] = useSearchParams<{ checkout?: string; subscription_id?: string }>()
  return (
    <Show when={params.checkout === 'success'} fallback={<Settings />}>
      <Joined subscriptionId={params.subscription_id} />
    </Show>
  )
}

/** Who the member is, what they pay for and how the app looks, and logging out. */
function Settings() {
  usePageTitle('Account')
  const navigate = useNavigate()

  const [open, setOpen] = createSignal<RowId | null>(null)
  const [busy, setBusy] = createSignal<ReturnType<Rows['busy']>>(null)
  const close = (row: RowId, saved?: string) => {
    if (open() === row) setOpen(null)
    // What had the keyboard went with the row, so its button takes it. Focus that is elsewhere stays there.
    if (document.activeElement === document.body) document.getElementById(`row-${row}`)?.focus({ preventScroll: true })
    if (saved) flash(saved)
  }
  const rows: Rows = { open, show: setOpen, close, busy, setBusy }

  const [toast, setToast] = createSignal<string>()
  let toastTimer: ReturnType<typeof setTimeout> | undefined
  onCleanup(() => clearTimeout(toastTimer))
  const flash = (message: string) => {
    clearTimeout(toastTimer)
    setToast(message)
    toastTimer = setTimeout(() => setToast(undefined), TOAST_MS)
  }

  // Replace, so Back doesn't return to the members-only page just left. Google
  // sessions never get here: Amplify sends the browser through Cognito's
  // /logout, which returns to VITE_COGNITO_OAUTH_REDIRECT_SIGN_OUT (/login).
  const logOut = () => void signOut().then(() => navigate('/login', { replace: true }))

  const profile = <Show when={user()}>{(u) => <ProfileCard user={u()} rows={rows} />}</Show>
  const subscription = <SubscriptionCard rows={rows} />
  const settings = (
    <Card title="Settings">
      <Row value="Dark mode">
        <Switch label="Dark mode" checked={theme() === 'dark'} onChange={(_, from) => toggleTheme(from)} />
      </Row>
    </Card>
  )
  const leave = (
    <div class={styles.leave}>
      <Button variant="soft" size="lg" onClick={logOut}>
        Log out
      </Button>
    </div>
  )
  // On a wide window the subscription has a column of its own. It comes last
  // there, so the keyboard goes down one column and then the other.
  const wide = useMedia('(min-width: 1680px)')
  const cards = () => (wide() ? [profile, settings, leave, subscription] : [profile, subscription, settings, leave])

  return (
    <main class={styles.page}>
      <h1 class={styles.title}>Account</h1>
      <div class={styles.columns}>
        <AnimalCard name={user()?.name ?? ''} animal={animal()} onPick={setAnimal} />
        <div class={styles.cards}>
          {/* Moves the cards rather than making them again, so what is open in one stays open. */}
          <For each={cards()}>{(card) => card}</For>
        </div>
      </div>
      <Toast message={toast()} />
    </main>
  )
}
