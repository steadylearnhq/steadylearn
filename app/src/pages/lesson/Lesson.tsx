import { Navigate, useLocation, useNavigate, useParams } from '@solidjs/router'
import { createEffect, createResource, createSignal, For, Match, Show, Switch } from 'solid-js'
import Button from '../../components/Button'
import { COURSES } from '../../data/catalog'
import { useAccent } from '../../lib/accent'
import { ApiError } from '../../lib/api'
import { loadBilling } from '../../lib/billing'
import { fetchCatalog } from '../../lib/catalog'
import { setLessonDone } from '../../lib/enrollments'
import { fetchLesson, lessonHref, type LessonPage } from '../../lib/lessons'
import { subject } from '../../lib/subject'
import { usePageTitle } from '../../lib/title'
import NotFound from '../NotFound'
import Locked from './Locked'
import InteractiveStage from './stages/InteractiveStage'
import { tabLabels } from './stages/labels'
import LearnStage from './stages/LearnStage'
import Placeholder from './stages/Placeholder'
import QuestionsStage from './stages/QuestionsStage'
import ReviewStage from './stages/ReviewStage'
import styles from './Lesson.module.css'

/**
 * A lesson's page: a tab for each of its stages, showing one at a time. The
 * stage is its number in the URL, counting from 1, since kinds can repeat. The
 * API decides who gets in: a member who needs a subscription is shown what it
 * gives, and one who hasn't started the course is sent to its page.
 */
