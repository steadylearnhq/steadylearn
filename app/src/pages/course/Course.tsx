import { A, useParams } from '@solidjs/router'
import { createSignal, For, Match, Show, Switch } from 'solid-js'
import Button from '../../components/Button'
import CoursePreview from '../../components/course-preview/CoursePreview'
import Critter from '../../components/Critter'
import {
  domainDot,
  domainName as ownDomainName,
  formatLength,
  levelLabel,
  plural,
  type Course,
  type Lesson,
  type Module,
} from '../../data/catalog'
import { STEP_BY_KEY } from '../../data/lessonSteps'
import { CHECKOUT_HREF } from '../../lib/billing'
import type { Feedback } from '../../lib/enrollments'
import { lessonHref } from '../../lib/lessons'
import { useAccent } from '../../lib/accent'
import { usePageTitle } from '../../lib/title'
import NotFound from '../NotFound'
import { PRICE } from '../subscription/plans'
import styles from './Course.module.css'
import FeedbackDialog, { RATINGS } from './FeedbackDialog'
import { useCourse, type CourseAction } from './useCourse'

/** A module's lessons and length; for an enrolled member, how many of its lessons they've done. */
const moduleMeta = (m: Module, isDone?: (l: Lesson) => boolean) => {
  if (!m.lessons) return plural(m.lessonCount, 'lesson')
  const minutes = m.lessons.reduce((sum, l) => sum + l.minutes, 0)
  return isDone
    ? `${m.lessons.filter(isDone).length} of ${m.lessons.length} done · ${minutes} min`
    : `${plural(m.lessons.length, 'lesson')} · ${minutes} min`
}

// Break-its don't carry a critter of their own, so each takes the next hue in turn.
const BREAK_HUES = [255, 165, 85, 205, 290, 35]

const Check = (props: { size: number }) => (
  <svg width={props.size} height={props.size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
)

const Chevron = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M9 6l6 6-6 6" />
  </svg>
)

/**
 * A course's own page, open to everyone. Before enrolling it says what the
 * course covers and starts it, through sign-up for a visitor and through
 * checkout for a member who needs a subscription; after, it is the member's
 * progress through it.
 */
