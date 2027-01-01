import type { StageOf } from '../../../lib/lessons'
import Placeholder from './Placeholder'
import styles from './stages.module.css'

/** The lesson's questions, answered with a confidence. Drawn from its content once the first real ones exist. */
export default function QuestionsStage(_props: { stage: StageOf<'questions'> }) {
  return <Placeholder label="No questions yet" class={styles.questions} />
}
