import { useNavigate } from '@solidjs/router'
import { createMemo, createResource, createSignal, For, Index, Match, onCleanup, Show, Switch, type JSX } from 'solid-js'
import Button from '../../components/Button'
import CoursePicture from '../../components/pixel/CoursePicture'
import PixelArt from '../../components/pixel/PixelArt'
import { ANIMALS } from '../../components/pixel/art/animals'
import { PEEKING } from '../../components/pixel/art/peeking'
import Progress from '../../components/Progress'
import { formatLength, levelLabel, plural, type Course } from '../../data/catalog'
import { ApiError } from '../../lib/api'
import { user } from '../../lib/auth'
import { billing, CHECKOUT_HREF, loadBilling, subscribed } from '../../lib/billing'
import { fetchCourse } from '../../lib/catalog'
import { enroll } from '../../lib/enrollments'
import { followEnrollments } from '../../lib/follow'
import { lessonHref } from '../../lib/lessons'
import type { MyCourse } from '../../lib/myCourses'
import { savedIds } from '../../lib/saved'
import { track } from '../../lib/statsig'
import { streak } from '../../lib/streak'
import { animalVars, subject } from '../../lib/subject'
import { usePageTitle } from '../../lib/title'
import { homeOf, loadHome, streakWeek, toStart, type Home, type NextStep } from './home'
import styles from './Dashboard.module.css'

const courseHref = (id: string) => `/courses/${encodeURIComponent(id)}`

const lessonsDone = (m: MyCourse) => `${m.enrollment.lessonsDone} of ${plural(m.course.lessonCount, 'lesson')}`

const NEXT_TITLE_ID = 'next-title'

/** Moves focus to the next step's title if the control that had it has just left the page, so keyboard users keep their place. */
const recoverFocus = () => {
  if (document.activeElement === document.body) document.getElementById(NEXT_TITLE_ID)?.focus({ preventScroll: true })
}

/** The signed-in home: the lesson the member is up to, their streak and calibration, and what else to take. */
export default function Dashboard() {
  usePageTitle('Home')

  const [data, { mutate, refetch }] = createResource(() => user()?.id, loadHome)
  // Starting a course enrolls and then leaves for its first lesson, so the page isn't redrawn in between.
  const [starting, setStarting] = createSignal(false)
  followEnrollments({
    data,
    load: loadHome,
    mutate,
    refetch,
    hold: starting,
    focusInstead: () => document.getElementById(NEXT_TITLE_ID),
  })
  // Reading an errored resource throws, so the page reads this instead.
  // Apart from `home`, which would otherwise redraw the page each time billing is read again with the same answer.
  const entitled = createMemo(() => billing() && subscribed())
  const home = createMemo(() => (data.state === 'ready' ? homeOf(data(), entitled()) : undefined))
  const rows = createMemo(() => (data.state === 'ready' ? toStart(data(), home()!.rest, savedIds(data().catalog)) : undefined))

  // The error stays up while it's tried again, so the button keeps its place and its focus.
  const retry = async () => {
    if (data.loading) return
    await refetch()
    if (home()) recoverFocus()
  }

  // Blank until it's known which one fits, so "Welcome" doesn't turn into "Welcome back".
  const greeting = () => {
    if (!home() && !data.error) return '\u00a0'
    // Without a name on the account, `name` falls back to the email, which reads oddly in a greeting.
    const name = user()?.name ?? ''
    const first = name.includes('@') ? '' : name.split(' ')[0]
    return `${home()?.fresh === false ? 'Welcome back' : 'Welcome'}${first ? `, ${first}` : ''}`
  }

  return (
    <main class={styles.page} aria-busy={data.loading}>
      <h1 class={styles.title}>{greeting()}</h1>
      <Switch fallback={<Loading />}>
        <Match when={data.error}>
          <div class={styles.failure} role="alert">
            <PixelArt art={ANIMALS.frog} class={styles.nextArt} />
            <div class={styles.nextText}>
              <h2 class={styles.nextTitle}>Your courses didn't load</h2>
              <p class={styles.nextMeta}>Check your connection and try again.</p>
              <div class={styles.actions}>
                <Button size="lg" classList={{ [styles.waiting]: data.loading }} aria-disabled={data.loading} onClick={() => void retry()}>
                  {data.loading ? 'Trying again…' : 'Try again'}
                </Button>
              </div>
            </div>
          </div>
        </Match>
        <Match when={home()}>
          {(h) => (
            <>
              <div class={styles.top}>
                <Next step={h().next} starting={starting()} setStarting={setStarting} />
                <div class={styles.stats}>
                  <Streak days={streak() ?? 0} open={h().open} />
                  <Calibration score={h().calibration} />
                </div>
              </div>

              <Show when={h().also.length}>
                <h2 class={styles.sectionTitle}>Also started</h2>
                <ul class={styles.also}>
                  <For each={h().also}>{(s) => <Started {...s} />}</For>
                </ul>
              </Show>

              <ToStart title="Saved for later" courses={rows()?.saved} href="/catalog?status=saved" link="See all saved" />
              <ToStart
                title={h().locked ? `${rows()?.others} more ${rows()?.others === 1 ? 'course' : 'courses'} with a subscription` : 'Start something new'}
                courses={rows()?.picks}
                href={h().locked ? '/pricing' : '/catalog'}
                link={h().locked ? 'See pricing' : 'See all courses'}
              />
            </>
          )}
        </Match>
      </Switch>
    </main>
  )
}

