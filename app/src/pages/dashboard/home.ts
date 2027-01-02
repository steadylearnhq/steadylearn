import type { Catalog, Course } from '../../data/catalog'
import { CALIBRATION } from '../../data/dashboard'
import { loadBilling } from '../../lib/billing'
import { fetchCatalog } from '../../lib/catalog'
import { loadMyCourses, type MyCourse } from '../../lib/myCourses'
import { loadStreak } from '../../lib/streak'

/** What the home page puts first. */
export type NextStep =
  /** A course they're in the middle of; `locked` when it needs a subscription they don't have. */
  | { kind: 'continue'; mine: MyCourse; locked: boolean }
  /** A course to begin; `first` when they have never started one. */
  | { kind: 'start'; course: Course; first: boolean }
  /** Nothing in progress and nothing they can begin: `finished` courses done, `locked` left behind the subscription. */
  | { kind: 'done'; finished: MyCourse[]; locked: number }

export type Home = {
  /** They have never started a course. */
  fresh: boolean
  next: NextStep
  /** The other courses they're in the middle of; `locked` as in the next step. */
  also: { mine: MyCourse; locked: boolean }[]
  /** There is a lesson they can do now. */
  open: boolean
  /** The courses to suggest starting: those that need a subscription if there are any, or else all but the next step. */
  rest: Course[]
  /** Courses they haven't started that need a subscription; 0 with one, or while that isn't known. */
  locked: number
  /** Right answers out of 10 when sure, 0 without a score. */
  calibration: number
}

export type HomeData = { catalog: Catalog; mine: MyCourse[] }

/**
 * Loads what the page is worked out from. Billing is waited for, so the page
 * doesn't rearrange itself once it's known what the member may take, but it
 * may fail: nothing shows locked then, and the API has the last word. The
 * streak is waited for too, and read from `streak()`, as the header does.
 */
export async function loadHome(): Promise<HomeData> {
  const [catalog, mine] = await Promise.all([
    fetchCatalog(),
    loadMyCourses(),
    loadStreak(),
    loadBilling().catch(() => undefined),
  ])
  return { catalog, mine }
}

// As many as the widest window shows in a row.
const ROW = 5

/** The first courses of each domain in turn, in catalog order, then the rest if the domains run out. */
function pick(courses: Course[]): Course[] {
  const firsts = courses.filter((c, i) => courses.findIndex((o) => o.domain === c.domain) === i)
  return [...firsts, ...courses.filter((c) => !firsts.includes(c))].slice(0, ROW)
}

/**
 * The rows of courses to start: the saved ones, by their ids, and up to five of
 * the `rest`, from different domains where there are enough. A saved course
 * isn't suggested too. Apart from `homeOf`, so the page isn't redrawn when the
 * saved ones come in later than the rest.
 */
export function toStart({ catalog }: HomeData, rest: Course[], savedIds: string[] = []) {
  const courses = new Map(catalog.courses.map((c) => [c.id, c]))
  const saved = savedIds.flatMap((id) => courses.get(id) ?? [])
  const others = rest.filter((c) => !saved.includes(c))
  return { saved: saved.slice(0, ROW), others: others.length, picks: pick(others) }
}

/** The page for a member with these courses. `entitled` is whether a subscription gives them access; undefined when that isn't known. */
export function homeOf({ catalog, mine }: HomeData, entitled: boolean | undefined): Home {
  const canTake = (c: Course) => c.isFree || entitled !== false

  // Most recently enrolled first, as `mine` is, but what they can go on with comes before what is locked.
  const started = mine.filter((m) => !m.finished).map((m) => ({ mine: m, locked: !canTake(m.course) }))
  const going = [...started.filter((s) => !s.locked), ...started.filter((s) => s.locked)]
  const taken = new Set(mine.map((m) => m.course.id))
  const unstarted = catalog.courses.filter((c) => !taken.has(c.id))
  const locked = unstarted.filter((c) => !canTake(c))

  const startable = unstarted.filter(canTake)
  // The free course is the one written for starting out.
  const begin = startable.find((c) => c.isFree) ?? startable[0]

  // A course they can go on with, then one they can begin; a locked one leads only when there is neither.
  const lead = going.find((s) => !s.locked) ?? (begin ? undefined : going[0])
  const next: NextStep = lead
    ? { kind: 'continue', ...lead }
    : begin
      ? { kind: 'start', course: begin, first: !mine.length }
      : { kind: 'done', finished: mine, locked: locked.length }

  return {
    fresh: !mine.length,
    next,
    also: going.filter((s) => s !== lead),
    open: next.kind === 'start' || (next.kind === 'continue' && !next.locked),
    // Without a subscription these sit under "with a subscription", so a free course isn't among them.
    rest: locked.length ? locked : unstarted.filter((c) => next.kind !== 'start' || c !== next.course),
    locked: locked.length,
    calibration: mine.some((m) => m.enrollment.lessonsDone > 0) ? CALIBRATION : 0,
  }
}

const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

/** This week, Monday first: which days a streak of `days`, up to yesterday, covers, and which is today. */
export function streakWeek(days: number, now: Date) {
  const today = (now.getDay() + 6) % 7
  return WEEK.map((letter, i) => ({ letter, today: i === today, done: i < today && today - i <= days }))
}
