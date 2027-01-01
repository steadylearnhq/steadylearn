import { A } from '@solidjs/router'
import { Show } from 'solid-js'
import CoursePicture from '../../components/pixel/CoursePicture'
import { formatLength, type Course } from '../../data/catalog'
import type { Enrollment } from '../../lib/enrollments'
import CourseStatus from './CourseStatus'
import styles from './CourseRow.module.css'

/** A course on its subject's panel, whose colours it takes. `free` says that it is. */
export default function CourseRow(props: { course: Course; enrollment?: Enrollment; free?: boolean }) {
  return (
    <A href={`/courses/${props.course.id}`} class={styles.row}>
      <CoursePicture course={props.course} size={40} class={styles.picture} />
      <span class={styles.text}>
        <span class={styles.title}>{props.course.title}</span>
        <span class={styles.about}>
          {props.course.description} {formatLength(props.course.minutes).replace(' ', '\u00a0')}
          {props.free && ',\u00a0free'}
        </span>
      </span>
      <Show when={props.enrollment}>
        {(e) => (
          <span class={styles.status}>
            <CourseStatus course={props.course} enrollment={e()} />
          </span>
        )}
      </Show>
    </A>
  )
}
