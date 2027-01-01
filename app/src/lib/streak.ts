import { createSignal } from 'solid-js'
import { STREAK_DAYS } from '../data/dashboard'
import { session, user } from './auth'
import { enrollmentChanges, fetchCatalog } from './catalog'

// The last streak loaded, kept in one app-wide signal so the header and the
// home page agree, with the member it belongs to, so signing out or in
// mid-visit never shows someone else's.
const [state, setState] = createSignal<{ userId: string; days: number }>()

/** The signed-in member's streak in days, 0 when they have none; undefined until it has loaded. */
export function streak(): number | undefined {
  const loaded = state()
  return loaded && loaded.userId === user()?.id ? loaded.days : undefined
}

/**
 * Loads the signed-in member's streak into `streak` and answers with it. The
 * API doesn't track it yet, so anyone who has done a lesson gets the
 * placeholder, and someone who hasn't isn't told they have a streak.
 */
export async function loadStreak(): Promise<number> {
  const member = await session()
  const asked = enrollmentChanges()
  const catalog = await fetchCatalog()
  const days = catalog.enrollments?.some((e) => e.lessonsDone > 0) ? STREAK_DAYS : 0
  // An answer from before the latest change would undo the one that follows it.
  if (member && asked === enrollmentChanges()) setState({ userId: member.userId, days })
  return days
}
