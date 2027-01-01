import { For } from 'solid-js'
import AnimalArt from '../../components/pixel/AnimalArt'
import { PICKABLE } from '../../lib/animal'
import { animalVars, type Animal } from '../../lib/subject'
import styles from './Account.module.css'

type Pickable = (typeof PICKABLE)[number]

const NAMES: Record<Pickable, string> = {
  rabbit: 'Rabbit',
  elephant: 'Elephant',
  crocodile: 'Crocodile',
  owl: 'Owl',
  parrot: 'Parrot',
  cat: 'Cat',
}

/** The member's name under their animal, in its colours, and the others to pick from. */
export default function AnimalCard(props: { name: string; animal: Animal; onPick: (animal: Pickable) => void }) {
  return (
    <section class={styles.animalCard} style={animalVars(props.animal)} aria-label="Your animal">
      <AnimalArt animal={props.animal} class={styles.portrait} />
      <p class={styles.name}>{props.name}</p>
      <p class={styles.pickTitle} aria-hidden="true">
        Pick your animal
      </p>
      <div class={styles.animals} role="group" aria-label="Pick your animal">
        <For each={PICKABLE}>
          {(id) => (
            <button
              type="button"
              class={styles.animal}
              aria-label={NAMES[id]}
              aria-pressed={props.animal === id}
              onClick={() => props.onPick(id)}
            >
              <AnimalArt animal={id} class={styles.animalArt} />
            </button>
          )}
        </For>
      </div>
    </section>
  )
}
