import { For } from 'solid-js'
import { ANIMALS } from '../../components/pixel/art/animals'
import PixelArt from '../../components/pixel/PixelArt'
import { DOMAINS, coursesIn, plural, type DomainId } from '../../data/catalog'
import { subject } from '../../lib/subject'
import styles from './Subjects.module.css'

// How much of the grid each subject takes; the others take a wide tile.
const SHAPES: Partial<Record<DomainId, 'large' | 'small'>> = { dist: 'large', comp: 'small', crypto: 'small' }
const ANIMAL_SIZE = { large: 352, wide: 176, small: 144 }

/** Every subject with its animal; each opens the catalog on that subject. */
export default function Subjects() {
  return (
    <section class={styles.grid} aria-label="Subjects">
      <For each={DOMAINS}>
        {(d) => {
          const shape = SHAPES[d.id] ?? 'wide'
          const { animal, vars } = subject(d.id)
          return (
            <a href={`/catalog?domain=${d.id}`} class={`${styles.tile} ${styles[shape]}`} style={vars}>
              <span class={styles.name}>{d.name}</span>
              <span class={styles.count}>{plural(coursesIn(d.id).length, 'course')}</span>
              <PixelArt art={ANIMALS[animal]} size={ANIMAL_SIZE[shape]} class={styles.animal} />
            </a>
          )
        }}
      </For>
    </section>
  )
}
