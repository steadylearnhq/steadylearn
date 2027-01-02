import { isSaving, setSaved } from '../lib/saved'
import Button from './Button'
import styles from './SaveButton.module.css'

type SaveButtonProps = {
  courseId: string
  saved: boolean
  /** The course's title, for the button on its card or row: only the icon shows, and the title goes in its label. */
  title?: string
  /** Holds its place, inactive, until it's known whether the course is saved. */
  waiting?: boolean
  class?: string
}

/**
 * Saves a course for later, or takes it back. It is never `disabled`, which
 * would drop the keyboard's focus; `keepFocus` in `lib/follow.ts` finds it by its id.
 */
export default function SaveButton(props: SaveButtonProps) {
  const inactive = () => !!props.waiting || isSaving(props.courseId)
  return (
    <Button
      variant={props.title ? 'plain' : 'card'}
      size={props.title ? 'sm' : 'lg'}
      id={`save-${props.courseId}`}
      class={props.class}
      classList={{ [styles.iconOnly]: !!props.title, [styles.waiting]: props.waiting }}
      aria-label={props.title ? `Save ${props.title} for later` : undefined}
      aria-pressed={props.saved}
      aria-disabled={inactive()}
      onClick={() => !inactive() && void setSaved(props.courseId, !props.saved)}
    >
      <svg class={styles.icon} width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6 3.5h12v17l-6-4.5-6 4.5z" />
      </svg>
      {props.title ? null : props.saved ? 'Saved' : 'Save for later'}
    </Button>
  )
}
