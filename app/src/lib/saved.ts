import { createSignal } from 'solid-js'
import type { Catalog } from '../data/catalog'
import { ApiError, apiDelete, apiPut } from './api'
import { accessToken, user } from './auth'
import { forgetEnrollment } from './catalog'
import { gate, statsigReady, track } from './statsig'

// The courses a member saved for later. The catalog owns the list; this keeps
// only what the member clicked since the page loaded, which wins over the
// catalog, so a click shows at once and nothing is fetched again. Clicks are
// keyed by member too, so they never show for whoever signs in next.

/** What a course was last set to. `at` counts clicks, so the latest sorts first. */
type Click = { courseId: string; on: boolean; at: number; sending: boolean }

const GATE = 'flag_course_bookmarking'
const MESSAGE_MS = 2600

const [clicks, setClicks] = createSignal<ReadonlyMap<string, Click>>(new Map())
const keyOf = (member: string, courseId: string) => `${member}/${courseId}`
let clicked = 0

const put = (key: string, click: Click | undefined) =>
  setClicks((prev) => {
    const next = new Map(prev)
    if (click) next.set(key, click)
    else next.delete(key)
    return next
  })

const [saveFailure, setSaveFailure] = createSignal<string>()
let failureTimer: ReturnType<typeof setTimeout> | undefined

/** What to tell the member when a change didn't save; it clears itself. */
export { saveFailure }

function tellFailure(message: string | undefined) {
  clearTimeout(failureTimer)
  setSaveFailure(message)
  if (message) failureTimer = setTimeout(() => setSaveFailure(undefined), MESSAGE_MS)
}

/**
 * The ids of the member's saved courses, latest first, without started ones.
 * Undefined when saving isn't offered, and then every control for it is
 * hidden: to a visitor, with the gate off, or when the API sent no list.
 */
export function savedIds(catalog: Pick<Catalog, 'saved' | 'enrollments'> | undefined): string[] | undefined {
  const member = user()?.id
  if (!member || !catalog?.saved || !gate(GATE)) return undefined
  const mine = [...clicks()].filter(([key, c]) => key === keyOf(member, c.courseId)).map(([, c]) => c)
  const since = mine.filter((c) => c.on).sort((a, b) => b.at - a.at)
  const before = catalog.saved.filter((id) => !mine.some((c) => c.courseId === id))
  const started = new Set(catalog.enrollments?.map((e) => e.courseId))
  return [...since.map((c) => c.courseId), ...before].filter((id) => !started.has(id))
}

/** Whether to count on a list `savedIds` doesn't have yet: with the flag on, or, if it was `asked` for, until the flag is known. */
export function savedPending(catalog: Pick<Catalog, 'saved'> | undefined, asked: boolean): boolean {
  if (!user() || (catalog && !catalog.saved)) return false
  return statsigReady() ? !catalog && gate(GATE) : asked
}

/** Whether a change to the course is on its way to the API. */
export function isSaving(courseId: string): boolean {
  const member = user()?.id
  return !!member && !!clicks().get(keyOf(member, courseId))?.sending
}

/** Saves a course for later, or takes it off the list. It shows at once, and goes back if it fails. */
export async function setSaved(courseId: string, on: boolean) {
  const member = user()?.id
  if (!member || isSaving(courseId)) return
  const key = keyOf(member, courseId)
  const before = clicks().get(key)
  const click = { courseId, on, at: ++clicked, sending: true }
  put(key, click)
  tellFailure(undefined)
  try {
    const path = `/v1/courses/${encodeURIComponent(courseId)}/saved`
    const token = await accessToken()
    await (on ? apiPut<void>(path, token) : apiDelete<void>(path, token))
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) {
      // Started elsewhere, so it isn't for later any more. The page catches up on the enrollment.
      put(key, undefined)
      forgetEnrollment(courseId)
      return
    }
    put(key, before)
    if (member === user()?.id) tellFailure("That didn't save. Try again.")
    return
  }
  put(key, { ...click, sending: false })
  track(on ? 'course_save' : 'course_unsave', { course_id: courseId })
}
