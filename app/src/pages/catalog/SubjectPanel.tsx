import { For, Show } from 'solid-js'
import AnimalArt from '../../components/pixel/AnimalArt'
import type { Course } from '../../data/catalog'
import type { Enrollment } from '../../lib/enrollments'
import { subject } from '../../lib/subject'
import { folds, SHOWN, type Group } from './arrange'
import CourseRow from './CourseRow'
import { Chevron } from './icons'
import styles from './SubjectPanel.module.css'

type SubjectPanelProps = {
  group: Group
  /** Whether a course of the group is in the list; one just taken off "Saved" isn't. */
  isShown: (course: Course) => boolean
  enrollmentOf: (courseId: string) => Enrollment | undefined
  /** Whether a course should say that it's free. */
  showFree: (course: Course) => boolean
  /** Whether a course is saved for later, or undefined when it can't be. */
  savedOf: (courseId: string) => boolean | undefined
  /** Keeps a long list behind "Show more". */
  folding: boolean
  open: boolean
  onToggle: () => void
  /** The only subject on the page, which lays its courses out in as many columns as fit. */
  alone: boolean
}

/** A subject and its courses, with its animal standing on the first. */
export default function SubjectPanel(props: SubjectPanelProps) {
  const folding = () => props.folding && folds(props.group.courses.length)
  const shown = () => (folding() && !props.open ? props.group.courses.slice(0, SHOWN) : props.group.courses).filter(props.isShown)

  return (
    <section class={styles.panel} style={subject(props.group.domain.id).vars}>
      <div class={styles.head}>
        <h2 class={styles.title}>{props.group.domain.name}</h2>
        <AnimalArt animal={subject(props.group.domain.id).animal} size={64} />
      </div>
      <ul class={styles.rows} classList={{ [styles.alone]: props.alone }}>
        <For each={shown()}>
          {(course) => (
            <li>
              <CourseRow
                course={course}
                enrollment={props.enrollmentOf(course.id)}
                free={props.showFree(course)}
                saved={props.savedOf(course.id)}
              />
            </li>
          )}
        </For>
      </ul>
      <Show when={folding()}>
        <button type="button" id={`more-${props.group.domain.id}`} class={styles.more} aria-expanded={props.open} onClick={() => props.onToggle()}>
          {props.open ? 'Show fewer' : `Show ${props.group.courses.length - SHOWN} more`}
          <Chevron size={20} stroke={2.75} up={props.open} />
        </button>
      </Show>
    </section>
  )
}