export default function CoursePage() {
  const params = useParams<{ id: string }>()
  const page = useCourse(() => params.id)
  const { loaded, enrolled, locked, unlocked, isDone, nextLesson, trailer, domainName, prerequisites, followUps, chapters } = page

  usePageTitle(() => loaded()?.title ?? '')

  useAccent(() => loaded()?.domain)

  const [previewing, setPreviewing] = createSignal(false)
  const [feedbackOpen, setFeedbackOpen] = createSignal(false)
  const sendFeedback = async (feedback: Feedback) => {
    await page.sendFeedback(feedback)
    setFeedbackOpen(false)
  }

  /** The main button as a link, or as the button that enrolls. */
  const startProps = (action: CourseAction) =>
    action.kind === 'start' ? { onClick: () => void page.start() } : { href: action.href }

  /** What the course costs someone who can't take it yet. */
  const priceNote = () => {
    if (page.member() && !locked()) return undefined
    if (loaded()?.isFree) return 'Free with an account'
    const count = page.courseCount()
    return `${PRICE} a month for all ${count ? `${count} ` : ''}courses`
  }

  /** The side column once enrolled: progress, counted from the marks so it moves with the checkboxes, outcomes as the member unlocks them, and their feedback. */
  const EnrolledPanels = () => (
    <>
      <div class={styles.panel}>
        <div class={styles.progressHead}>
          <span class={styles.statLabel}>Progress</span>
          <span class={styles.progressRow}>
            <span class={styles.statValue}>
              {page.doneCount()} of {loaded()!.lessonCount}
            </span>
            <span class={styles.statSub}>{page.progress()}%</span>
          </span>
          <span class={styles.bar} aria-hidden="true">
            <For each={loaded()!.modules.flatMap((m) => m.lessons ?? [])}>{(l) => <span classList={{ [styles.barDone]: isDone(l) }} />}</For>
          </span>
        </div>
      </div>

      <Show when={loaded()?.outcomes.length}>
        <div class={styles.panel}>
          <div class={styles.panelHead}>
            <h2 class={styles.sectionTitle}>Outcomes</h2>
            <span class={styles.panelNote}>
              {loaded()!.outcomes.filter(unlocked).length} of {loaded()!.outcomes.length} unlocked
            </span>
          </div>
          <ul class={styles.numbered}>
            <For each={loaded()!.outcomes}>
              {(o) => (
                <li class={styles.outcome} classList={{ [styles.unlocked]: unlocked(o) }}>
                  <span class={styles.ring}>
                    <Check size={12} />
                  </span>
                  <span class={styles.outcomeText}>
                    <Show when={unlocked(o)}>
                      <span class="visually-hidden">Unlocked: </span>
                    </Show>
                    {o.statement}
                  </span>
                  <Show when={o.lesson}>
                    <span class={styles.where}>
                      {unlocked(o) ? 'via' : 'in'} {o.lesson}
                    </span>
                  </Show>
                </li>
              )}
            </For>
          </ul>
        </div>
      </Show>

      <Show when={!locked() || enrolled()?.feedback}>
        <div class={styles.panel}>
          <div class={`${styles.panelHead} ${styles.tight}`}>
            <h2 class={styles.sectionTitle}>{enrolled()?.feedback ? 'Your feedback' : 'Leave a feedback'}</h2>
            <Show when={enrolled()?.feedback && !locked()}>
              <button type="button" class={styles.edit} onClick={() => setFeedbackOpen(true)}>
                Edit
              </button>
            </Show>
          </div>
          <Show
            when={enrolled()?.feedback}
            fallback={
              <>
                <p class={styles.feedbackBlurb}>Tell the course author what is working and what is not. It takes a minute.</p>
                <Button variant="outline" size="md" class={styles.feedbackButton} onClick={() => setFeedbackOpen(true)}>
                  Leave a feedback
                </Button>
              </>
            }
          >
            {/* The design dates the feedback beside its rating, which waits for the API to send when it was left. */}
            {(f) => (
              <div class={styles.sent}>
                <div class={styles.sentRating}>
                  <span class={styles.sentStars} role="img" aria-label={`${f().rating} of 5 stars`}>
                    <For each={RATINGS}>{(_, i) => <span classList={{ [styles.lit]: i() < f().rating }}>★</span>}</For>
                  </span>
                  <span class={styles.sentLabel}>{RATINGS[f().rating - 1]}</span>
                </div>
                <Show when={f().message.trim()} fallback={<span class={styles.noMessage}>No message added.</span>}>
                  <p class={styles.sentMessage}>{f().message}</p>
                </Show>
              </div>
            )}
          </Show>
        </div>
      </Show>
    </>
  )

  return (
    <Switch>
      <Match when={page.notFound()}>
        <NotFound />
      </Match>
      <Match when={page.error()}>
        <main class={styles.page}>
          <div class={styles.status} role="alert">
            <span class={styles.statusTitle}>This course didn't load.</span>
            <button type="button" class={styles.retry} onClick={() => page.refetch()}>
              Try again
            </button>
          </div>
        </main>
      </Match>
      <Match when={!loaded()}>
        <main class={styles.page}>
          <div class={styles.status} aria-busy="true">
            <span class={styles.loading}>Loading the course…</span>
          </div>
        </main>
      </Match>
      <Match when={loaded()}>
        {(c) => (
          <main class={styles.page}>
            <section class={styles.head}>
              <div class={styles.headText}>
                <nav class={styles.crumbs} aria-label="Breadcrumb">
                  <A href="/catalog" class={styles.crumb}>
                    Catalog
                  </A>
                  <span aria-hidden="true">/</span>
                  <A href={`/catalog?domain=${c().domain}`} class={styles.crumb}>
                    <span class={styles.dot} style={{ background: domainDot(c().domain) }} />
                    {domainName(c().domain)}
                  </A>
                </nav>
                <h1 class={styles.title}>{c().title}</h1>
                <p class={styles.overview}>{c().overview || c().description}</p>
              </div>
              <div class={styles.cta}>
                <div class={styles.ctaRow}>
                  <Show when={trailer()}>
                    <button type="button" class={styles.preview} onClick={() => setPreviewing(true)}>
                      <span class={styles.previewGlyph} aria-hidden="true">
                        ▶
                      </span>
                      Preview
                    </button>
                  </Show>
                  <Show when={!enrolled() && page.action()}>
                    {(action) => (
                      <Button
                        variant="primary"
                        size="md"
                        disabled={page.starting()}
                        {...startProps(action())}
                      >
                        {page.starting() ? 'Starting…' : 'Start the course'}
                      </Button>
                    )}
                  </Show>
                </div>
                <Show
                  when={page.startFailed() && !locked()}
                  fallback={<Show when={!enrolled() && priceNote()}>{(note) => <span class={styles.ctaNote}>{note()}</span>}</Show>}
                >
                  <span class={styles.ctaNote} role="alert">
                    That didn't go through. Try again.
                  </span>
                </Show>
                <Show when={previewing() && trailer()}>
                  {(t) => (
                    <CoursePreview
                      courseId={c().id}
                      source="course_page"
                      title={c().title}
                      domain={domainName(c().domain) || ownDomainName(c().domain)}
                      dot={domainDot(c().domain)}
                      trailer={t()}
                      onClose={() => setPreviewing(false)}
                    />
                  )}
                </Show>
              </div>
            </section>

            {/* The design's rating and enrolled count wait for the API to send them. */}
            <Show when={!enrolled()}>
              <section class={styles.stats}>
                <div class={styles.stat}>
                  <span class={styles.statLabel}>Level</span>
                  <span class={styles.statValue}>{levelLabel(c().level)}</span>
                  <Show when={c().assumes}>
                    <span class={styles.statSub}>{c().assumes}</span>
                  </Show>
                </div>
                <div class={styles.stat}>
                  <span class={styles.statLabel}>Length</span>
                  <span class={styles.statValue}>{formatLength(c().minutes)}</span>
                  <span class={styles.statSub}>
                    {plural(c().lessonCount, 'lesson')} · {plural(c().modules.length, 'section')}
                  </span>
                </div>
              </section>
            </Show>

            <Show when={enrolled() && locked()}>
              <section class={styles.upNextBand}>
                <Critter kind="circle" hue={255} size={48} />
                <div class={styles.upNextText}>
                  <span class={styles.upNextMeta}>Included with the subscription</span>
                  <span class={`${styles.upNextTitle} ${styles.lockedTitle}`}>Subscribe to pick up where you left off</span>
                </div>
                <Button variant="primary" size="md" class={styles.resume} href={CHECKOUT_HREF}>
                  Subscribe →
                </Button>
              </section>
            </Show>

            <Show when={enrolled() && !locked() && nextLesson()}>
              {(l) => (
                <section class={styles.upNextBand}>
                  <Critter kind="circle" hue={255} size={48} />
                  <div class={styles.upNextText}>
                    <span class={styles.upNextMeta}>
                      Up next · {STEP_BY_KEY[l().steps[0]]?.name ?? 'Lesson'} · {l().minutes} min
                    </span>
                    <span class={styles.upNextTitle}>
                      {l().code} {l().title}
                    </span>
                  </div>
                  <Button variant="primary" size="md" class={styles.resume} href={lessonHref(c().id, l().code)}>
                    Resume lesson →
                  </Button>
                </section>
              )}
            </Show>

            <section class={styles.body}>
              <div class={styles.syllabus}>
                <div class={styles.syllabusHead}>
                  <h2 class={styles.sectionTitle}>Syllabus</h2>
                  <Show when={chapters.anyFoldable()}>
                    <button type="button" class={styles.edit} onClick={chapters.toggleAll}>
                      {chapters.anyOpen() ? 'Close all' : 'Open all'}
                    </button>
                  </Show>
                  <Show when={page.markFailed() && !locked()}>
                    <span class={styles.syllabusNote} role="alert">
                      That didn't save. Try again.
                    </span>
                  </Show>
                </div>
                <For each={c().modules}>
                  {(m, i) => {
                    const isOpen = () => chapters.isOpen(i())
                    const panel = `module-${i()}`
                    return (
                      <div class={styles.module} classList={{ [styles.open]: isOpen() }}>
                        <button
                          type="button"
                          class={styles.moduleHead}
                          aria-expanded={isOpen()}
                          aria-controls={panel}
                          disabled={!chapters.foldable(m)}
                          onClick={() => chapters.toggle(i())}
                        >
                          <span class={styles.chevron}>
                            <Chevron />
                          </span>
                          <span class={styles.code}>{String(i() + 1).padStart(2, '0')}</span>
                          <span class={styles.moduleTitle}>{m.title}</span>
                          <span class={styles.moduleMeta}>
                            <span>{moduleMeta(m, enrolled() ? isDone : undefined)}</span>
                          </span>
                        </button>
                        <Show when={isOpen() && m.lessons?.length}>
                          <ul id={panel} class={styles.lessons}>
                            <For each={m.lessons}>
                              {(l) => {
                                const done = () => isDone(l)
                                const next = () => nextLesson()?.code === l.code
                                const titleState = () => ({ [styles.doneTitle]: done(), [styles.nextTitle]: next() })
                                return (
                                  <li class={styles.lesson} classList={{ [styles.enrolledLesson]: !!enrolled() }}>
                                    <span />
                                    <Show when={enrolled()}>
                                      <button
                                        type="button"
                                        role="checkbox"
                                        aria-checked={done()}
                                        aria-label={`${done() ? 'Mark not done' : 'Mark done'}: ${l.title}`}
                                        class={styles.checkbox}
                                        classList={{ [styles.checked]: done(), [styles.upNext]: next() }}
                                        disabled={locked()}
                                        onClick={() => page.markDone(l.code, !done())}
                                      >
                                        <Check size={12} />
                                      </button>
                                    </Show>
                                    <span class={styles.code}>{l.code}</span>
                                    <span class={styles.lessonName}>
                                      {/* Only a member who can take the course opens its lessons; the API turns anyone else away. */}
                                      <Show
                                        when={enrolled() && !locked()}
                                        fallback={
                                          <span class={styles.lessonTitle} classList={titleState()}>
                                            {l.title}
                                          </span>
                                        }
                                      >
                                        <A
                                          href={lessonHref(c().id, l.code)}
                                          class={`${styles.lessonTitle} ${styles.lessonLink}`}
                                          classList={titleState()}
                                        >
                                          {l.title}
                                        </A>
                                      </Show>
                                      <Show when={next()}>
                                        <span class={styles.upNextLabel}>Up next</span>
                                      </Show>
                                    </span>
                                    <span class={styles.duration}>{l.minutes} min</span>
                                  </li>
                                )
                              }}
                            </For>
                          </ul>
                        </Show>
                      </div>
                    )
                  }}
                </For>
              </div>

              <aside class={styles.aside}>
                <Show when={!enrolled()} fallback={<EnrolledPanels />}>
                  <Show when={c().requirements.length}>
                    <div class={styles.panel}>
                      <h2 class={styles.sectionTitle}>What you need to know</h2>
                      <ol class={styles.numbered}>
                        <For each={c().requirements}>
                          {(r, i) => (
                            <li class={styles.numberedItem}>
                              <span class={styles.number}>{String(i() + 1).padStart(2, '0')}</span>
                              <span title={r.detail || undefined}>{r.title}</span>
                            </li>
                          )}
                        </For>
                      </ol>
                    </div>
                  </Show>

                  <Show when={c().outcomes.length}>
                    <div class={styles.panel}>
                      <h2 class={styles.sectionTitle}>You'll be able to</h2>
                      <ol class={styles.numbered}>
                        <For each={c().outcomes}>
                          {(o, i) => (
                            <li class={styles.numberedItem}>
                              <span class={styles.number}>{String(i() + 1).padStart(2, '0')}</span>
                              <span>{o.statement}</span>
                            </li>
                          )}
                        </For>
                      </ol>
                    </div>
                  </Show>

                  <Show when={c().breakItDetails.length}>
                    <div class={styles.panel}>
                      <h2 class={styles.sectionTitle}>You'll break</h2>
                      <ul class={styles.breaks}>
                        <For each={c().breakItDetails}>
                          {(b, i) => (
                            <li class={styles.break}>
                              <Critter kind="circle" hue={BREAK_HUES[i() % BREAK_HUES.length]} size={30} track={false} />
                              <span class={styles.breakText}>
                                <span class={styles.breakName}>{b.name}</span>
                                <Show when={b.description}>
                                  <span class={styles.breakDescription}>{b.description}</span>
                                </Show>
                              </span>
                              <Show when={b.par}>
                                <span class={styles.par}>par {b.par}</span>
                              </Show>
                            </li>
                          )}
                        </For>
                      </ul>
                    </div>
                  </Show>
                </Show>
              </aside>
            </section>

            <Show when={!enrolled() && prerequisites().length}>
              <section class={styles.related}>
                <div class={styles.relatedHead}>
                  <h2 class={styles.sectionTitle}>Before you start</h2>
                  <span class={styles.relatedNote}>courses that make this one easier</span>
                </div>
                <div class={styles.cards}>
                  <For each={prerequisites()}>
                    {(p) => <RelatedCard course={p.course} domainName={domainName(p.course.domain)} tag={p.optional ? 'optional' : 'recommended'} />}
                  </For>
                </div>
              </section>
            </Show>

            <Show when={enrolled() && followUps().length}>
              <section class={styles.related}>
                <div class={styles.relatedHead}>
                  <h2 class={styles.sectionTitle}>We also recommend</h2>
                  <span class={styles.relatedNote}>courses that build on this one</span>
                </div>
                <div class={styles.cards}>
                  <For each={followUps()}>
                    {(f) => <RelatedCard course={f} domainName={domainName(f.domain)} tag="next step" />}
                  </For>
                </div>
              </section>
            </Show>

            <Show when={feedbackOpen() && enrolled()}>
              {(e) => (
                <FeedbackDialog
                  courseTitle={c().title}
                  current={e().feedback}
                  onClose={() => setFeedbackOpen(false)}
                  onSend={sendFeedback}
                />
              )}
            </Show>
          </main>
        )}
      </Match>
    </Switch>
  )
}

function RelatedCard(props: { course: Course; domainName: string; tag: string }) {
  return (
    <A href={`/courses/${props.course.id}`} class={styles.card}>
      <div class={styles.cardMeta}>
        <span class={styles.dot} style={{ background: domainDot(props.course.domain) }} />
        <span>{props.domainName}</span>
        <span class={styles.spacer} />
        <span class={styles.tag}>{props.tag}</span>
      </div>
      <span class={styles.cardTitle}>{props.course.title}</span>
      <span class={styles.cardDescription}>{props.course.description}</span>
      <div class={styles.cardFacts}>
        <span class={styles.level}>{levelLabel(props.course.level)}</span>
        <span>{formatLength(props.course.minutes)}</span>
        <span>{props.course.lessonCount} lessons</span>
      </div>
    </A>
  )
}
