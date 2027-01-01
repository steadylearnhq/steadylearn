import { STREAK_DAYS } from '../data/dashboard'
import { fetchCatalog } from './catalog'

/**
 * The signed-in member's streak in days, 0 when they have none. The API
 * doesn't track it yet, so anyone who has done a lesson gets the placeholder,
 * and someone who hasn't isn't told they have a streak.
 */
export async function loadStreak(): Promise<number> {
  const catalog = await fetchCatalog()
  return catalog.enrollments?.some((e) => e.lessonsDone > 0) ? STREAK_DAYS : 0
}
