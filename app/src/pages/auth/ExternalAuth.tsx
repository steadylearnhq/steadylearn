import { useNavigate } from '@solidjs/router'
import { fetchAuthSession } from 'aws-amplify/auth'
import { onMount } from 'solid-js'
import PeekingCard from '../../components/pixel/PeekingCard'
import { HOME, safeRedirect } from '../../components/RouteGuards'
import { takeRememberedRedirect } from '../../lib/auth'
import { usePageTitle } from '../../lib/title'
import AuthPage from './AuthPage'
import styles from './Auth.module.css'

/**
 * Where Cognito's hosted UI lands after "Continue with Google". The OAuth
 * listener in lib/auth trades the code in the URL for tokens; fetchAuthSession
 * waits for that exchange, so awaiting it once tells us whether it worked.
 * The hosted UI round trip drops ?redirect=, so the page that asked for one
 * kept it before leaving, and this lands there, or on the dashboard.
 */
export default function ExternalAuth() {
  usePageTitle('Signing in')
  const navigate = useNavigate()

  onMount(() => {
    fetchAuthSession()
      .then((session) => navigate(session.tokens ? safeRedirect(takeRememberedRedirect(), HOME) : '/login', { replace: true }))
      .catch(() => navigate('/login', { replace: true }))
  })

  return (
    <AuthPage>
      <PeekingCard animal="rabbit" face="shut">
        <h1 class={styles.title} role="status">
          Signing you in…
        </h1>
      </PeekingCard>
    </AuthPage>
  )
}