export default function Lesson() {
  const params = useParams<{ id: string; code: string; stage?: string }>()
  const location = useLocation()
  const navigate = useNavigate()
  const [lesson, { mutate, refetch }] = createResource(
    () => ({ id: params.id, code: params.code }),
    ({ id, code }) => fetchLesson(id, code),
  )
  // Reading an errored resource throws, so the page reads this instead.
  const loaded = () => (lesson.state === 'ready' ? lesson() : undefined)
  const status = () => (lesson.error instanceof ApiError ? lesson.error.status : undefined)

  usePageTitle(() => {
    const l = loaded()
    return l ? `${l.code} ${l.title}` : ''
  })

  // The course's domain gives the lesson its colours, and the API sends it only
  // with the catalog. The lesson doesn't wait for that: the app's own copy knows
  // today's courses, and one it doesn't know is pink until the catalog is in.
  const [catalog] = createResource(
    () => params.id,
    () => fetchCatalog().catch(() => undefined),
  )
  const domain = () => {
    const inCourse = (c: { id: string }) => c.id === params.id
    return (catalog()?.courses.find(inCourse) ?? COURSES.find(inCourse))?.domain
  }
  useAccent(() => (loaded() ? domain() : undefined))

  /** The current stage's index in the lesson, or undefined when the URL names none of its stages. */
  const stageIndex = () => {
    const l = loaded()
    const raw = params.stage ?? ''
    if (!l || !/^\d+$/.test(raw)) return undefined
    const n = Number(raw)
    return n >= 1 && n <= l.stages.length ? n - 1 : undefined
  }
  const stage = () => {
    const i = stageIndex()
    return i === undefined ? undefined : loaded()?.stages[i]
  }

  // A missing, malformed or out-of-range stage opens the first. A lesson with
  // no stages stays on /1 rather than redirecting to itself.
  createEffect(() => {
    if (loaded() && stageIndex() === undefined && params.stage !== '1') {
      navigate(lessonHref(params.id, params.code, 1), { replace: true })
    }
  })

  // Not enrolled, yet allowed in: if the course's page sent them here as locked,
  // they have subscribed since billing was loaded, so it is asked for again.
  createEffect(() => {
    if (status() === 409) void loadBilling(true).catch(() => {})
  })

  const courseHref = (l: LessonPage) => `/courses/${encodeURIComponent(l.course.id)}`
  const last = (l: LessonPage) => (stageIndex() ?? 0) >= l.stages.length - 1

  // Finishing the last stage completes the lesson, then leads to the next one,
  // or back to the course after its last. A failure doesn't hold the member
  // up: they can still tick the lesson on the course's page.
  const [leaving, setLeaving] = createSignal(false)
  const finish = async (l: LessonPage) => {
    if (leaving()) return
    setLeaving(true)
    const from = location.pathname
    if (!l.done) {
      try {
        await setLessonDone(l.course.id, l.code, true)
        // They may still be here, on another tab: finishing again sends nothing.
        mutate((now) => (now?.code === l.code && now.course.id === l.course.id ? { ...now, done: true } : now))
      } catch (error) {
        console.error(`Failed to mark lesson ${l.code} of ${l.course.id} done`, error)
      }
    }
    setLeaving(false)
    // Unless they went somewhere else in the meantime.
    if (location.pathname === from) navigate(l.next ? lessonHref(l.course.id, l.next.code, 1) : courseHref(l))
  }

  return (
    <Switch>
      <Match when={status() === 404}>
        <NotFound />
      </Match>
      <Match when={status() === 402}>
        <Locked courseId={params.id} code={params.code} />
      </Match>
      <Match when={status() === 409}>
        <Navigate href={`/courses/${encodeURIComponent(params.id)}`} />
      </Match>
      <Match when={lesson.error}>
        <main class={styles.page}>
          <div class={styles.status} role="alert">
            <p class={styles.statusTitle}>This lesson didn't load.</p>
            <Button variant="soft" size="lg" onClick={() => void refetch()}>
              Try again
            </Button>
          </div>
        </main>
      </Match>
      <Match when={loaded()}>
        {(l) => (
          <main class={styles.page} style={domain() ? subject(domain()!).vars : undefined}>
            <div class={styles.head}>
              <div class={styles.heading}>
                <a href={courseHref(l())} class={styles.course}>
                  {l().course.title}
                </a>
                <h1 class={styles.title}>{l().title}</h1>
              </div>
              <Show when={l().stages.length}>
                <nav class={styles.tabs} classList={{ [styles.many]: l().stages.length > 3 }} aria-label="Lesson steps">
                  <For each={tabLabels(l().stages)}>
                    {(label, i) => (
                      <Button
                        variant={i() === stageIndex() ? 'primary' : 'plain'}
                        href={lessonHref(l().course.id, l().code, i() + 1)}
                        aria-current={i() === stageIndex() ? 'step' : undefined}
                      >
                        {label}
                      </Button>
                    )}
                  </For>
                </nav>
              </Show>
            </div>

            <div class={styles.stage} classList={{ [styles.learn]: stage()?.kind === 'learn', [styles.lab]: stage()?.kind === 'interactive' }}>
              {/* Keyed, so moving between two stages of one kind starts the second afresh. */}
              <Show when={stage()} keyed>
                {(s) => (
                  <Switch fallback={<Placeholder label="Nothing here yet" class={styles.empty} />}>
                    <Match when={s.kind === 'learn' && s}>{(learn) => <LearnStage stage={learn()} />}</Match>
                    <Match when={s.kind === 'interactive' && s}>{(lab) => <InteractiveStage stage={lab()} />}</Match>
                    <Match when={s.kind === 'questions' && s}>
                      {(questions) => <QuestionsStage stage={questions()} />}
                    </Match>
                    <Match when={s.kind === 'review' && s}>{(review) => <ReviewStage stage={review()} />}</Match>
                  </Switch>
                )}
              </Show>
              <Show when={!l().stages.length}>
                <Placeholder label="Nothing in this lesson yet" class={styles.empty} />
              </Show>

              <div class={styles.actions}>
                {/* The tabs go back within the lesson; this goes back from its start. */}
                <Show when={(stageIndex() ?? 0) === 0 && l().prev}>
                  {(prev) => (
                    <Button variant="plain" size="lg" href={lessonHref(l().course.id, prev().code, 1)}>
                      Previous lesson
                    </Button>
                  )}
                </Show>
                <Show
                  when={last(l())}
                  fallback={
                    <Button
                      variant="soft"
                      size="lg"
                      class={styles.next}
                      href={lessonHref(l().course.id, l().code, (stageIndex() ?? 0) + 2)}
                    >
                      Next
                    </Button>
                  }
                >
                  <Button size="lg" class={styles.next} aria-disabled={leaving()} onClick={() => void finish(l())}>
                    Finish lesson
                  </Button>
                </Show>
              </div>
            </div>
          </main>
        )}
      </Match>
      <Match when={true}>
        <main class={styles.page} aria-busy="true">
          <p class={styles.loading}>Loading the lesson…</p>
        </main>
      </Match>
    </Switch>
  )
}
