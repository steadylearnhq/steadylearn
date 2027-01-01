import { Dynamic } from 'solid-js/web'
import type { StageOf } from '../../../lib/lessons'
import { labFor } from './labs'
import styles from './stages.module.css'

/** A lab: its title above what its component draws, which has the page's whole width. */
export default function InteractiveStage(props: { stage: StageOf<'interactive'> }) {
  return (
    <>
      <h2 class={styles.title}>{props.stage.content.title ?? 'Lab'}</h2>
      <Dynamic component={labFor(props.stage.content.component)} content={props.stage.content} />
    </>
  )
}
