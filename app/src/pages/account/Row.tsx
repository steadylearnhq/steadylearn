import { createUniqueId, onMount, Show, type JSX } from 'solid-js'
import Button from '../../components/Button'
import styles from './Account.module.css'

/** A titled group of rows. */
export function Card(props: { title: string; children: JSX.Element }) {
  const id = createUniqueId()
  return (
    <section class={styles.card} aria-labelledby={id}>
      <h2 id={id} class={styles.cardTitle}>
        {props.title}
      </h2>
      <div class={styles.rows}>{props.children}</div>
    </section>
  )
}

/** One line of a card: what it is, and the control at its end. */
export function Row(props: {
  label?: string
  value: JSX.Element
  note?: JSX.Element
  /** Shows the note as something gone wrong. */
  alert?: boolean
  /** What went wrong with the row's own control, read out as it appears. */
  failure?: string
  /** Puts the control under the text on a phone, for a long note. */
  stacked?: boolean
  children?: JSX.Element
}) {
  return (
    <div class={styles.row}>
      <div class={styles.line} classList={{ [styles.stacked]: props.stacked }}>
        <div class={styles.lineText}>
          <Show when={props.label}>
            <p class={styles.dim}>{props.label}</p>
          </Show>
          <p class={styles.value}>{props.value}</p>
          <Show when={props.note}>
            <p class={styles.dim} classList={{ [styles.alert]: props.alert }}>
              {props.note}
            </p>
          </Show>
          <Show when={props.failure}>
            <p class={`${styles.dim} ${styles.alert}`} role="alert">
              {props.failure}
            </p>
          </Show>
        </div>
        {props.children}
      </div>
    </div>
  )
}

/** A row opened to ask before something ends. */
export function Ask(props: {
  title: string
  text: string
  yes: string
  no: string
  busy: boolean
  onYes: () => void
  onNo: () => void
}) {
  const id = createUniqueId()
  let root!: HTMLDivElement
  // The button that opened it is gone, so the keyboard carries on from here.
  onMount(() => root.focus({ preventScroll: true }))

  return (
    <div class={styles.row}>
      <div
        ref={root}
        class={styles.ask}
        role="group"
        aria-labelledby={id}
        aria-describedby={`${id}-text`}
        tabindex="-1"
        onKeyDown={(e) => e.key === 'Escape' && !props.busy && props.onNo()}
      >
        <p id={id} class={styles.askTitle}>
          {props.title}
        </p>
        <p id={`${id}-text`} class={styles.askText}>
          {props.text}
        </p>
        <div class={styles.buttons}>
          <Button size="lg" aria-disabled={props.busy} onClick={() => !props.busy && props.onYes()}>
            {props.yes}
          </Button>
          <Button variant="soft" size="lg" aria-disabled={props.busy} onClick={() => !props.busy && props.onNo()}>
            {props.no}
          </Button>
        </div>
      </div>
    </div>
  )
}

/** A row opened to change what it says. */
export function EditForm(props: {
  label: string
  intro?: string
  submit: string
  busy: boolean
  /** What went wrong that isn't about one field. */
  failure: string
  onSubmit: () => void
  onCancel: () => void
  /** One more way out, beside the buttons. */
  extra?: JSX.Element
  children: JSX.Element
}) {
  return (
    <div class={styles.row}>
      <form
        class={styles.form}
        aria-label={props.label}
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          if (!props.busy) props.onSubmit()
        }}
        onKeyDown={(e) => e.key === 'Escape' && !props.busy && props.onCancel()}
      >
        <Show when={props.intro}>
          <p class={styles.intro}>{props.intro}</p>
        </Show>
        {props.children}
        <Show when={props.failure}>
          <p class={styles.error} role="alert">
            {props.failure}
          </p>
        </Show>
        <div class={styles.buttons}>
          <Button type="submit" size="lg" aria-disabled={props.busy}>
            {props.submit}
          </Button>
          <Button variant="soft" size="lg" aria-disabled={props.busy} onClick={() => !props.busy && props.onCancel()}>
            Cancel
          </Button>
          {props.extra}
        </div>
      </form>
    </div>
  )
}

type FieldProps = {
  id: string
  label: string
  value: string
  onInput: (value: string) => void
  error?: string
  /** Takes the keyboard when it appears. */
  first?: boolean
} & Pick<JSX.InputHTMLAttributes<HTMLInputElement>, 'type' | 'autocomplete' | 'inputmode'>

export function Field(props: FieldProps) {
  let input!: HTMLInputElement
  onMount(() => props.first && input.focus({ preventScroll: true }))

  return (
    <div class={styles.field}>
      <label for={props.id} class={styles.fieldLabel}>
        {props.label}
      </label>
      <input
        ref={input}
        id={props.id}
        class={styles.input}
        type={props.type ?? 'text'}
        autocomplete={props.autocomplete}
        inputmode={props.inputmode}
        spellcheck={false}
        value={props.value}
        onInput={(e) => props.onInput(e.currentTarget.value)}
        aria-invalid={!!props.error}
        aria-describedby={props.error ? `${props.id}-error` : undefined}
      />
      <Show when={props.error}>
        <p id={`${props.id}-error`} class={styles.error} role="alert">
          {props.error}
        </p>
      </Show>
    </div>
  )
}
