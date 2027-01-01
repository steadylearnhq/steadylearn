import { For, Show, createEffect, createSignal, on, onCleanup, onMount, type JSX } from 'solid-js'
import styles from './Segmented.module.css'

/**
 * `count`, when given, follows the label, e.g. how many items the option shows.
 * `icon` goes before it, and stands alone below 1240px, where the label is left
 * to screen readers; give one to every option or to none.
 */
type Option<T> = { value: T; label: string; count?: number; icon?: () => JSX.Element }

type SegmentedProps<T> = {
  label: string
  /** Names the group for screen readers only. */
  hideLabel?: boolean
  options: Option<T>[]
  /** `md`, the default, is the design's; `sm` is a smaller one from before it. */
  size?: 'sm' | 'md'
  value: T
  onChange: (value: T) => void
}

/**
 * A labelled pill group where exactly one option is selected. The selection
 * is drawn as one pill that slides to the chosen option, rather than as each
 * option's own background.
 */
export default function Segmented<T>(props: SegmentedProps<T>) {
  let group!: HTMLDivElement
  const [thumb, setThumb] = createSignal<{ left: number; width: number }>()
  // The first placement snaps into position; only later changes slide.
  const [animated, setAnimated] = createSignal(false)

  const measure = () => {
    const selected = group.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!selected) return setThumb(undefined)
    // Rects rather than offsets, which round to whole pixels.
    const from = group.getBoundingClientRect().left - group.scrollLeft
    const { left, width } = selected.getBoundingClientRect()
    setThumb({ left: left - from, width })
  }

  onMount(() => {
    measure()
    // Option widths change as the web font loads and at the narrow breakpoint,
    // which a group that fills its row doesn't show in its own width.
    const observer = new ResizeObserver(measure)
    for (const element of [group, ...group.querySelectorAll('button')]) observer.observe(element)
    const frame = requestAnimationFrame(() => setAnimated(true))
    onCleanup(() => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    })
  })

  // Runs after the options' aria-pressed has been updated.
  createEffect(on(() => props.value, measure, { defer: true }))

  return (
    <div class={styles.field}>
      <span class={props.hideLabel ? 'visually-hidden' : styles.label}>{props.label}</span>
      <div
        ref={group}
        class={styles.group}
        classList={{ [styles.md]: props.size !== 'sm', [styles.icons]: props.options.some((o) => o.icon) }}
        role="group"
        aria-label={props.label}
      >
        <Show when={thumb()}>
          {(t) => (
            <span
              class={styles.thumb}
              classList={{ [styles.animated]: animated() }}
              style={{ width: `${t().width}px`, transform: `translateX(${t().left}px)` }}
              aria-hidden="true"
            />
          )}
        </Show>
        <For each={props.options}>
          {(o) => (
            <button
              type="button"
              aria-pressed={props.value === o.value}
              class={styles.option}
              onClick={() => props.onChange(o.value)}
            >
              {o.icon?.()}
              <span class={styles.text}>{o.label}</span>
              <Show when={o.count !== undefined}>
                <span class={styles.count}>{o.count}</span>
              </Show>
            </button>
          )}
        </For>
      </div>
    </div>
  )
}
