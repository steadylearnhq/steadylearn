import { A, useLocation, useNavigate, useSearchParams } from '@solidjs/router'
import {
  autoSignIn,
  confirmResetPassword,
  confirmSignUp,
  resendSignUpCode,
  resetPassword,
  signIn,
  signInWithRedirect,
  signUp,
} from 'aws-amplify/auth'
import { createEffect, createSignal, on, Show } from 'solid-js'
import Button from '../../components/Button'
import PeekingCard from '../../components/pixel/PeekingCard'
import { HOME, safeRedirect } from '../../components/RouteGuards'
import { authMessage, errorName, rememberRedirect, user } from '../../lib/auth'
import { CHECKOUT_HREF } from '../../lib/billing'
import { track } from '../../lib/statsig'
import { usePageTitle } from '../../lib/title'
import AuthPage from './AuthPage'
import Field from './Field'
import styles from './Auth.module.css'

type Mode = 'login' | 'signup'
/**
 * `forgot` asks where to send a reset code. `confirm` takes the sign-up code
 * Cognito emails; `reset` takes a reset code and a new password, which Cognito
 * wants together.
 */
type Step = 'form' | 'forgot' | 'confirm' | 'reset'
type FieldName = 'name' | 'email' | 'password' | 'code'
/** What a request failed with, and the field to show it under when it is about one. */
type Failure = { text: string; field?: FieldName; login?: boolean }

const MIN_PASSWORD = 8
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// The errors that are about one field. The rest go under the heading.
const FIELD_OF: Record<string, FieldName> = {
  UsernameExistsException: 'email',
  InvalidPasswordException: 'password',
  CodeMismatchException: 'code',
  ExpiredCodeException: 'code',
}
// Names this page's own button; the account page shares the other wording.
const EXPIRED = 'That code has expired. Press “Try again” for a new one.'
const WRONG_LOGIN = ['NotAuthorizedException', 'UserNotFoundException']

