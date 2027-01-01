import { A } from '@solidjs/router'
import { createEffect, on, Show } from 'solid-js'
import { animal } from '../lib/animal'
import type { User } from '../lib/auth'
import { enrollmentChanges } from '../lib/catalog'
import { loadStreak, streak } from '../lib/streak'
import AnimalArt from './pixel/AnimalArt'
import styles from './AccountLink.module.css'

/** The signed-in member's streak and animal, leading to their account. */
export default function AccountLink(props: { user: User }) {
  // Again after each change to their enrollments, since doing a lesson can start a streak.
  createEffect(on([() => props.user.id, enrollmentChanges], () => void loadStreak().catch(() => {})))
  const streakText = () => (streak() ? `${streak()} day streak` : undefined)

  return (
    <A href="/account" class={styles.account} aria-label={['Account', streakText()].filter(Boolean).join(', ')}>
      <Show when={streakText()}>{(text) => <span class={styles.streak}>{text()}</span>}</Show>
      <AnimalArt animal={animal()} size={32} tile />
    </A>
  )
}
