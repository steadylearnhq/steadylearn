import { useNavigate } from '@solidjs/router'
import { createMemo, createResource, createSignal, For, Match, onCleanup, Show, Switch } from 'solid-js'
import Button from '../../components/Button'
import Critter from '../../components/Critter'
import { domainStyle, formatLength, levelLabel, plural, type Course } from '../../data/catalog'
import { ApiError } from '../../lib/api'
import { user } from '../../lib/auth'
import { billing, loadBilling, subscribed } from '../../lib/billing'
import { fetchCourse } from '../../lib/catalog'
import { enroll } from '../../lib/enrollments'
import { lessonHref } from '../../lib/lessons'
import type { MyCourse } from '../../lib/myCourses'
import { track } from '../../lib/statsig'
import { usePageTitle } from '../../lib/title'
import { homeOf, loadHome, streakWeek, type NextStep } from './home'
import styles from './Dashboard.module.css'

const courseHref = (id: string) => `/courses/${encodeURIComponent(id)}`
// Where a signed-in member sees what the subscription costs; /pricing is for visitors and sends them back here.
const PRICING_HREF = '/subscription'

const lessonsDone = (m: MyCourse) => `${m.enrollment.lessonsDone} of ${plural(m.course.lessonCount, 'lesson')}`

/** The signed-in home: the lesson the member is up to, their streak and calibration, and what else to take. */
export default function Dashboard() {
  usePageTitle('Home')

  const [data, { refetch }] = createResource(() => user()?.id, loadHome)
  // Reading an errored resource throws, so the page reads this instead.
  const home = createMemo(() => (data.state === 'ready' ? homeOf(data(), billing() && subscribed()) : undefined))

  // Blank until it's known which one fits, so "Welcome" doesn't turn into "Welcome back".
  const greeting = () => {
    if (!home() && !data.error) return '\u00a0'
    // Without a name on the account, `name` falls back to the email, which reads oddly in a greeting.
    const name = user()?.name ?? ''
    const first = name.includes('@') ? '' : name.split(' ')[0]
    return `${home()?.fresh ? 'Welcome' : 'Welcome back'}${first ? `, ${first}` : ''}`
  }

  return (
    <main class={styles.page} aria-busy={!home() && !data.error}>
      <h1 class={styles.title}>{greeting()}</h1>
      <Switch fallback={<p class={styles.note}>Loading your courses…</p>}>
        <Match when={data.error}>
          <div class={styles.note} role="alert">
            <p>Your courses didn't load.</p>
            <Button variant="outline" onClick={() => void refetch()}>
              Try again
            </Button>
          </div>
        </Match>
        <Match when={home()}>
          {(h) => (
            <>
              <div class={styles.top}>
                <Next step={h().next} />
                <div class={styles.stats}>
                  <Streak days={h().streak} />
                  <Calibration score={h().calibration} />
                </div>
              </div>

              <Show when={h().also.length}>
                <h2 class={styles.sectionTitle}>Also started</h2>
                <ul class={styles.also}>
                  <For each={h().also}>{(m) => <Started {...m} />}</For>
                </ul>
              </Show>

              <Show when={h().picks.length}>
                <div class={styles.sectionHead}>
                  <h2 class={styles.sectionTitle}>
                    {h().locked ? `${h().locked} more ${h().locked === 1 ? 'course' : 'courses'} with a subscription` : 'Start something new'}
                  </h2>
                  <Button variant="outline" size="sm" href={h().locked ? PRICING_HREF : '/catalog'}>
                    {h().locked ? 'See pricing' : 'See all courses'}
                  </Button>
                </div>
                <ul class={styles.picks}>
                  <For each={h().picks}>{(c) => <Pick {...c} />}</For>
                </ul>
              </Show>
            </>
          )}
        </Match>
      </Switch>
    </main>
  )
}

