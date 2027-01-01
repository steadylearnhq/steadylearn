import styles from './Progress.module.css'

type ProgressProps = {
  /** From 0 to 100. */
  value: number
  /** `md` is 8px tall, for a row; `lg` is 10px, for a card or a panel. */
  size?: 'md' | 'lg'
  /** Names it for screen readers, e.g. "Course progress". Leave it out when the numbers are written beside it. */
  label?: string
  class?: string
}

/** A progress bar in the colour of the subject around it. */
export default function Progress(props: ProgressProps) {
  return (
    <span
      class={`${styles.track} ${props.size === 'lg' ? styles.lg : ''} ${props.class ?? ''}`}
      role={props.label ? 'progressbar' : undefined}
      aria-label={props.label}
      aria-valuemin={props.label ? 0 : undefined}
      aria-valuemax={props.label ? 100 : undefined}
      aria-valuenow={props.label ? props.value : undefined}
      aria-hidden={props.label ? undefined : 'true'}
    >
      <span class={styles.fill} style={{ width: `${props.value}%` }} />
    </span>
  )
}
