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
  /** Where focus goes when the control that had it is no longer on the page. */
  focusInstead?: () => HTMLElement | null
}

/**
 * Runs an update that redraws part of the page, and gives focus back to the
 * control that had it, found by its id or, for a link, by where it leads. Focus
 * outside the page or on nothing is left alone, and the page never scrolls.
 */
export function keepFocus(update: () => void, instead?: () => HTMLElement | null) {
  const held = document.activeElement
  const inPage = !!held?.closest('main')
  const href = held?.getAttribute('href')
  const text = held?.textContent
  update()
  if (!inPage || document.activeElement === held) return
  const links = href ? [...document.querySelectorAll<HTMLElement>('main a')].filter((a) => a.getAttribute('href') === href) : []
  // Links that lead to the same place are told apart by what they say.
  const same = held?.id ? document.getElementById(held.id) : links.length > 1 ? links.find((a) => a.textContent === text) : links[0]
  ;(same ?? instead?.())?.focus({ preventScroll: true })
}

/**
 * Keeps a page's `data` up to date with the member's enrollments, which can
 * change from outside it: a lesson finished just before coming here may still
 * be saving. The page keeps what it shows until the new answer is in. An answer
 * from before a later change is dropped, since that change asks again. Whoever
 * is reading keeps their place, and their focus.
 */
export function followEnrollments<T>({ data, load, mutate, refetch, hold, focusInstead }: Followed<T>) {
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
      if (member === user()?.id && asked === enrollmentChanges() && !hold?.()) keepFocus(() => mutate(value), focusInstead)
    } catch {
      // The page keeps what it has, which was right until now.
    }
  }
  createEffect(on(enrollmentChanges, () => void follow(), { defer: true }))
}
