import { A, useParams } from '@solidjs/router'
import { createEffect, createSignal, For, Match, on, Show, Switch } from 'solid-js'
import Back from '../../components/Back'
import Button from '../../components/Button'
import CoursePreview from '../../components/course-preview/CoursePreview'
import { PICTURES } from '../../components/pixel/art/pictures'
import AnimalArt from '../../components/pixel/AnimalArt'
import CoursePicture from '../../components/pixel/CoursePicture'
import Progress from '../../components/Progress'
import SaveButton from '../../components/SaveButton'
import { formatLength, plural, type Course } from '../../data/catalog'
import { subject } from '../../lib/subject'
import { useAccent } from '../../lib/accent'
import { goBack } from '../../lib/history'
import { usePageTitle } from '../../lib/title'
import NotFound from '../NotFound'
import { PRICE } from '../subscription/plans'
import Chapters from './Chapters'
import FeedbackCard from './FeedbackCard'
import { Check, Play } from './icons'
import SideCard from './SideCard'
import { useCourse, type CourseState } from './useCourse'
import styles from './Course.module.css'

/**
 * A course's own page, open to everyone. Before enrolling it says what the
 * course covers and starts it, through sign-up for a visitor and through the
 * locked first lesson for a member who needs a subscription; after, it is the
 * member's progress through it.
 */
export default function CoursePage() {
  const params = useParams<{ id: string }>()
  const page = useCourse(() => params.id)
  const { loaded, enrolled, locked, unlocked, trailer, prerequisites, followUps } = page

  usePageTitle(() => loaded()?.title ?? '')

  useAccent(() => loaded()?.domain)

  const [previewing, setPreviewing] = createSignal(false)
  // The page stays when only the course changes, as with the browser's Back; its preview doesn't carry over.
  createEffect(on(() => params.id, () => setPreviewing(false), { defer: true }))

  /** What the course costs someone who can't take it yet. */
  const priceNote = () => {
    if (page.finished() || (page.member() && !locked())) return undefined
    if (loaded()?.isFree) return 'Free with an account'
    const count = page.courseCount()
    return `${PRICE} a month for all ${count ? `${count} ` : ''}courses`
  }

  return (
    <Switch>
      <Match when={page.notFound()}>
        <NotFound />
      </Match>
      <Match when={page.error()}>
        <main class={styles.page}>
          <div class={styles.status} role="alert">
            <p class={styles.statusTitle}>This course didn't load.</p>
            <Button variant="soft" size="lg" onClick={page.refetch}>
              Try again
            </Button>
          </div>
        </main>
      </Match>
      <Match when={!loaded()}>
        <main class={styles.page}>
          <div class={styles.status} aria-busy="true">
            <p class={styles.loading}>Loading the course…</p>
          </div>
        </main>
      </Match>
      <Match when={loaded()}>
        {(c) => (
          <main class={styles.page} style={subject(c().domain).vars}>
            <Button variant="plain" size="sm" href="/catalog" class={styles.back} onClick={goBack}>
              <Back />
              Back
            </Button>

            <section class={styles.hero}>
              <AnimalArt animal={subject(c().domain).animal} class={styles.animal} />
              <div class={styles.intro}>
                <h1 class={styles.title}>{c().title}</h1>
                <p class={styles.description}>{c().description}</p>
                <p class={styles.facts}>
                  {plural(c().lessonCount, 'lesson')}, {formatLength(c().minutes)}, {c().level}
                </p>
              </div>
              <div class={styles.actions}>
                <Show when={enrolled()}>
                  <div class={styles.progress}>
                    <p class={styles.progressText}>
                      {page.finished() ? 'Finished' : `${page.doneCount()} of ${plural(c().lessonCount, 'lesson')} done`}
                    </p>
                    <Progress size="lg" value={page.progress()} />
                  </div>
                </Show>
                <MainAction page={page} />
                <Show when={trailer()}>
                  <Button variant="card" size="lg" class={styles.second} onClick={() => setPreviewing(true)}>
                    <Play size={18} />
                    Watch course preview
                  </Button>
                </Show>
                <Show when={page.savedCourses()}>
                  {(saved) => (
                    <SaveButton
                      courseId={c().id}
                      saved={saved().includes(c().id)}
                      waiting={page.catalogLoading()}
                      class={styles.second}
                    />
                  )}
                </Show>
                <Show
                  when={page.startFailed() && !locked()}
                  fallback={<Show when={priceNote()}>{(note) => <p class={styles.note}>{note()}</p>}</Show>}
                >
                  <p class={`${styles.note} ${styles.failed}`} role="alert">
                    That didn't go through. Try again.
                  </p>
                </Show>
              </div>
            </section>

            {/* In the order a phone shows them; wider, the cards stand beside the chapters. */}
            <div class={styles.body}>
              <div class={styles.before}>
                <Show when={c().outcomes.length}>
                  <SideCard title="By the end you will be able to" art={PICTURES.crown}>
                    <ul class={styles.points}>
                      <For each={c().outcomes}>
                        {(o) => (
                          <li class={styles.point}>
                            <Show when={unlocked(o)} fallback={<span class={styles.square} aria-hidden="true" />}>
                              <span class={styles.tick}>
                                <Check />
                                <span class="visually-hidden">Done: </span>
                              </span>
                            </Show>
                            <span class={styles.pointText}>{o.statement}</span>
                          </li>
                        )}
                      </For>
                    </ul>
                  </SideCard>
                </Show>
                <Show when={c().requirements.length || (!enrolled() && prerequisites().length)}>
                  <SideCard title="What you should know before you start" art={PICTURES.bag}>
                    <Show when={c().requirements.length}>
                      <ul class={styles.points}>
                        <For each={c().requirements}>
                          {(r) => (
                            <li class={styles.point}>
                              <span class={styles.square} aria-hidden="true" />
                              <span class={styles.pointText}>
                                {r.title}
                                <Show when={r.detail}>
                                  <span class={styles.detail}>{r.detail}</span>
                                </Show>
                              </span>
                            </li>
                          )}
                        </For>
                      </ul>
                    </Show>
                    <Show when={!enrolled() && prerequisites().length}>
                      <Prerequisites list={prerequisites()} />
                    </Show>
                  </SideCard>
                </Show>
              </div>

              <Chapters course={c()} page={page} />

              <div class={styles.after}>
                <Show when={c().breakItDetails.length}>
                  <SideCard title="What you will break" art={PICTURES.bomb}>
                    <ul class={styles.breaks}>
                      <For each={c().breakItDetails}>
                        {(b) => (
                          <li class={styles.break} classList={{ [styles.described]: !!b.description }}>
                            {b.name}
                            <Show when={b.description}>
                              <span class={styles.detail}>{b.description}</span>
                            </Show>
                          </li>
                        )}
                      </For>
                    </ul>
                  </SideCard>
                </Show>
                <Show when={enrolled() && (!locked() || enrolled()?.feedback)}>
                  <FeedbackCard
                    course={c()}
                    feedback={enrolled()?.feedback}
                    editable={!locked()}
                    onSend={page.sendFeedback}
                  />
                </Show>
              </div>
            </div>

            <Show when={enrolled() && followUps().length}>
              <section class={styles.related}>
                <h2 class={styles.relatedTitle}>We also recommend</h2>
                <div class={styles.cards}>
                  <For each={followUps()}>{(f) => <RelatedCard course={f} />}</For>
                </div>
              </section>
            </Show>

            <Show when={previewing() && trailer()}>
              {(t) => (
                <CoursePreview course={c()} trailer={t()} onClose={() => setPreviewing(false)}>
                  {(leaveByStart) => (
                    <MainAction
                      page={page}
                      onPress={() => {
                        leaveByStart()
                        // Enrolling stays on the page, which says if it fails; a link leaves it, and the preview with it.
                        if (page.action()?.kind === 'start') setPreviewing(false)
                      }}
                    />
                  )}
                </CoursePreview>
              )}
            </Show>
          </main>
        )}
      </Match>
    </Switch>
  )
}

