import { createSignal, Match, Show, Switch } from 'solid-js'
import Button from '../../components/Button'
import { errorName, type User } from '../../lib/auth'
import { changeEmail, changeName, changePassword, confirmEmail, isWrongPassword, profileMessage, sendEmailCode } from '../../lib/profile'
import type { RowId } from './Account'
import styles from './Account.module.css'
import { Card, EditForm, Field, Row } from './Row'

const MIN_PASSWORD = 8
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type FieldId = 'name' | 'mail' | 'code' | 'old' | 'pass'
type Errors = Partial<Record<FieldId | 'form', string>>

/** Which field of the open form an error is about; the rest are shown above its buttons. */
const FIELD_OF: Record<string, FieldId> = {
  AliasExistsException: 'mail',
  UsernameExistsException: 'mail',
  CodeDeliveryFailureException: 'mail',
  InvalidPasswordException: 'pass',
  PasswordHistoryPolicyViolationException: 'pass',
  CodeMismatchException: 'code',
  ExpiredCodeException: 'code',
}

type ProfileCardProps = {
  user: User
  open: RowId | null
  onOpen: (row: RowId) => void
  /** Closes the open row, with what to confirm when something was saved. */
  onClose: (saved?: string) => void
}

/**
 * The member's name, email and password, each changed in place in Cognito. A
 * new email is confirmed with a code. Someone who signs in with Google changes
 * theirs at Google, so they only see what it says.
 */
