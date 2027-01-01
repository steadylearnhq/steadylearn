import { createEffect, on, type Resource } from 'solid-js'
import { user } from './auth'
import { enrollmentChanges } from './catalog'

type Followed<T> = {
  data: Resource<T>
  /** Asks again for what the page shows. */
  load: () => Promise<T>
  mutate: (value: T) => unknown
  refetch: () => unknown
  /** True while the page makes a change of its own, and what it shows should stay as it is. */
  hold?: () => boolean
}

/**
 * Keeps a page's `data` up to date with the member's enrollments, which can
 * change from outside it: a lesson finished just before coming here may still
 * be saving. The page keeps what it shows until the new answer is in. An answer
 * from before a later change is dropped, since that change asks again.
 */
export function followEnrollments<T>({ data, load, mutate, refetch, hold }: Followed<T>) {
  const follow = async () => {
    const member = user()?.id
    if (!member || hold?.()) return
    if (data.loading) {
      void refetch() // the answer on its way may predate the change
      return
    }
    if (data.state !== 'ready') return
    const asked = enrollmentChanges()
    try {
      const value = await load()
      if (member === user()?.id && asked === enrollmentChanges() && !hold?.()) mutate(value)
    } catch {
      // The page keeps what it has, which was right until now.
    }
  }
  createEffect(on(enrollmentChanges, () => void follow(), { defer: true }))
}
