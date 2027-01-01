import { Show } from 'solid-js'
import AnimalArt from '../../../components/pixel/AnimalArt'
import { accent } from '../../../lib/accent'
import { subject } from '../../../lib/subject'
import styles from './Placeholder.module.css'

type PlaceholderProps = {
  /** Says what isn't here yet. */
  label: string
  /** What is known about it, e.g. how long it will be. */
  detail?: string
  /** Sizes the panel: each stage gives it the room its real content will take. */
  class?: string
}

/** A panel in the subject's colours, with its animal, holding the place of content that doesn't exist yet. */
export default function Placeholder(props: PlaceholderProps) {
  const animal = () => {
    const domain = accent()
    return domain ? subject(domain).animal : 'rabbit'
  }

  return (
    <div class={`${styles.box} ${props.class ?? ''}`}>
      <AnimalArt animal={animal()} class={styles.animal} />
      <p class={styles.label}>{props.label}</p>
      <Show when={props.detail}>
        <p class={styles.detail}>{props.detail}</p>
      </Show>
    </div>
  )
}
