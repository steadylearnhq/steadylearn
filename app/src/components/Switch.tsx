import styles from './Switch.module.css'

type SwitchProps = {
  /** Names it for screen readers, the same as the text beside it. */
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
  class?: string
}

/** An on/off switch. The text beside it is the caller's. */
export default function Switch(props: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={props.checked}
      aria-label={props.label}
      disabled={props.disabled}
      class={`${styles.switch} ${props.class ?? ''}`}
      onClick={() => props.onChange(!props.checked)}
    >
      <SwitchTrack on={props.checked} />
    </button>
  )
}

/** Only how a switch looks, for a row that is itself the switch. */
export function SwitchTrack(props: { on: boolean }) {
  return <span class={styles.track} classList={{ [styles.on]: props.on }} aria-hidden="true" />
}
