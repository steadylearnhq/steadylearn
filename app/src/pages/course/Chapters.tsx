import { A } from '@solidjs/router'
import { For, Match, Show, Switch } from 'solid-js'
import { Dynamic } from 'solid-js/web'
import Button from '../../components/Button'
import PixelArt from '../../components/pixel/PixelArt'
import { plural, type CourseDetail, type Lesson, type Module } from '../../data/catalog'
import { chapterPicture } from './chapterPictures'
import { Check, Chevron, Lock, Play } from './icons'
import type { CourseState } from './useCourse'
import styles from './Chapters.module.css'

/**
 * The course's chapters, each with its lessons. A visitor's lessons lead to
 * sign-up; a member's open, and a locked one says what it needs. For an
 * enrolled member the circle beside each marks it done. A chapter whose
 * lessons the API keeps private shows how many it has and doesn't fold.
 */
export default function Chapters(props: { course: CourseDetail; page: CourseState }) {
  const fold = () => props.page.chapters

  /** How many lessons come before a chapter, since lessons are numbered through the course. */
  const before = (i: number) => props.course.modules.slice(0, i).reduce((sum, m) => sum + m.lessonCount, 0)

  const meta = (m: Module) => {
    if (!m.lessons?.length) return plural(m.lessonCount, 'lesson')
    const done = m.lessons.filter(props.page.isDone).length
    if (done) return `${done} of ${m.lessons.length} done`
    return `${plural(m.lessons.length, 'lesson')}, ${m.lessons.reduce((sum, l) => sum + l.minutes, 0)} min`
  }

  return (
    <>
      <div class={styles.head}>
        <h2 class={styles.heading}>What you will learn</h2>
        <Show when={fold().anyFoldable()}>
          <Button variant="soft" size="sm" onClick={fold().toggleAll}>
            {fold().anyOpen() ? 'Close all' : 'Open all'}
          </Button>
        </Show>
      </div>
      <div class={styles.list}>
        <For each={props.course.modules}>
          {(m, i) => {
            const open = () => fold().isOpen(i())
            const foldable = () => fold().foldable(m)
            const body = `chapter-${i()}`
            return (
              <section class={styles.chapter}>
                <h3 class={styles.title}>
                  <Dynamic
                    component={foldable() ? 'button' : 'div'}
                    type={foldable() ? 'button' : undefined}
                    class={styles.chapterHead}
                    classList={{ [styles.opened]: open() }}
                    aria-expanded={foldable() ? open() : undefined}
                    aria-controls={open() ? body : undefined}
                    onClick={foldable() ? () => fold().toggle(i()) : undefined}
                  >
                    <span class={styles.text}>
                      <span class={styles.name}>{m.title}</span>
                      <span class={styles.meta}>
                        <Show when={props.page.moduleDone(m)} fallback={meta(m)}>
                          <Check />
                          Done
                        </Show>
                      </span>
                    </span>
                    <Show when={chapterPicture(props.course.id, i())}>
                      {(art) => <PixelArt art={art()} class={styles.picture} />}
                    </Show>
                    <Show when={foldable()}>
                      <span class={styles.fold}>
                        <Chevron />
                      </span>
                    </Show>
                  </Dynamic>
                </h3>
                <Show when={open()}>
                  <ul id={body} class={styles.lessons}>
                    <For each={m.lessons}>
                      {(l, n) => <LessonRow lesson={l} number={before(i()) + n() + 1} page={props.page} />}
                    </For>
                  </ul>
                </Show>
              </section>
            )
          }}
        </For>
      </div>
    </>
  )
}

function LessonRow(props: { lesson: Lesson; number: number; page: CourseState }) {
  const done = () => props.page.isDone(props.lesson)
  const next = () => props.page.nextLesson()?.code === props.lesson.code
  const state = () => ({ [styles.done]: done(), [styles.next]: next() })
  /** The lesson's number, or a mark for one that is done or next. */
  const mark = () => (
    <Switch fallback={props.number}>
      <Match when={done()}>
        <Check />
      </Match>
      <Match when={next()}>
        <Play size={16} />
      </Match>
    </Switch>
  )

  return (
    <li class={styles.lesson} classList={state()} aria-current={next() ? 'step' : undefined}>
      <Show
        when={props.page.enrolled() && !props.page.locked()}
        fallback={
          <span class={styles.mark}>
            {mark()}
            <Show when={done()}>
              <span class="visually-hidden">Done</span>
            </Show>
          </span>
        }
      >
        <button
          type="button"
          role="checkbox"
          aria-checked={done()}
          aria-label={`Done: ${props.lesson.title}`}
          title={done() ? 'Mark not done' : 'Mark done'}
          class={`${styles.mark} ${styles.toggle}`}
          onClick={() => props.page.markDone(props.lesson.code, !done())}
        >
          {mark()}
        </button>
      </Show>
      {/* The link covers the row; a member who isn't enrolled yet enrolls by opening a lesson. */}
      <div class={styles.lessonText}>
        <Switch fallback={<span class={styles.lessonTitle}>{props.lesson.title}</span>}>
          <Match when={props.page.lessonLink(props.lesson)}>
            {(href) => (
              <A href={href()} class={`${styles.lessonTitle} ${styles.cover}`}>
                {props.lesson.title}
              </A>
            )}
          </Match>
          <Match when={props.page.action()?.kind === 'start'}>
            <button
              type="button"
              class={`${styles.lessonTitle} ${styles.cover}`}
              aria-disabled={props.page.starting()}
              onClick={() => void props.page.start(props.lesson.code)}
            >
              {props.lesson.title}
            </button>
          </Match>
        </Switch>
        <Show when={props.page.failure(props.lesson)}>
          {(failure) => (
            <span class={styles.failed} role="alert">
              <span class="visually-hidden">{props.lesson.title}: </span>
              {failure() === 'start' ? "That didn't go through." : "That didn't save."} Try again.
            </span>
          )}
        </Show>
      </div>
      <span class={styles.length}>
        <Show when={props.page.locked()}>
          <Lock />
        </Show>
        {props.lesson.minutes} min
      </span>
    </li>
  )
}
