import { A } from '@solidjs/router'
import { Show } from 'solid-js'
import SaveButton from '../../components/SaveButton'
import CoursePicture from '../../components/pixel/CoursePicture'
import { formatLength, type Course } from '../../data/catalog'
import type { Enrollment } from '../../lib/enrollments'
import CourseStatus from './CourseStatus'
import styles from './CourseRow.module.css'

type CourseRowProps = {
  course: Course
  enrollment?: Enrollment
  /** Says that the course is free. */
  free?: boolean
  /** Whether it's saved for later. Undefined when it can't be, and then there is no button. */
  saved?: boolean
}

/** A course on its subject's panel, whose colours it takes. */
export default function CourseRow(props: CourseRowProps) {
  return (
    <div class={styles.item}>
      <A href={`/courses/${props.course.id}`} class={styles.row} classList={{ [styles.savable]: props.saved !== undefined }}>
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
      <Show when={props.saved !== undefined}>
        <SaveButton courseId={props.course.id} title={props.course.title} saved={!!props.saved} class={styles.save} />
      </Show>
    </div>
  )
}
