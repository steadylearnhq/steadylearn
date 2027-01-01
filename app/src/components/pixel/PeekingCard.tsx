import { Show, type JSX } from 'solid-js'
import { animalVars, type Animal } from '../../lib/subject'
import { PAW, PEEKING } from './art/peeking'
import AnimalArt from './AnimalArt'
import PixelArt from './PixelArt'
import styles from './PeekingCard.module.css'

type PeekingAnimal = keyof typeof PEEKING
type Face = keyof (typeof PEEKING)['rabbit']

type PeekingCardProps = {
  children: JSX.Element
  class?: string
} & (
  | {
      /** Looks over the card's top edge with both paws on it. */
      animal: PeekingAnimal
      /** Where it looks: `left` and `right` follow typing, `shut` hides its eyes from a password, `peek` opens one. */
      face?: Face
      sitting?: false
    }
  /** Sits on the card's top edge, whole. */
  | { animal: Animal; sitting: true; face?: undefined }
)

/** An outlined card with an animal at its top edge, as the auth pages and a locked lesson have. */
export default function PeekingCard(props: PeekingCardProps) {
  return (
    <div
      class={`${styles.root} ${props.class ?? ''}`}
      classList={{ [styles.sitting]: props.sitting, [styles.frog]: !props.sitting && props.animal === 'frog' }}
      style={animalVars(props.animal)}
    >
      <Show
        when={!props.sitting && PEEKING[props.animal as PeekingAnimal]}
        fallback={<AnimalArt animal={props.animal} size={144} class={styles.whole} />}
      >
        {(faces) => <PixelArt art={faces()[props.face ?? 'front']} size={160} class={styles.head} />}
      </Show>
      <div class={styles.card}>
        <Show when={!props.sitting}>
          <PixelArt art={PAW} class={`${styles.paw} ${styles.left}`} />
          <PixelArt art={PAW} class={`${styles.paw} ${styles.right}`} />
        </Show>
        {props.children}
      </div>
    </div>
  )
}
