import { useLocation, useNavigate } from '@solidjs/router'
import { For, Show } from 'solid-js'
import { accent } from '../lib/accent'
import { authReady, signOut, user } from '../lib/auth'
import { subject } from '../lib/subject'
import AccountMenu from './AccountMenu'
import Button from './Button'
import Logo from './Logo'
import { HOME } from './RouteGuards'
import ThemeButton from './ThemeButton'
import { useHeaderScroll } from './useHeaderScroll'
import styles from './Header.module.css'

const COURSES = { label: 'Courses', href: '/catalog' }
// `spare` items make room for the rest on the phones too narrow for all of them; the logo or the footer leads there too.
const NAV = [COURSES, { label: 'Pricing', href: '/pricing', spare: true }]
// Signed-in visitors can't open the landing or pricing pages; the catalog is open to both.
const MEMBER_NAV = [{ label: 'Home', href: HOME, spare: true }, COURSES]

export default function Header() {
  const location = useLocation()
  const navigate = useNavigate()

  // Replace, so Back doesn't return to the members-only page just left. Google
  // sessions never get here: Amplify sends the browser through Cognito's
  // /logout, which returns to VITE_COGNITO_OAUTH_REDIRECT_SIGN_OUT (/login).
  const logOut = () => signOut().then(() => navigate('/login', { replace: true }))

  // A course's page and the member's own courses sit under Courses.
  const underCourses = () => location.pathname.startsWith('/courses/') || location.pathname === '/my-courses'
  const current = (href: string) => {
    if (location.pathname === href) return 'page'
    return href === COURSES.href && underCourses() ? 'true' : undefined
  }

  let header!: HTMLElement
  const { place, stuck } = useHeaderScroll(() => header)

  return (
    <header
      ref={header}
      class={`${styles.header} ${styles[place()]}`}
      classList={{ [styles.edge]: stuck() && (place() === 'show' || place() === 'gone') }}
      style={accent() ? subject(accent()!).vars : undefined}
    >
      <div class={styles.inner}>
        <Logo class={styles.logo} />
        {/* Nothing until the stored session is read, so a signed-in visitor never sees the visitor's nav flash. */}
        <Show when={authReady()}>
          <nav class={`${styles.nav} ${user() ? styles.member : styles.guest}`} aria-label="Main">
            <For each={user() ? MEMBER_NAV : NAV}>
              {(item) => (
                <a
                  href={item.href}
                  class={styles.navItem}
                  classList={{ [styles.spare]: 'spare' in item }}
                  // "page" when it is this page; "true" when this page sits under it.
                  aria-current={current(item.href)}
                >
                  {item.label}
                </a>
              )}
            </For>
          </nav>
        </Show>
        <ThemeButton class={styles.theme} />
        <Show when={authReady()}>
          <Show
            when={user()}
            fallback={
              <Button variant="pink" href="/login" class={styles.logIn}>
                Log in
              </Button>
            }
          >
            {(u) => <AccountMenu user={u()} onSignOut={() => void logOut()} />}
          </Show>
        </Show>
      </div>
    </header>
  )
}
