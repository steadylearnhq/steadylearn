import type { StageOf } from '../../../lib/lessons'
import Placeholder from './Placeholder'
import styles from './stages.module.css'

/** What to keep from the lesson. Its takeaways replace the placeholder once they're written. */
export default function ReviewStage(_props: { stage: StageOf<'review'> }) {
  return (
    <>
      <h2 class={styles.title}>What to keep</h2>
      <Placeholder label="No review yet" class={styles.review} />
    </>
  )
}
