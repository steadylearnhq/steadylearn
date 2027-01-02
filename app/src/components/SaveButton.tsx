import { keepFocus } from '../lib/follow'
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
 * When the click takes the course off the page, focus goes to the next save button,
 * else the one before, else the filter that listed it.
 */
export default function SaveButton(props: SaveButtonProps) {
  const inactive = () => !!props.waiting || isSaving(props.courseId)
  const save = () => {
    const all = [...document.querySelectorAll<HTMLElement>('main [id^="save-"]')]
    const at = all.findIndex((b) => b.id === `save-${props.courseId}`)
    const nearest = [...all.slice(at + 1), ...all.slice(0, at).reverse()]
    keepFocus(
      () => void setSaved(props.courseId, !props.saved),
      () => nearest.find((b) => b.isConnected) ?? document.querySelector<HTMLElement>('main [role="group"] [aria-pressed="true"]'),
    )
  }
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
      // When a course goes, the next one's button takes the focus and may land under the pointer, so
      // the rest of a double-click, or of holding Enter, would take that one off too.
      onClick={(e: MouseEvent) => e.detail < 2 && !inactive() && save()}
      onKeyDown={(e: KeyboardEvent) => e.repeat && e.key === 'Enter' && e.preventDefault()}
    >
      <svg class={styles.icon} width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6 3.5h12v17l-6-4.5-6 4.5z" />
      </svg>
      {props.title ? null : props.saved ? 'Saved' : 'Save for later'}
    </Button>
  )
}
