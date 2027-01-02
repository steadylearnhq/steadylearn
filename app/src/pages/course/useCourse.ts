import { useNavigate } from '@solidjs/router'
import { createEffect, createMemo, createResource, createSignal, on } from 'solid-js'
import type { CourseDetail, Lesson, Module, Outcome } from '../../data/catalog'
import { ApiError } from '../../lib/api'
import { authReady, user } from '../../lib/auth'
import { canTake, CHECKOUT_HREF, loadBilling } from '../../lib/billing'
import { enrollmentChanges, fetchCatalog, fetchCourse } from '../../lib/catalog'
import { enroll, leaveFeedback, setLessonDone, type CourseEnrollment, type Feedback } from '../../lib/enrollments'
import { lessonHref } from '../../lib/lessons'
import { savedIds } from '../../lib/saved'
import { gate, track } from '../../lib/statsig'

/**
 * What the page's main button does; a `start` enrolls the member, the others
 * are links. `locked` starts a course the member needs a subscription for: it
 * opens the first lesson, which says so.
 */
export type CourseAction = { kind: 'start' } | { kind: 'signup' | 'locked' | 'subscribe' | 'continue'; href: string }

/** What didn't work on a lesson: starting the course from it, or saving its mark. */
type LessonFailure = 'start' | 'save'

const allLessons = (c: CourseDetail) => c.modules.flatMap((m) => m.lessons ?? [])

/** The API's answer to a change on a course that needs a subscription the member doesn't have. */
const paymentRequired = (error: unknown) => error instanceof ApiError && error.status === 402

/**
 * Everything the course page knows and does: the course and the caller's place
 * in it, whether they may take it, and which chapters are open. The caller is
 * a visitor, a member who can't take the course without a subscription, or a
 * member who can, enrolled or not.
 */
