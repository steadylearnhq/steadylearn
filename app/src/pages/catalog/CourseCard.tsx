import { A } from '@solidjs/router'
import { Show } from 'solid-js'
import SaveButton from '../../components/SaveButton'
import CoursePicture from '../../components/pixel/CoursePicture'
import { formatLength, levelLabel, type Course } from '../../data/catalog'
import type { Enrollment } from '../../lib/enrollments'
import { subject } from '../../lib/subject'
import CourseStatus from './CourseStatus'
import styles from './CourseCard.module.css'

type CourseCardProps = {
  course: Course
  enrollment?: Enrollment
  /** Says that the course is free. */
  free?: boolean
  /** The first card, drawn larger, over two columns. */
  lead?: boolean
  /** Whether it's saved for later. Undefined when it can't be, and then there is no button. */
  saved?: boolean
}

/** A course as a card in its subject's colours. */
export default function CourseCard(props: CourseCardProps) {
  return (
    <div class={styles.item}>
      <A
        href={`/courses/${props.course.id}`}
        class={styles.card}
        classList={{ [styles.lead]: props.lead, [styles.savable]: props.saved !== undefined }}
        style={subject(props.course.domain).vars}
      >
        <span class={styles.title}>{props.course.title}</span>
        <span class={styles.foot}>
          <span class={styles.text}>
            <span class={styles.description}>{props.course.description}</span>
            <Show
              when={props.enrollment}
              fallback={
                <span class={styles.facts}>
                  {levelLabel(props.course.level)}, {formatLength(props.course.minutes)}
                  {props.free && ', free'}
                </span>
              }
            >
              {(e) => <CourseStatus course={props.course} enrollment={e()} free={props.free} size="lg" />}
            </Show>
          </span>
          <CoursePicture course={props.course} class={styles.picture} />
        </span>
      </A>
      <Show when={props.saved !== undefined}>
        <SaveButton courseId={props.course.id} title={props.course.title} saved={!!props.saved} class={styles.save} />
      </Show>
    </div>
  )
}