/** The page's main button: start the course, carry on with it, or subscribe to. Nothing once every lesson is done. */
function MainAction(props: { page: CourseState; onPress?: () => void }) {
  const label = () => {
    if (props.page.starting()) return 'Starting…'
    if (!props.page.enrolled()) return 'Start the course'
    return props.page.locked() ? 'Subscribe to continue' : 'Continue'
  }
  const href = () => {
    const action = props.page.action()
    return action && action.kind !== 'start' ? action.href : undefined
  }
  const start = () => {
    props.onPress?.()
    void props.page.start()
  }
  return (
    <Show when={!props.page.finished()}>
      <Show
        when={href()}
        fallback={
          // Waits, disabled, until it's known whether the member may take the course.
          <Button size="lg" class={styles.main} disabled={!props.page.action() || props.page.starting()} onClick={start}>
            {label()}
          </Button>
        }
      >
        {(to) => (
          <Button size="lg" class={styles.main} href={to()} onClick={() => props.onPress?.()}>
            {label()}
          </Button>
        )}
      </Show>
    </Show>
  )
}

/** Courses that make this one easier, under what to know before it. */
function Prerequisites(props: { list: { course: Course; optional: boolean }[] }) {
  const only = () => props.list.length === 1
  return (
    <div class={styles.prerequisites}>
      <Show when={!only()}>
        <p class={styles.prerequisitesNote}>Not sure? Take these first</p>
      </Show>
      <For each={props.list}>
        {(p) => (
          <A href={`/courses/${p.course.id}`} class={styles.prerequisite}>
            <CoursePicture course={p.course} size={40} />
            <span class={styles.prerequisiteText}>
              <span class={styles.prerequisiteTag}>
                {only() ? 'Not sure? Take this first' : p.optional ? 'Optional' : 'Recommended'}
              </span>
              <span class={styles.prerequisiteTitle}>{p.course.title}</span>
            </span>
          </A>
        )}
      </For>
    </div>
  )
}

/** A course to take after this one. */
function RelatedCard(props: { course: Course }) {
  return (
    <A href={`/courses/${props.course.id}`} class={styles.card} style={subject(props.course.domain).vars}>
      <CoursePicture course={props.course} size={72} />
      <span class={styles.cardText}>
        <span class={styles.cardTitle}>{props.course.title}</span>
        <span>{props.course.description}</span>
        <span class={styles.cardFacts}>
          {plural(props.course.lessonCount, 'lesson')}, {formatLength(props.course.minutes)}, {props.course.level}
        </span>
      </span>
    </A>
  )
}
