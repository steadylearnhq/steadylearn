import { useNavigate, useSearchParams } from '@solidjs/router'
import { createSignal, onCleanup, Show } from 'solid-js'
import Button from '../../components/Button'
import Switch from '../../components/Switch'
import Toast from '../../components/Toast'
import { animal, setAnimal } from '../../lib/animal'
import { signOut, user } from '../../lib/auth'
import { setTheme, theme } from '../../lib/theme'
import { usePageTitle } from '../../lib/title'
import styles from './Account.module.css'
import AnimalCard from './AnimalCard'
import Joined from './Joined'
import ProfileCard from './ProfileCard'
import { Card, Row } from './Row'
import SubscriptionCard from './SubscriptionCard'

/** The rows that open in place. */
export type RowId = 'name' | 'mail' | 'pass' | 'plan'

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

  // One row is open at a time. Closing it gives the keyboard back to its button.
  const [open, setOpen] = createSignal<RowId | null>(null)
  const close = (saved?: string) => {
    const row = open()
    setOpen(null)
    if (row) document.getElementById(`row-${row}`)?.focus({ preventScroll: true })
    if (saved) flash(saved)
  }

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

  return (
    <main class={styles.page}>
      <h1 class={styles.title}>Account</h1>
      <div class={styles.columns}>
        <AnimalCard name={user()?.name ?? ''} animal={animal()} onPick={setAnimal} />
        <div class={styles.cards}>
          <Show when={user()}>{(u) => <ProfileCard user={u()} open={open()} onOpen={setOpen} onClose={close} />}</Show>
          <SubscriptionCard open={open()} onOpen={setOpen} onClose={close} />
          <Card title="Settings">
            <Row value="Dark mode">
              <Switch label="Dark mode" checked={theme() === 'dark'} onChange={(on) => setTheme(on ? 'dark' : 'light')} />
            </Row>
          </Card>
          <div class={styles.leave}>
            <Button variant="soft" size="lg" onClick={logOut}>
              Log out
            </Button>
          </div>
        </div>
      </div>
      <Toast message={toast()} />
    </main>
  )
}