/** The one thing to do next: go on with a course, begin one, or, with nothing left to begin, where that leaves them. */
function Next(props: { step: NextStep; starting: boolean; setStarting: (starting: boolean) => void }) {
  const navigate = useNavigate()
  const going = () => (props.step.kind === 'continue' ? props.step : undefined)
  const begin = () => (props.step.kind === 'start' ? props.step : undefined)
  const done = () => (props.step.kind === 'done' ? props.step : undefined)

  const [startFailed, setStartFailed] = createSignal(false)
  let gone = false
  onCleanup(() => (gone = true))

  // Enrolls, then opens the first lesson. If only that lesson can't be found
  // out, the course's page has it. A 402 means billing changed since it loaded,
  // so it is asked for again, and the page offers the subscription instead.
  const start = async (course: Course) => {
    if (props.starting) return
    props.setStarting(true)
    setStartFailed(false)
    try {
      await enroll(course.id)
      track('course_enroll', { course_id: course.id })
    } catch (error) {
      setStartFailed(true)
      props.setStarting(false)
      if (error instanceof ApiError && error.status === 402) {
        await loadBilling(true).catch(() => {})
        if (!gone) recoverFocus()
      }
      return
    }
    const detail = await fetchCourse(course.id).catch(() => undefined)
    const first = detail?.modules.flatMap((m) => m.lessons ?? [])[0]
    if (!gone) navigate(first ? lessonHref(course.id, first.code) : courseHref(course.id))
  }

  return (
    <Switch>
      <Match when={going()}>
        {(g) => {
          const m = () => g().mine
          return (
            <Panel
              colours={subject(m().course.domain).vars}
              art={<CoursePicture course={m().course} class={styles.nextArt} />}
              kicker={m().next ? m().course.title : 'Your course'}
              title={m().next?.title ?? m().course.title}
              meta={
                m().next
                  ? `Lesson ${m().next!.number} of ${m().course.lessonCount}, ${formatLength(m().next!.minutes)}`
                  : `${lessonsDone(m())} done`
              }
            >
              <Progress size="lg" value={m().enrollment.progress} label={`${m().course.title} progress`} class={styles.nextProgress} />
              <div class={styles.actions}>
                <Show
                  when={!g().locked}
                  fallback={
                    <Button size="lg" href={CHECKOUT_HREF}>
                      Subscribe to continue
                    </Button>
                  }
                >
                  <Button size="lg" href={m().next ? lessonHref(m().course.id, m().next!.code) : courseHref(m().course.id)}>
                    {m().enrollment.lessonsDone ? 'Continue' : 'Start'}
                  </Button>
                </Show>
                <Button size="lg" variant="card" href={courseHref(m().course.id)}>
                  All lessons
                </Button>
              </div>
            </Panel>
          )
        }}
      </Match>
      <Match when={begin()}>
        {(b) => {
          const c = () => b().course
          const free = () => c().isFree && !!billing() && !subscribed()
          return (
            <Panel
              colours={b().first ? animalVars('frog') : subject(c().domain).vars}
              art={
                <Show when={b().first} fallback={<CoursePicture course={c()} class={styles.nextArt} />}>
                  <PixelArt art={PEEKING.frog.front} class={styles.nextArt} />
                </Show>
              }
              kicker={`${b().first ? 'Start here' : 'Your next course'}${free() ? ", it's free" : ''}`}
              title={c().title}
              text={c().description}
              meta={`${plural(c().lessonCount, 'lesson')}, ${formatLength(c().minutes)}`}
            >
              <Show when={startFailed()}>
                <p class={styles.startFailed} role="alert">
                  The course didn't start. Try again.
                </p>
              </Show>
              <div class={styles.actions}>
                {/* Not `disabled`, which would drop the keyboard's focus. */}
                <Button size="lg" classList={{ [styles.waiting]: props.starting }} aria-disabled={props.starting} onClick={() => void start(c())}>
                  Start
                </Button>
                <Button size="lg" variant="card" href={courseHref(c().id)}>
                  All lessons
                </Button>
              </div>
            </Panel>
          )
        }}
      </Match>
      <Match when={done()}>
        {(d) => {
          const last = () => d().finished[0]?.course
          const title = () => {
            const { finished, locked } = d()
            if (!finished.length) return locked ? 'A subscription opens every course' : 'No courses yet'
            if (!locked) return "You've finished every course"
            return `You've finished ${finished.length === 1 ? finished[0].course.title : plural(finished.length, 'course')}`
          }
          return (
            <Panel
              colours={last() ? subject(last()!.domain).vars : animalVars('frog')}
              art={<PixelArt art={ANIMALS[last() ? subject(last()!.domain).animal : 'frog']} class={styles.nextArt} />}
              kicker={d().finished.length ? 'All done' : d().locked ? 'Start here' : 'Courses'}
              title={title()}
              meta={d().locked ? 'The rest of the courses come with a subscription.' : 'New courses show up in Courses as they ship.'}
            >
              <div class={styles.actions}>
                <Button size="lg" href={d().locked ? '/pricing' : '/catalog'}>
                  {d().locked ? 'See pricing' : 'See all courses'}
                </Button>
              </div>
            </Panel>
          )
        }}
      </Match>
    </Switch>
  )
}