export default function ProfileCard(props: ProfileCardProps) {
  const [draft, setDraft] = createSignal<Record<FieldId, string>>({ name: '', mail: '', code: '', old: '', pass: '' })
  const [errors, setErrors] = createSignal<Errors>({})
  const [busy, setBusy] = createSignal(false)
  // The address a code went to, while the email row asks for it.
  const [codeTo, setCodeTo] = createSignal<string>()
  const [resent, setResent] = createSignal(false)

  // Without a name in Cognito, the app calls the member by their email.
  const name = () => (props.user.name === props.user.email ? '' : props.user.name)

  const openRow = (row: RowId) => {
    setDraft({ name: name(), mail: props.user.email, code: '', old: '', pass: '' })
    setErrors({})
    setCodeTo(undefined)
    setResent(false)
    props.onOpen(row)
  }

  const fail = (found: Errors) => {
    setErrors(found)
    const first = (['name', 'mail', 'code', 'old', 'pass'] as const).find((id) => found[id])
    if (first) document.getElementById(`my-${first}`)?.focus()
  }

  const field = (id: FieldId) => ({
    id: `my-${id}`,
    get value() {
      return draft()[id]
    },
    get error() {
      return errors()[id]
    },
    onInput: (value: string) => {
      setDraft((d) => ({ ...d, [id]: value }))
      setErrors({})
    },
  })

  /** Runs one change, putting what Cognito objects to beside the field it's about. */
  const run = async (task: () => Promise<unknown>) => {
    setErrors({})
    setResent(false)
    setBusy(true)
    let failed: Errors | undefined
    try {
      await task()
    } catch (error) {
      const message = profileMessage(error)
      const id = isWrongPassword(error) ? 'old' : FIELD_OF[errorName(error)]
      if (isWrongPassword(error)) failed = { old: 'That isn’t your current password.' }
      else failed = id && document.getElementById(`my-${id}`) ? { [id]: message } : { form: message }
    }
    setBusy(false)
    if (failed) fail(failed)
  }

  const saveName = () => {
    const next = draft().name.trim()
    if (!next) return fail({ name: 'Enter your full name.' })
    if (next === name()) return props.onClose()
    void run(async () => {
      await changeName(next)
      props.onClose('Saved.')
    })
  }

  const saveEmail = () => {
    const next = draft().mail.trim()
    if (!EMAIL_RE.test(next)) return fail({ mail: next ? 'That doesn’t look like an email.' : 'Enter your email.' })
    if (next === props.user.email && !props.user.emailUnconfirmed) return props.onClose()
    void run(async () => {
      if ((await changeEmail(next)) === 'done') props.onClose('Saved.')
      else setCodeTo(next)
    })
  }

  // An address left unconfirmed by an earlier change: send it a code and ask for it.
  const askCode = () => {
    if (props.open) props.onClose()
    void run(async () => {
      await sendEmailCode()
      openRow('mail')
      setCodeTo(props.user.email)
    })
  }

  const resend = () =>
    void run(async () => {
      const to = codeTo()!
      // Changing to the same address again is what sends a new one its code.
      if (to === props.user.email) await sendEmailCode()
      else await changeEmail(to)
      setResent(true)
    })

  const saveCode = () => {
    const code = draft().code.trim()
    if (!code) return fail({ code: 'Enter the code from the email.' })
    void run(async () => {
      await confirmEmail(codeTo()!, code)
      props.onClose('Saved.')
    })
  }

  const savePassword = () => {
    const { old, pass } = draft()
    const found: Errors = {}
    if (!old) found.old = 'Enter your current password.'
    if (pass.length < MIN_PASSWORD) found.pass = pass ? `Use at least ${MIN_PASSWORD} characters.` : 'Choose a password.'
    if (found.old || found.pass) return fail(found)
    void run(async () => {
      await changePassword(old, pass)
      props.onClose('Your password is changed.')
    })
  }

  const form = () => ({ busy: busy(), failure: errors().form ?? '', onCancel: () => props.onClose() })
  const change = (row: RowId, what: string) => (
    <Show when={!props.user.provider}>
      <Button id={`row-${row}`} variant="soft" size="sm" aria-label={`Change your ${what}`} onClick={() => !busy() && openRow(row)}>
        Change
      </Button>
    </Show>
  )

  return (
    <Card title="Profile">
      <Show
        when={props.open === 'name'}
        fallback={
          <Row label="Full name" value={name() || 'Not set'}>
            {change('name', 'name')}
          </Row>
        }
      >
        <EditForm label="Change your name" submit={busy() ? 'Saving…' : 'Save'} onSubmit={saveName} {...form()}>
          <Field {...field('name')} label="Full name" autocomplete="name" first />
        </EditForm>
      </Show>

      <Switch
        fallback={
          <Row
            label="Email"
            value={props.user.email}
            note={
              props.user.provider
                ? `You log in with ${props.user.provider}. Change your name or email there.`
                : props.open === null && errors().form
                  ? errors().form
                  : props.user.emailUnconfirmed
                    ? 'Not confirmed yet'
                    : undefined
            }
            alert={!props.user.provider}
          >
            <Show when={props.user.emailUnconfirmed}>
              <Button variant="primary" size="sm" aria-label="Confirm your email" aria-disabled={busy()} onClick={() => !busy() && askCode()}>
                {busy() && props.open === null ? 'Sending…' : 'Confirm'}
              </Button>
            </Show>
            {change('mail', 'email')}
          </Row>
        }
      >
        <Match when={props.open === 'mail' && codeTo()}>
          {(to) => (
            <EditForm
              label="Confirm your email"
              intro={`We sent a code to ${to()}. Enter it to confirm the address.`}
              submit={busy() ? 'Confirming…' : 'Confirm'}
              onSubmit={saveCode}
              extra={
                <Button variant="plain" size="lg" aria-disabled={busy()} onClick={() => !busy() && resend()}>
                  Send a new code
                </Button>
              }
              {...form()}
            >
              <Field {...field('code')} label="Code" inputmode="numeric" autocomplete="one-time-code" first />
              <p class={styles.sent} role="status">
                {resent() ? 'A new code is on its way.' : ''}
              </p>
            </EditForm>
          )}
        </Match>
        <Match when={props.open === 'mail'}>
          <EditForm label="Change your email" submit={busy() ? 'Saving…' : 'Save'} onSubmit={saveEmail} {...form()}>
            <Field {...field('mail')} label="Email" type="email" autocomplete="email" first />
          </EditForm>
        </Match>
      </Switch>

      <Show when={!props.user.provider}>
        <Show
          when={props.open === 'pass'}
          fallback={
            <Row label="Password" value={<span aria-hidden="true">••••••••••</span>}>
              {change('pass', 'password')}
            </Row>
          }
        >
          <EditForm label="Change your password" submit={busy() ? 'Saving…' : 'Save'} onSubmit={savePassword} {...form()}>
            <Field {...field('old')} label="Current password" type="password" autocomplete="current-password" first />
            <Field {...field('pass')} label="New password" type="password" autocomplete="new-password" />
          </EditForm>
        </Show>
      </Show>
    </Card>
  )
}
