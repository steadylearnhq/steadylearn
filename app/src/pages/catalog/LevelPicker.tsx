import { createEffect, createSignal, createUniqueId, For, onCleanup, Show } from 'solid-js'
import { LEVELS, type Level } from '../../data/catalog'
import { Chevron, LevelBars, Tick } from './icons'
import styles from './LevelPicker.module.css'

const OPTIONS: { id: Level | undefined; label: string }[] = [{ id: undefined, label: 'Any level' }, ...LEVELS]

/**
 * The level filter, a select-only combobox: focus stays on the button, and the
 * arrows, Home, End and letters move through the list. Enter or Space picks,
 * Escape or leaving closes it unchanged. A letter picks at once while it is
 * closed, as a native select does.
 */
export default function LevelPicker(props: { value: Level | undefined; onChange: (level: Level | undefined) => void }) {
  let root!: HTMLDivElement
  let button!: HTMLButtonElement
  const id = createUniqueId()
  const optionId = (i: number) => `${id}-${i}`
  const [open, setOpen] = createSignal(false)
  const [active, setActive] = createSignal(0)
  const selected = () => OPTIONS.findIndex((o) => o.id === props.value)

  const show = () => {
    setActive(selected())
    setOpen(true)
    // Safari doesn't focus a button that is clicked.
    button.focus({ preventScroll: true })
  }
  const pick = (i: number) => {
    setOpen(false)
    props.onChange(OPTIONS[i].id)
  }

  // The next option starting with a letter, after the current one and round to the top.
  const startingWith = (letter: string) => {
    const from = open() ? active() : selected()
    for (let n = 1; n <= OPTIONS.length; n++) {
      const i = (from + n) % OPTIONS.length
      if (OPTIONS[i].label.toLowerCase().startsWith(letter.toLowerCase())) return i
    }
  }

  const target = (key: string) => {
    if (key === 'ArrowDown') return Math.min(OPTIONS.length - 1, active() + 1)
    if (key === 'ArrowUp') return Math.max(0, active() - 1)
    if (key === 'Home') return 0
    if (key === 'End') return OPTIONS.length - 1
    return key.length === 1 ? startingWith(key) : undefined
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if (e.key === 'Tab' || e.key === 'Escape') return setOpen(false)
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      return open() ? pick(active()) : show()
    }
    const to = target(e.key)
    if (to === undefined) return
    e.preventDefault()
    if (open()) setActive(to)
    else if (e.key.length === 1) pick(to)
    else show()
  }

  createEffect(() => {
    if (!open()) return
    const outside = (e: PointerEvent) => !root.contains(e.target as Node) && setOpen(false)
    document.addEventListener('pointerdown', outside)
    onCleanup(() => document.removeEventListener('pointerdown', outside))
  })

  return (
    <div ref={root} class={styles.root} classList={{ [styles.open]: open() }}>
      <button
        ref={button}
        type="button"
        class={styles.button}
        role="combobox"
        aria-label="Level"
        aria-haspopup="listbox"
        aria-expanded={open()}
        aria-controls={open() ? id : undefined}
        aria-activedescendant={open() ? optionId(active()) : undefined}
        onClick={() => (open() ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
        // Firefox presses a button as Space comes up, which would undo what keydown did.
        onKeyUp={(e) => e.key === ' ' && e.preventDefault()}
        onBlur={() => setOpen(false)}
      >
        <Show when={props.value}>{(level) => <LevelBars level={level()} />}</Show>
        <span class={styles.value}>{OPTIONS[selected()].label}</span>
        <span class={styles.chevron}>
          <Chevron size={18} stroke={2.5} up={open()} />
        </span>
      </button>
      <Show when={open()}>
        {/* Pressing the list must not take focus from the button. */}
        <div id={id} class={styles.list} role="listbox" aria-label="Level" onMouseDown={(e) => e.preventDefault()}>
          <For each={OPTIONS}>
            {(o, i) => (
              <div
                id={optionId(i())}
                class={styles.option}
                classList={{ [styles.active]: active() === i() }}
                role="option"
                aria-selected={selected() === i()}
                onPointerMove={() => setActive(i())}
                onClick={() => pick(i())}
              >
                <LevelBars level={o.id} />
                <span class={styles.label}>{o.label}</span>
                <Show when={selected() === i()}>
                  <Tick size={18} stroke={3} />
                </Show>
              </div>
            )}
          </For>
        </div>
      </Show>
    </div>
  )
}