export default function Auth() {
  const location = useLocation()
  const navigate = useNavigate()
  const mode = (): Mode => (location.pathname.startsWith('/signup') ? 'signup' : 'login')
  const isLogin = () => mode() === 'login'
  // Set by RequireAuth when a signed-out visitor hits a members-only page.
  const [params] = useSearchParams<{ redirect?: string }>()
  const next = () => safeRedirect(params.redirect, HOME)
  // Switching between log in and sign up keeps where to go after.
  const otherMode = () => {
    const path = isLogin() ? '/signup' : '/login'
    return params.redirect ? `${path}?redirect=${encodeURIComponent(params.redirect)}` : path
  }

  const [step, setStep] = createSignal<Step>('form')
  // Whether the password field is choosing a new password rather than checking one.
  const newPw = () => (step() === 'form' ? !isLogin() : step() === 'reset')

  const [name, setName] = createSignal('')
  const [email, setEmail] = createSignal('')
  const [password, setPassword] = createSignal('')
  const [password2, setPassword2] = createSignal('')
  const [code, setCode] = createSignal('')
  const [show, setShow] = createSignal(false)
  const [focused, setFocused] = createSignal<FieldName>()
  const [tried, setTried] = createSignal(false)
  const [loading, setLoading] = createSignal(false)
  // Signing up ends on a welcome screen; logging in goes straight on.
  const [signedUp, setSignedUp] = createSignal(false)
  const [loggedIn, setLoggedIn] = createSignal(false)
  const [notice, setNotice] = createSignal('')
  const [failure, setFailure] = createSignal<Failure>()

  usePageTitle(() => {
    if (signedUp()) return 'You’re in'
    if (step() === 'confirm') return 'Confirm your email'
    if (step() !== 'form') return 'Reset password'
    return isLogin() ? 'Log in' : 'Sign up'
  })

  // Switching between log in and sign up keeps name and email, drops the rest.
  createEffect(
    on(
      mode,
      () => {
        setStep('form')
        setTried(false)
        setNotice('')
        setFailure(undefined)
        setPassword('')
        setPassword2('')
        setCode('')
        setShow(false)
        setFocused(undefined)
      },
      { defer: true },
    ),
  )

  const emailOk = () => EMAIL_RE.test(email().trim())
  const failed = (field: FieldName) => (failure()?.field === field ? failure()!.text : '')
  const nameErr = () => (tried() && !name().trim() ? 'Enter your full name.' : '')
  const emailErr = () => {
    if (tried() && !email().trim()) return 'Enter your email.'
    if (tried() && !emailOk()) return 'That doesn’t look like an email.'
    return failed('email')
  }
  const pwErr = () => {
    if (tried() && !password()) return newPw() ? 'Choose a password.' : 'Enter your password.'
    if (tried() && newPw() && password().length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`
    return failed('password')
  }
  const pw2Err = () => {
    if (!tried()) return ''
    if (!password2()) return 'Repeat your password.'
    return !pwErr() && password2() !== password() ? 'The passwords don’t match.' : ''
  }
  const codeErr = () => (tried() && !code().trim() ? 'Enter the code from the email.' : failed('code'))

  // The animal follows what is typed, and covers its eyes for a password, or
  // opens one when the password is shown.
  const face = () => {
    const at = focused()
    if (!at) return 'front'
    if (at === 'password') return show() ? 'peek' : 'shut'
    if (at === 'code') return code().length < 3 ? 'left' : 'right'
    return (at === 'name' ? name() : email()).length < 12 ? 'left' : 'right'
  }
  const watch = (field: FieldName) => ({ onFocus: () => setFocused(field), onBlur: () => setFocused(undefined) })

  // What the last request said no longer holds once the form changes.
  const edit = (set: (value: string) => void) => (value: string) => {
    set(value)
    setFailure(undefined)
  }

  // On a phone the message can be above the screen when the form is sent.
  let card: HTMLDivElement | undefined
  const showError = () => card?.querySelector('[role="alert"]')?.scrollIntoView({ block: 'nearest' })

  // The control just used is gone after a change of step, so focus goes to the
  // next one's first field, or to the heading where there is none. Arriving on
  // the page moves nothing.
  let welcome: HTMLHeadingElement | undefined
  createEffect(
    on(
      [step, signedUp],
      () => (signedUp() ? welcome : card?.querySelector<HTMLInputElement>('input:not([readonly])'))?.focus(),
      { defer: true },
    ),
  )

  // Runs one Cognito request. A thrown error becomes the message under the
  // heading or the field it is about; anything else is up to `task`.
  const run = async (task: () => Promise<unknown>) => {
    setLoading(true)
    setNotice('')
    setFailure(undefined)
    try {
      await task()
    } catch (error) {
      // Signed in in another tab while this one sat open: nothing is wrong.
      if (errorName(error) === 'UserAlreadyAuthenticatedException') setLoggedIn(true)
      else {
        const login = step() === 'form' && isLogin() && WRONG_LOGIN.includes(errorName(error))
        const text = errorName(error) === 'ExpiredCodeException' ? EXPIRED : authMessage(error)
        setFailure({ text, field: FIELD_OF[errorName(error)], login })
        showError()
      }
    } finally {
      setLoading(false)
    }
  }

  const username = () => email().trim()

  const goTo = (next: Step, message: string) => {
    setTried(false)
    setCode('')
    setShow(false)
    setFocused(undefined)
    setNotice(message)
    // Last, since it moves focus to the new step's field.
    setStep(next)
  }

  // Cognito doesn't email a code when an unconfirmed account tries to log in, so ask for one.
  const toConfirm = async () => {
    await resendSignUpCode({ username: username() })
    goTo('confirm', '')
  }

  // A pool without "prevent user existence errors" says when an email has no
  // account. Going on as if the code was sent keeps that from the visitor.
  const sendResetCode = () =>
    resetPassword({ username: username() }).catch((error) => {
      if (errorName(error) !== 'UserNotFoundException') throw error
    })

  const toReset = async () => {
    await sendResetCode()
    setPassword('')
    goTo('reset', '')
  }

  const logIn = async () => {
    const { isSignedIn, nextStep } = await signIn({ username: username(), password: password() })
    if (isSignedIn) return setLoggedIn(true)
    if (nextStep.signInStep === 'CONFIRM_SIGN_UP') return toConfirm()
    if (nextStep.signInStep === 'RESET_PASSWORD') return toReset()
    // MFA or a forced password change: the pool isn't set up for either, so there is no screen for them.
    setFailure({ text: 'This account needs a sign-in step we don’t support yet.' })
    showError()
  }

  // A new account, counted for the sign-up funnel. Google sign-ups come back
  // through a redirect that looks like any other sign-in, so only email ones count.
  const finishSignUp = () => {
    track('sign_up', { method: 'email' })
    setSignedUp(true)
  }

  const register = async () => {
    const { nextStep } = await signUp({
      username: username(),
      password: password(),
      options: { userAttributes: { email: username(), name: name().trim() }, autoSignIn: true },
    })
    if (nextStep.signUpStep === 'CONFIRM_SIGN_UP') return goTo('confirm', '')
    if (nextStep.signUpStep === 'COMPLETE_AUTO_SIGN_IN') await autoSignIn()
    else await signIn({ username: username(), password: password() })
    finishSignUp()
  }

  const confirm = async () => {
    const { nextStep } = await confirmSignUp({ username: username(), confirmationCode: code().trim() })
    // Sign-up arms auto sign-in; an unconfirmed login attempt doesn't, but its password is still here.
    if (nextStep.signUpStep === 'COMPLETE_AUTO_SIGN_IN') await autoSignIn()
    else await signIn({ username: username(), password: password() })
    finishSignUp()
  }

  const saveNewPassword = async () => {
    await confirmResetPassword({
      username: username(),
      confirmationCode: code().trim(),
      newPassword: password(),
    }).catch((error) => {
      // No account, so no code could be right: say what a wrong one gets.
      throw errorName(error) === 'UserNotFoundException' ? Object.assign(new Error(), { name: 'CodeMismatchException' }) : error
    })
    await logIn()
  }

  const submit = (e: SubmitEvent) => {
    e.preventDefault()
    if (loading()) return
    const ok = {
      form: () =>
        emailOk() &&
        password() &&
        (isLogin() || (name().trim() && password().length >= MIN_PASSWORD && password2() === password())),
      forgot: emailOk,
      confirm: () => code().trim(),
      reset: () => code().trim() && password().length >= MIN_PASSWORD,
    }[step()]()
    if (!ok) {
      setTried(true)
      showError()
      return
    }
    void run({ form: isLogin() ? logIn : register, forgot: toReset, confirm, reset: saveNewPassword }[step()])
  }

  // The browser leaves for Cognito's hosted UI and comes back to /external-auth.
  const google = () =>
    !loading() &&
    run(() => {
      if (params.redirect) rememberRedirect(next())
      return signInWithRedirect({ provider: 'Google' })
    })

  const forgot = () => {
    goTo('forgot', '')
    setFailure(undefined)
  }

  const resend = () =>
    run(async () => {
      if (step() === 'reset') await sendResetCode()
      else await resendSignUpCode({ username: username() })
      setNotice('A new code is on its way.')
    })

  const back = () => {
    goTo('form', '')
    setFailure(undefined)
    setPassword('')
    setPassword2('')
  }

  // A member who logs in goes on to the dashboard, or the page that sent them,
  // once the session signal has caught up, so RequireAuth there lets them in.
  createEffect(() => {
    if (loggedIn() && user()) navigate(next(), { replace: true })
  })

  /** The page `next` opens, without its query, hash or last slash. */
  const nextPage = () => next().replace(/[?#].*/, '').replace(/(.)\/$/, '$1')
  const paying = () => nextPage() === CHECKOUT_HREF
  /** The welcome's button, which says where `next` goes. */
  const onward = () => {
    if (paying()) return 'Continue to checkout'
    if (nextPage() === HOME) return 'Go to your home'
    return /^\/courses\/[^/]+$/.test(nextPage()) ? 'Go to the course' : 'Continue'
  }

  const heading = () => {
    if (step() === 'forgot') return 'Reset your password'
    if (step() !== 'form') return 'Check your email'
    return isLogin() ? 'Log in' : 'Sign up'
  }
  const text = () => {
    if (step() === 'forgot') return 'We will email you a code to choose a new one.'
    if (step() === 'confirm') return `We sent a code to ${username()}.`
    // Said the same way whether or not the account exists, so it doesn't reveal which emails are registered.
    if (step() === 'reset') return `If ${username()} has an account, the code is on its way.`
    if (isLogin()) return ''
    return paying() ? 'The next step is the payment.' : 'The full Estimation course is free.'
  }
  const submitLabel = () => {
    if (step() === 'forgot') return loading() ? 'Sending…' : 'Send the code'
    if (step() === 'confirm') return loading() ? 'Confirming…' : 'Confirm email'
    if (step() === 'reset') return loading() ? 'Saving…' : 'Save and log in'
    if (isLogin()) return loading() ? 'Logging in…' : 'Log in'
    return loading() ? 'Signing up…' : 'Sign up'
  }
  const showLabel = () => `${show() ? 'Hide' : 'Show'} ${step() === 'form' && !isLogin() ? 'both passwords' : 'password'}`

  return (
    <AuthPage>
      <Show
        when={!signedUp()}
        fallback={
          <PeekingCard animal="frog" sitting>
            <h1 ref={welcome} class={styles.title} tabIndex={-1}>
              You’re in
            </h1>
            <p class={styles.text}>Your email is confirmed. You can start your first lesson now.</p>
            <div class={styles.actions}>
              <Button size="lg" href={next()}>
                {onward()}
              </Button>
            </div>
          </PeekingCard>
        }
      >
        <PeekingCard animal={isLogin() ? 'rabbit' : 'frog'} face={face()}>
          <div ref={card}>
            <h1 class={styles.title}>{heading()}</h1>
            <Show when={text()}>
              <p class={styles.text}>{text()}</p>
            </Show>
            <Show when={notice()}>
              <p class={styles.notice} role="status">
                {notice()}
              </p>
            </Show>
            <Show when={failure() && !failure()!.field}>
              <p class={styles.failure} role="alert">
                {failure()!.text}
              </p>
            </Show>

            <Show when={step() === 'form' && isLogin()}>
              <button type="button" class={styles.google} onClick={google}>
                <GoogleIcon />
                Continue with Google
              </button>
              <div class={styles.or}>or</div>
            </Show>

            <form onSubmit={submit} noValidate>
              <Show when={step() === 'form' && !isLogin()}>
                <Field
                  id="auth-name"
                  name="name"
                  label="Full name"
                  type="text"
                  autocomplete="name"
                  placeholder="Your full name"
                  value={name()}
                  onValue={edit(setName)}
                  error={nameErr()}
                  {...watch('name')}
                />
              </Show>

              <Show when={step() === 'form' || step() === 'forgot'}>
                <Field
                  id="auth-email"
                  name="email"
                  label="Email"
                  type="email"
                  autocomplete="email"
                  placeholder="you@example.com"
                  value={email()}
                  onValue={edit(setEmail)}
                  error={emailErr()}
                  invalid={failure()?.login}
                  {...watch('email')}
                />
              </Show>

              {/* Tells password managers whose new password this is. */}
              <Show when={step() === 'reset'}>
                <input
                  id="auth-username"
                  name="username"
                  type="text"
                  autocomplete="username"
                  class="visually-hidden"
                  value={username()}
                  readOnly
                  tabIndex={-1}
                  aria-hidden="true"
                />
              </Show>

              <Show when={step() === 'confirm' || step() === 'reset'}>
                <Field
                  id="auth-code"
                  name="code"
                  label="Code"
                  type="text"
                  inputmode="numeric"
                  autocomplete="one-time-code"
                  placeholder="123456"
                  value={code()}
                  onValue={edit(setCode)}
                  error={codeErr()}
                  {...watch('code')}
                />
              </Show>

              <Show when={step() === 'form' || step() === 'reset'}>
                <Field
                  id="auth-password"
                  name="password"
                  label={step() === 'reset' ? 'New password' : 'Password'}
                  type={show() ? 'text' : 'password'}
                  autocomplete={newPw() ? 'new-password' : 'current-password'}
                  placeholder={newPw() ? `At least ${MIN_PASSWORD} characters` : 'Your password'}
                  value={password()}
                  onValue={edit(setPassword)}
                  error={pwErr()}
                  invalid={failure()?.login}
                  {...watch('password')}
                  action={
                    <Show when={step() === 'form' && isLogin()}>
                      <button type="button" class={styles.forgot} onClick={() => !loading() && forgot()}>
                        Forgot password?
                      </button>
                    </Show>
                  }
                  trailing={
                    <button
                      type="button"
                      class={styles.show}
                      // Keeps the cursor, and the animal's eyes, in the field.
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setShow(!show())}
                      aria-label={showLabel()}
                    >
                      {show() ? 'Hide' : 'Show'}
                    </button>
                  }
                />
              </Show>

              <Show when={step() === 'form' && !isLogin()}>
                <Field
                  id="auth-password-repeat"
                  name="password-repeat"
                  label="Repeat password"
                  type={show() ? 'text' : 'password'}
                  autocomplete="new-password"
                  placeholder="The same password"
                  value={password2()}
                  onValue={edit(setPassword2)}
                  error={pw2Err()}
                  {...watch('password')}
                />
              </Show>

              <div class={styles.actions}>
                <Button type="submit" size="lg" class={loading() ? styles.loading : undefined} aria-disabled={loading()}>
                  {submitLabel()}
                </Button>
                <Show when={step() === 'confirm' || step() === 'reset'}>
                  <Button variant="soft" size="lg" onClick={() => !loading() && back()}>
                    {isLogin() ? 'Back to log in' : 'Back to sign up'}
                  </Button>
                </Show>
              </div>
            </form>
          </div>
        </PeekingCard>

        <Show
          when={step() === 'form'}
          fallback={
            <p class={styles.side}>
              {step() === 'forgot' ? 'Remembered it?' : 'Nothing came?'}{' '}
              <button type="button" class={styles.link} onClick={() => !loading() && (step() === 'forgot' ? back() : resend())}>
                {step() === 'forgot' ? 'Log in' : 'Try again'}
              </button>
            </p>
          }
        >
          <p class={styles.side}>
            {isLogin() ? 'New here?' : 'Have an account?'}{' '}
            <A href={otherMode()} class={styles.link}>
              {isLogin() ? 'Sign up' : 'Log in'}
            </A>
          </p>
          <Show when={!isLogin()}>
            {/* In a new tab, so a half-filled form isn't lost. */}
            <p class={styles.legal}>
              By signing up you agree to the{' '}
              <a href="/terms" target="_blank">
                Terms
              </a>{' '}
              and{' '}
              <a href="/privacy" target="_blank">
                Privacy Policy
              </a>
              .
            </p>
          </Show>
        </Show>
      </Show>
    </AuthPage>
  )
}

function GoogleIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}
