import { onCleanup, onMount, Show } from 'solid-js'
import Button from '../../components/Button'
import styles from './Lesson.module.css'

type OnwardProps = {
  /** The next stage; undefined on the last, which finishes the lesson instead. */
  next?: string
  saving: boolean
  onFinish: () => void
}

/**
 * The way on from a stage: Next, or Finish lesson on the last one. The second
 * is a button in the place of a link, so focus that was on the link is handed
 * to it rather than lost; focus anywhere else is left alone.
 */
export default function Onward(props: OnwardProps) {
  let handOver = false

  const Next = (link: { href: string }) => {
    let element: HTMLAnchorElement | undefined
    // Runs while the link is still on the page.
    onCleanup(() => (handOver = !!element && document.activeElement === element))
    return (
      <Button variant="soft" size="lg" class={styles.next} href={link.href} ref={(el: HTMLElement) => (element = el as HTMLAnchorElement)}>
        Next
      </Button>
    )
  }

  const Finish = () => {
    let element: HTMLButtonElement | undefined
    onMount(() => {
      // Without scrolling: a stage opens at its top.
      if (handOver) element?.focus({ preventScroll: true })
      handOver = false
    })
    return (
      <Button
        size="lg"
        class={`${styles.next} ${styles.finish}`}
        aria-disabled={props.saving}
        onClick={() => props.onFinish()}
        ref={(el: HTMLElement) => (element = el as HTMLButtonElement)}
      >
        {props.saving ? 'Saving…' : 'Finish lesson'}
      </Button>
    )
  }

  return (
    <>
      <Show when={props.next} fallback={<Finish />}>
        {(href) => <Next href={href()} />}
      </Show>
      {/* A button's new label isn't read out on its own. */}
      <span class="visually-hidden" role="status">
        {props.saving ? 'Saving the lesson' : ''}
      </span>
    </>
  )
}