type PanelProps = {
  /** The subject's or animal's colours, which everything inside reads. */
  colours: JSX.CSSProperties
  art: JSX.Element
  kicker: string
  title: string
  text?: string
  meta: string
  /** What sits at the bottom: the progress and the buttons. */
  children: JSX.Element
}

/** The big panel of the next step, with its picture. */
function Panel(props: PanelProps) {
  return (
    <section class={styles.next} style={props.colours} aria-label="Your next lesson">
      {props.art}
      <div class={styles.nextText}>
        <p class={styles.nextKicker}>{props.kicker}</p>
        <h2 id={NEXT_TITLE_ID} tabindex={-1} class={styles.nextTitle}>
          {props.title}
        </h2>
        <Show when={props.text}>
          <p class={styles.nextDescription}>{props.text}</p>
        </Show>
        <p class={styles.nextMeta}>{props.meta}</p>
        <div class={styles.nextFoot}>{props.children}</div>
      </div>
    </section>
  )
}

/** The page's shape while it loads, so nothing jumps when it's in. */
function Loading() {
  return (
    <div class={styles.top}>
      <p class="visually-hidden" role="status">
        Loading your courses…
      </p>
      <div class={`${styles.next} ${styles.blank}`} />
      <div class={styles.stats} aria-hidden="true">
        <div class={`${styles.stat} ${styles.blank}`} />
        <div class={`${styles.stat} ${styles.blank}`} />
      </div>
    </div>
  )
}