export function useCourse(id: () => string) {
  const navigate = useNavigate()
  const member = () => user()?.id

  // Asked once the stored session is read, and again on signing in or out,
  // since a member's copy carries their enrollment and every lesson.
  const caller = createMemo(() => (authReady() ? (member() ?? 'visitor') : undefined))
  const courseKey = createMemo(() => caller() && `${caller()}/${id()}`)
  const [course, { mutate: setCourse, refetch }] = createResource(courseKey, () => fetchCourse(id()))
  const [catalog] = createResource(caller, () => fetchCatalog())
  // Reading an errored resource throws, so the page reads these instead.
  const loaded = () => (course.state === 'ready' ? course() : undefined)
  const listed = () => (catalog.state === 'ready' ? catalog() : undefined)
  const notFound = () => course.error instanceof ApiError && course.error.status === 404

  /** The course carries the member's enrollment, so it is known as soon as the page is. */
  const enrolled = () => (member() ? loaded()?.enrollment : undefined)

  // A course that isn't free needs a subscription. Until the member's billing
  // state is known nothing shows locked; if it can't be had, the page offers
  // what it would without the lock and leaves the API to say no. A 402 means
  // billing changed since it loaded, so it is asked for again.
  const [billingFailed, setBillingFailed] = createSignal(false)
  const refreshBilling = (fresh = false) =>
    void loadBilling(fresh).then(
      () => setBillingFailed(false),
      () => setBillingFailed(true),
    )
  createEffect(on(member, (m) => m && refreshBilling()))
  /** Whether the member may take the course; undefined for a visitor, and until it's known. */
  const access = () => {
    const c = loaded()
    if (!c || !member()) return undefined
    return billingFailed() || canTake(c)
  }
  /** An enrolled member keeps their progress here, but can't change it until they subscribe. */
  const locked = () => access() === false

  // A lesson shows as done or not the moment it is marked; until every change
  // sent for it has been answered, its mark wins over the enrollment. Marks are
  // keyed by course too, so an answer arriving after the member has moved on
  // still clears its own.
  const [marks, setMarks] = createSignal<ReadonlyMap<string, { done: boolean; sending: number }>>(new Map())
  const markKey = (courseId: string, code: string) => `${courseId}/${code}`
  const doneCodes = createMemo<ReadonlySet<string>>(() => {
    const c = loaded()
    const done = new Set(c?.enrollment?.completedLessons)
    for (const l of c ? allLessons(c) : []) {
      const mark = marks().get(markKey(id(), l.code))
      if (mark?.done) done.add(l.code)
      else if (mark) done.delete(l.code)
    }
    return done
  })
  const isDone = (l: Lesson) => doneCodes().has(l.code)
  const moduleDone = (m: Module) => !!enrolled() && !!m.lessons?.length && m.lessons.every(isDone)
  const unlocked = (o: Outcome) => !!o.lesson && doneCodes().has(o.lesson)
  /** Lessons done as a percentage, rounded down, as the enrollment counts it. */
  const progress = () => {
    const count = loaded()?.lessonCount
    return count ? Math.min(100, Math.floor((doneCodes().size * 100) / count)) : 0
  }
  const finished = () => !!enrolled() && progress() === 100
  /** Where a member is in the syllabus: the first lesson they haven't done, or the first of all before they start. */
  const nextLesson = () => {
    const c = loaded()
    return c && member() ? allLessons(c).find((l) => !isDone(l)) : undefined
  }

  const courseHref = () => `/courses/${encodeURIComponent(id())}`
  /** Where a visitor goes to start: sign up, then back here. */
  const signupHref = () => `/signup?redirect=${encodeURIComponent(courseHref())}`
  /** What the main button does; undefined while access isn't known, and once every lesson is done. */
  const action = (): CourseAction | undefined => {
    const c = loaded()
    if (!c) return undefined
    if (!member()) return { kind: 'signup', href: signupHref() }
    if (finished()) return undefined
    if (locked()) {
      const first = enrolled() ? undefined : nextLesson()
      return first ? { kind: 'locked', href: lessonHref(c.id, first.code) } : { kind: 'subscribe', href: CHECKOUT_HREF }
    }
    if (!access()) return undefined
    if (!enrolled()) return { kind: 'start' }
    const next = nextLesson()
    return next && { kind: 'continue', href: lessonHref(c.id, next.code) }
  }
  /**
   * Where a lesson leads; undefined when opening it means enrolling first, or
   * access isn't known. A locked one opens too, and says what it needs.
   */
  const lessonLink = (l: Lesson) => {
    if (!member()) return signupHref()
    return enrolled() || locked() ? lessonHref(id(), l.code) : undefined
  }

  const setEnrollment = (enrollment: CourseEnrollment) => setCourse((prev) => prev && { ...prev, enrollment })

  // An enrollment can change from outside this page: a lesson finished just
  // before coming here may still be saving. Only the enrollment is replaced, so
  // the page doesn't reload and what the member has open stays open. An answer
  // from before a later change is dropped, since that change asks again.
  const followEnrollment = async () => {
    if (!member()) return
    if (course.state === 'pending' || course.state === 'refreshing') {
      void refetch() // the answer on its way may predate the change
      return
    }
    if (!loaded()) return
    const key = courseKey()
    const asked = enrollmentChanges()
    try {
      const { enrollment } = await fetchCourse(id())
      if (enrollment && key === courseKey() && asked === enrollmentChanges()) setEnrollment(enrollment)
    } catch {
      // The page keeps what it has, which was right until now.
    }
  }
  createEffect(on(enrollmentChanges, () => void followEnrollment(), { defer: true }))

  // What went wrong is told where the member acted: on the lesson they picked
  // or marked, or by the main button. It goes when they try again or move on
  // to another course.
  const [failures, setFailures] = createSignal<ReadonlyMap<string, LessonFailure>>(new Map())
  const setFailure = (code: string, failure: LessonFailure | undefined) =>
    setFailures((prev) => {
      const next = new Map(prev)
      if (failure) next.set(code, failure)
      else next.delete(code)
      return next
    })
  const [startFailed, setStartFailed] = createSignal(false)
  const forgetFailures = () => {
    setFailures(new Map())
    setStartFailed(false)
  }
  createEffect(on(courseKey, forgetFailures, { defer: true }))
  /** What failed on a lesson, if anything; a locked course says to subscribe instead. */
  const failure = (l: Lesson) => (locked() ? undefined : failures().get(l.code))

  const [starting, setStarting] = createSignal(false)
  /** Enrolls the member and opens the lesson they picked, or the first when they used the main button. */
  const start = async (picked?: string) => {
    if (starting()) return
    const courseId = id()
    const code = picked ?? nextLesson()?.code
    setStarting(true)
    forgetFailures()
    try {
      const made = await enroll(courseId)
      track('course_enroll', { course_id: courseId })
      if (courseId !== id()) return
      setEnrollment(made)
      if (code) navigate(lessonHref(courseId, code))
    } catch (error) {
      if (paymentRequired(error)) refreshBilling(true)
      if (courseId !== id()) return
      if (picked) setFailure(picked, 'start')
      else setStartFailed(true)
    } finally {
      setStarting(false)
    }
  }

  // Each change answers with the whole enrollment, so changes are sent one at a
  // time: an older answer arriving last would otherwise undo a newer one. A
  // change that fails drops its mark once nothing newer is queued for the
  // lesson, so the lesson falls back to the last enrollment the API sent.
  let changes = Promise.resolve()
  const markDone = (code: string, done: boolean) => {
    const courseId = id()
    const key = markKey(courseId, code)
    setMarks((prev) => new Map(prev).set(key, { done, sending: (prev.get(key)?.sending ?? 0) + 1 }))
    setFailure(code, undefined)
    changes = changes.then(async () => {
      try {
        const changed = await setLessonDone(courseId, code, done)
        if (courseId === id()) {
          setEnrollment(changed)
          setFailure(code, undefined)
        }
      } catch (error) {
        if (paymentRequired(error)) refreshBilling(true)
        if (courseId === id()) setFailure(code, 'save')
      } finally {
        setMarks((prev) => {
          const mark = prev.get(key)!
          const next = new Map(prev)
          if (mark.sending > 1) next.set(key, { ...mark, sending: mark.sending - 1 })
          else next.delete(key)
          return next
        })
      }
    })
  }

  /** Saves the member's feedback; throws when it couldn't be saved and they can try again. */
  const sendFeedback = async (feedback: Feedback) => {
    const courseId = id()
    try {
      const changed = await leaveFeedback(courseId, feedback)
      if (courseId === id()) setEnrollment(changed)
    } catch (error) {
      if (!paymentRequired(error)) throw error
      refreshBilling(true) // the page turns locked, which takes the feedback with it
    }
  }

  /** The trailer, for anyone not enrolled, while the course_previews gate is on. */
  const trailer = () => (!enrolled() && gate('course_previews') ? loaded()?.trailer : undefined)

  /** The member's saved courses, none while the catalog loads; undefined once enrolled, and when saving isn't offered. */
  const savedCourses = () => (enrolled() ? undefined : savedIds(catalog.loading ? { saved: [] } : listed()))

  const findCourse = (courseId: string) => listed()?.courses.find((c) => c.id === courseId)
  /** Courses that make this one easier; one the catalog doesn't list is left out. */
  const prerequisites = () =>
    (loaded()?.prerequisites ?? []).flatMap((p) => {
      const c = findCourse(p.id)
      return c ? [{ course: c, optional: p.optional }] : []
    })
  /** Courses that build on this one. */
  const followUps = () =>
    (loaded()?.followUps ?? []).flatMap((courseId) => {
      const c = findCourse(courseId)
      return c ? [c] : []
    })
  /** How many courses a subscription covers, once the catalog has loaded. */
  const courseCount = () => listed()?.courses.length

  // Chapters the member has finished start closed and the rest open. This is
  // settled when the course or the enrollment arrives, not as lessons are
  // ticked off, so ticking the last lesson of a chapter doesn't fold it away.
  // Keyed on a string, which only changes with the course, the caller or with
  // enrolling; the course itself changes with every lesson ticked off. A
  // chapter whose lessons the API keeps private has nothing to open.
  const [open, setOpen] = createSignal<ReadonlySet<number>>(new Set())
  const foldable = (m: Module) => !!m.lessons?.length
  const openKey = createMemo(() => (loaded() ? `${courseKey()}:${!!enrolled()}` : ''))
  createEffect(
    on(openKey, (key) => {
      const c = loaded()
      if (!key || !c) return
      setOpen(new Set(c.modules.flatMap((m, i) => (foldable(m) && !moduleDone(m) ? [i] : []))))
    }),
  )
  const toggle = (i: number) =>
    setOpen((prev) => {
      const next = new Set(prev)
      if (!next.delete(i)) next.add(i)
      return next
    })
  const chapters = {
    isOpen: (i: number) => open().has(i),
    toggle,
    foldable,
    /** Whether any chapter has lessons to show. */
    anyFoldable: () => !!loaded()?.modules.some(foldable),
    anyOpen: () => open().size > 0,
    /** Closes every chapter when any is open, and opens them all otherwise. */
    toggleAll: () =>
      setOpen((prev) => new Set(prev.size ? [] : (loaded()?.modules ?? []).flatMap((m, i) => (foldable(m) ? [i] : [])))),
  }

  return {
    error: () => course.error as unknown,
    notFound,
    refetch: () => void refetch(),
    loaded,
    member: () => !!member(),
    enrolled,
    locked,
    doneCount: () => doneCodes().size,
    isDone,
    moduleDone,
    unlocked,
    progress,
    finished,
    nextLesson,
    action,
    lessonLink,
    start,
    starting,
    startFailed,
    markDone,
    failure,
    sendFeedback,
    trailer,
    savedCourses,
    catalogLoading: () => catalog.loading,
    prerequisites,
    followUps,
    courseCount,
    chapters,
  }
}

export type CourseState = ReturnType<typeof useCourse>
