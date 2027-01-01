import { Show, splitProps, type JSX } from 'solid-js'
import styles from './Field.module.css'

type FieldProps = {
  /** Fixed, with `name`, since some password managers remember a field by them. */
  id: string
  name: string
  label: string
  value: string
  onValue: (value: string) => void
  /** Shown under the field, which it also marks as wrong. */
  error?: string
  /** Marks the field as wrong when the message is elsewhere on the card. */
  invalid?: boolean
  /** Across from the label, such as "Forgot password?". */
  action?: JSX.Element
  /** Inside the field, at its end. */
  trailing?: JSX.Element
} & Omit<JSX.InputHTMLAttributes<HTMLInputElement>, 'value' | 'id' | 'name' | 'class' | 'onInput'>

/** A labelled text field on the auth card. */
export default function Field(props: FieldProps) {
  const [local, input] = splitProps(props, ['id', 'label', 'value', 'onValue', 'error', 'invalid', 'action', 'trailing'])
  const wrong = () => !!local.error || !!local.invalid

  return (
    <div class={styles.field}>
      <div class={styles.head}>
        <label for={local.id} class={styles.label}>
          {local.label}
        </label>
        {local.action}
      </div>
      <div class={styles.box} classList={{ [styles.wrong]: wrong() }}>
        <input
          {...input}
          id={local.id}
          class={styles.input}
          value={local.value}
          onInput={(e) => local.onValue(e.currentTarget.value)}
          aria-invalid={wrong()}
          aria-describedby={local.error ? `${local.id}-error` : undefined}
        />
        {local.trailing}
      </div>
      <Show when={local.error}>
        <p id={`${local.id}-error`} class={styles.error} role="alert">
          {local.error}
        </p>
      </Show>
    </div>
  )
}