/** The member's streak. It asks for a lesson only when one is `open` to them. */
function Streak(props: { days: number; open: boolean }) {
  const text = () => {
    if (!props.open) return props.days ? "You've finished every lesson open to you." : 'Your streak starts with your first lesson.'
    return props.days ? `Finish a lesson today to make it\u00a0${props.days + 1}.` : 'Finish a lesson today to start one.'
  }

  return (
    <section class={styles.stat}>
      <h2 class={styles.statTitle}>{props.days ? `${plural(props.days, 'day')} in a row` : 'No streak yet'}</h2>
      <div class={styles.week} aria-hidden="true">
        <For each={streakWeek(props.days, new Date())}>
          {(d) => (
            <span class={styles.day} classList={{ [styles.dayDone]: d.done, [styles.today]: d.today }}>
              {d.letter}
            </span>
          )}
        </For>
      </div>
      <p class={styles.statText}>{text()}</p>
    </section>
  )
}

function Calibration(props: { score: number }) {
  return (
    <section class={styles.stat}>
      <h2 class={styles.statTitle}>{props.score ? `Calibration score: ${props.score}\u00a0of\u00a010` : 'No calibration score yet'}</h2>
      <div class={styles.marks} aria-hidden="true">
        <Index each={Array.from({ length: 10 })}>
          {(_, i) => <span class={styles.mark} classList={{ [styles.markOn]: i < props.score }} />}
        </Index>
      </div>
      <p class={styles.statText}>
        {props.score
          ? `When you say you're sure, you're right ${props.score} times out of\u00a010.`
          : 'Say how sure you are about 10 answers to get one.'}
      </p>
    </section>
  )
}

/** Another course the member is in the middle of, by the lesson they're up to. A locked one offers the subscription too. */
function Started(props: Home['also'][number]) {
  const course = () => props.mine.course
  const body = () => (
    <>
      <CoursePicture course={course()} class={styles.startedArt} />
      <span class={styles.startedText}>
        <Show when={props.mine.next}>
          <span class={styles.startedCourse}>{course().title}</span>
        </Show>
        <span class={styles.startedTitle}>{props.mine.next?.title ?? course().title}</span>
        <span class={styles.startedProgress}>
          <Progress value={props.mine.enrollment.progress} class={styles.startedBar} />
          <span class={styles.startedCount}>{lessonsDone(props.mine)}</span>
        </span>
      </span>
    </>
  )

  return (
    <li class={styles.cell} style={subject(course().domain).vars}>
      <Show
        when={props.locked}
        fallback={
          <a href={courseHref(course().id)} class={`${styles.started} ${styles.startedLink}`}>
            {body()}
          </a>
        }
      >
        <div class={`${styles.started} ${styles.startedLocked}`}>
          <a href={courseHref(course().id)} class={styles.lockedCourse}>
            {body()}
          </a>
          <Button variant="card" size="sm" href={CHECKOUT_HREF} class={styles.lockedAction}>
            Subscribe to continue
            <span class="visually-hidden"> {course().title}</span>
          </Button>
        </div>
      </Show>
    </li>
  )
}

/** A titled row of courses to start, with a link to where there are more. Nothing without courses. */
function ToStart(props: { title: string; courses: Course[] | undefined; href: string; link: string }) {
  return (
    <Show when={props.courses?.length}>
      <div class={styles.sectionHead}>
        <h2 class={styles.sectionTitle}>{props.title}</h2>
        <Button variant="soft" size="sm" href={props.href}>
          {props.link}
        </Button>
      </div>
      <ul class={styles.picks}>
        <For each={props.courses}>{(c) => <Pick {...c} />}</For>
      </ul>
    </Show>
  )
}

/** A course to start. */
function Pick(props: Course) {
  return (
    <li class={styles.cell}>
      <a href={courseHref(props.id)} class={styles.pick} style={subject(props.domain).vars}>
        <span class={styles.pickTitle}>{props.title}</span>
        <span class={styles.pickFoot}>
          <span class={styles.pickText}>
            <span class={styles.pickDescription}>{props.description}</span>
            <span class={styles.pickFacts}>
              {levelLabel(props.level)}, {formatLength(props.minutes)}
            </span>
          </span>
          <CoursePicture course={props} class={styles.pickArt} />
        </span>
      </a>
    </li>
  )
}
