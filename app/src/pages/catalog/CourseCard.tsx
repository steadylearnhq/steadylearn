import { A } from '@solidjs/router'
import { Show } from 'solid-js'
import CoursePicture from '../../components/pixel/CoursePicture'
import { formatLength, levelLabel, type Course } from '../../data/catalog'
import type { Enrollment } from '../../lib/enrollments'
import { subject } from '../../lib/subject'
import CourseStatus from './CourseStatus'
import styles from './CourseCard.module.css'

/** A course as a card in its subject's colours. `free` says that it is; `lead` is the first one drawn larger, over two columns. */
export default function CourseCard(props: { course: Course; enrollment?: Enrollment; free?: boolean; lead?: boolean }) {
  return (
    <A
      href={`/courses/${props.course.id}`}
      class={styles.card}
      classList={{ [styles.lead]: props.lead }}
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
  )
}
