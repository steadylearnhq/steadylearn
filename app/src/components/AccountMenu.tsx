import { A, useLocation } from '@solidjs/router'
import { createEffect, createSignal, on, onCleanup, onMount, Show } from 'solid-js'
import { animal } from '../lib/animal'
import type { User } from '../lib/auth'
import { billing, loadBilling, subscribed } from '../lib/billing'
import { enrollmentChanges } from '../lib/catalog'
import { loadStreak, streak } from '../lib/streak'
import AnimalArt from './pixel/AnimalArt'
import styles from './AccountMenu.module.css'

/** The plan tag: a cancelled subscription still running to the end of its period is ending. */
const planTag = () => {
  if (!subscribed()) return 'free'
  return billing()?.subscription?.cancelAtPeriodEnd ? 'ending' : 'member'
}

/**
 * The signed-in member's streak and animal, opening a menu with who they are,
 * their courses, their subscription tagged with their plan, and Log out.
 */
export default function AccountMenu(props: { user: User; onSignOut: () => void }) {
  const location = useLocation()
  const [open, setOpen] = createSignal(false)
  let root!: HTMLDivElement
  let avatar!: HTMLButtonElement

  // The plan tag reads "free" until the member's billing state says otherwise.
  onMount(() => void loadBilling().catch(() => {}))

  // Again after each change to their enrollments, since doing a lesson can start a streak.
  createEffect(on([() => props.user.id, enrollmentChanges], () => void loadStreak().catch(() => {})))
  const streakText = () => (streak() ? `${streak()} day streak` : undefined)

  // Closes when the page changes, on Escape, and on a click or focus anywhere else.
  createEffect(on(() => location.pathname, () => setOpen(false), { defer: true }))
  createEffect(() => {
    if (!open()) return
    const onPointer = (e: PointerEvent) => {
      if (!root.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      avatar.focus()
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    onCleanup(() => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    })
  })

  return (
    <div
      ref={root}
      class={styles.root}
      onFocusOut={(e) => {
        if (!root.contains(e.relatedTarget as Node | null)) setOpen(false)
      }}
    >
      <button
        ref={avatar}
        type="button"
        class={styles.avatar}
        aria-label={['Account', streakText()].filter(Boolean).join(', ')}
        aria-expanded={open()}
        aria-controls="account-menu"
        onClick={() => setOpen((o) => !o)}
      >
        <Show when={streakText()}>{(text) => <span class={styles.streak}>{text()}</span>}</Show>
        <AnimalArt animal={animal()} size={32} tile />
      </button>
      <Show when={open()}>
        <div id="account-menu" class={styles.menu}>
          <div class={styles.who}>
            <span class={styles.name}>{props.user.name}</span>
            <Show when={props.user.email !== props.user.name}>
              <span class={styles.email}>{props.user.email}</span>
            </Show>
          </div>
          <A href="/my-courses" class={styles.item}>
            My courses
          </A>
          <A href="/subscription" class={styles.item}>
            <span>Subscription</span>
            <span class={styles.tag}>{planTag()}</span>
          </A>
          <span class={styles.rule} />
          <button type="button" class={styles.item} onClick={() => props.onSignOut()}>
            Log out
          </button>
        </div>
      </Show>
    </div>
  )
}