/** The one thing to do next: go on with a course, begin one, or, with nothing left to begin, where that leaves them. */
function Next(props: { step: NextStep }) {
  const navigate = useNavigate()
  const going = () => (props.step.kind === 'continue' ? props.step : undefined)
  const begin = () => (props.step.kind === 'start' ? props.step : undefined)
  const done = () => (props.step.kind === 'done' ? props.step : undefined)

  const [starting, setStarting] = createSignal(false)
  const [startFailed, setStartFailed] = createSignal(false)
  let gone = false
  onCleanup(() => (gone = true))

  // Enrolls, then opens the first lesson. If only that lesson can't be found
  // out, the course's page has it. A 402 means billing changed since it loaded,
  // so it is asked for again, and the page offers the subscription instead.
  const start = async (course: Course) => {
    setStarting(true)
    setStartFailed(false)
    try {
      await enroll(course.id)
      track('course_enroll', { course_id: course.id })
    } catch (error) {
      if (error instanceof ApiError && error.status === 402) void loadBilling(true).catch(() => {})
      setStartFailed(true)
      setStarting(false)
      return
    }
    const detail = await fetchCourse(course.id).catch(() => undefined)
    const first = detail?.modules.flatMap((m) => m.lessons ?? [])[0]
    if (!gone) navigate(first ? lessonHref(course.id, first.code) : courseHref(course.id))
  }

  return (
    <section class={styles.next} aria-label="Your next lesson">
      <Switch>
        <Match when={going()}>
          {(g) => {
            const m = () => g().mine
            return (
              <>
                <p class={styles.kicker}>{m().next ? m().course.title : 'Your course'}</p>
                <h2 class={styles.nextTitle}>{m().next?.title ?? m().course.title}</h2>
                <p class={styles.nextMeta}>
                  {m().next
                    ? `Lesson ${m().next!.number} of ${m().course.lessonCount}, ${formatLength(m().next!.minutes)}`
                    : `${lessonsDone(m())} done`}
                </p>
                <Bar mine={m()} />
                <div class={styles.actions}>
                  <Show
                    when={!g().locked}
                    fallback={
                      <Button size="lg" href={PRICING_HREF}>
                        Subscribe to continue
                      </Button>
                    }
                  >
                    <Button size="lg" href={m().next ? lessonHref(m().course.id, m().next!.code) : courseHref(m().course.id)}>
                      {m().enrollment.lessonsDone ? 'Continue' : 'Start'}
                    </Button>
                  </Show>
                  <Button size="lg" variant="outline" href={courseHref(m().course.id)}>
                    All lessons
                  </Button>
                </div>
              </>
            )
          }}
        </Match>
        <Match when={begin()}>
          {(b) => {
            const c = () => b().course
            const free = () => c().isFree && !!billing() && !subscribed()
            return (
              <>
                <p class={styles.kicker}>{b().first ? `Start here${free() ? ", it's free" : ''}` : 'Your next course'}</p>
                <h2 class={styles.nextTitle}>{c().title}</h2>
                <p class={styles.nextText}>{c().description}</p>
                <p class={styles.nextMeta}>
                  {plural(c().lessonCount, 'lesson')}, {formatLength(c().minutes)}
                </p>
                <Show when={startFailed()}>
                  <p class={styles.failed} role="alert">
                    The course didn't start. Try again.
                  </p>
                </Show>
                <div class={styles.actions}>
                  <Button size="lg" disabled={starting()} onClick={() => void start(c())}>
                    Start
                  </Button>
                  <Button size="lg" variant="outline" href={courseHref(c().id)}>
                    All lessons
                  </Button>
                </div>
              </>
            )
          }}
        </Match>
        <Match when={done()}>
          {(d) => {
            const title = () => {
              const { finished, locked } = d()
              if (!finished.length) return 'A subscription opens every course'
              if (!locked) return "You've finished every course"
              return `You've finished ${finished.length === 1 ? finished[0].course.title : plural(finished.length, 'course')}`
            }
            return (
              <>
                <p class={styles.kicker}>{d().finished.length ? 'All done' : 'Start here'}</p>
                <h2 class={styles.nextTitle}>{title()}</h2>
                <p class={styles.nextText}>
                  {d().locked ? 'The rest of the courses come with a subscription.' : 'New courses show up in Courses as they ship.'}
                </p>
                <div class={styles.actions}>
                  <Button size="lg" href={d().locked ? PRICING_HREF : '/catalog'}>
                    {d().locked ? 'See pricing' : 'See all courses'}
                  </Button>
                </div>
              </>
            )
          }}
        </Match>
      </Switch>
    </section>
  )
}

/** How far through a course the member is. */
function Bar(props: { mine: MyCourse }) {
  return (
    <span class={styles.track} role="img" aria-label={`${lessonsDone(props.mine)} done`}>
      <span class={styles.fill} style={{ width: `${props.mine.enrollment.progress}%` }} />
    </span>
  )
}

function Streak(props: { days: number }) {
  return (
    <section class={styles.stat}>
      <h2 class={styles.statTitle}>{props.days ? `${plural(props.days, 'day')} in a row` : 'No streak yet'}</h2>
      <div class={styles.week} aria-hidden="true">
        <For each={streakWeek(props.days, new Date())}>
          {(d) => <span classList={{ [styles.on]: d.done, [styles.today]: d.today }}>{d.letter}</span>}
        </For>
      </div>
      <p class={styles.statText}>
        {props.days ? `Finish a lesson today to make it\u00a0${props.days + 1}.` : 'Finish a lesson today to start one.'}
      </p>
    </section>
  )
}

function Calibration(props: { score: number }) {
  return (
    <section class={styles.stat}>
      <h2 class={styles.statTitle}>{props.score ? `Calibration score: ${props.score}\u00a0of\u00a010` : 'No calibration score yet'}</h2>
      <p class={styles.statText}>
        {props.score
          ? `When you say you're sure, you're right ${props.score} times out of\u00a010.`
          : 'Say how sure you are about 10 answers to get one.'}
      </p>
    </section>
  )
}

function Started(props: MyCourse) {
  const domain = () => domainStyle(props.course.domain)
  return (
    <li>
      <a href={courseHref(props.course.id)} class={styles.started}>
        <Critter kind={domain().kind} hue={domain().hue} size={40} />
        <span class={styles.startedText}>
          <Show when={props.next}>
            <span class={styles.kicker}>{props.course.title}</span>
          </Show>
          <span class={styles.startedTitle}>{props.next?.title ?? props.course.title}</span>
          <Bar mine={props} />
          <span class={styles.statText}>{lessonsDone(props)}</span>
        </span>
      </a>
    </li>
  )
}

function Pick(props: Course) {
  return (
    <li>
      <a href={courseHref(props.id)} class={styles.pick}>
        <span class={styles.pickTitle}>{props.title}</span>
        <span class={styles.pickText}>{props.description}</span>
        <span class={styles.statText}>
          {levelLabel(props.level)}, {formatLength(props.minutes)}
        </span>
      </a>
    </li>
  )
}
