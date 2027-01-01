import { Show } from 'solid-js'
import Progress from '../../components/Progress'
import { plural, type Course } from '../../data/catalog'
import type { Enrollment } from '../../lib/enrollments'
import { Tick } from './icons'
import styles from './CourseStatus.module.css'

/** How far the member is through a course they've started: the lessons done over a bar, or that it's finished. `free` adds that the course is. */
export default function CourseStatus(props: { course: Course; enrollment: Enrollment; free?: boolean; size?: 'md' | 'lg' }) {
  return (
    <Show
      when={props.enrollment.progress < 100}
      fallback={
        <span class={styles.finished}>
          <Tick size={20} stroke={3.5} />
          Finished{props.free && ', free'}
        </span>
      }
    >
      <span class={styles.going} classList={{ [styles.lg]: props.size === 'lg' }}>
        <span class={styles.count}>
          {props.enrollment.lessonsDone} of {plural(props.course.lessonCount, 'lesson')}
          {props.free && ', free'}
        </span>
        <Progress value={props.enrollment.progress} size={props.size} />
      </span>
    </Show>
  )
}
