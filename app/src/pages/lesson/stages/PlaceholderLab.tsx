import Placeholder from './Placeholder'
import styles from './stages.module.css'

/** The lab drawn until a real one is registered for its key. */
export default function PlaceholderLab() {
  return <Placeholder label="Nothing to try yet" class={styles.lab} />
}
