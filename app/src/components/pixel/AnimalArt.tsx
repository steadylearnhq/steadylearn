import { animalVars, type Animal } from '../../lib/subject'
import { ANIMALS } from './art/animals'
import PixelArt from './PixelArt'
import styles from './AnimalArt.module.css'

type AnimalArtProps = {
  animal: Animal
  size?: number
  /** Sets it on a rounded tile of its own colour, as the header's avatar is. */
  tile?: boolean
  label?: string
  class?: string
}

/** An animal in its own colours, whichever subject it is shown under. For a domain's: `animal={subject(id).animal}`. */
export default function AnimalArt(props: AnimalArtProps) {
  return (
    <span class={`${styles.animal} ${props.tile ? styles.tile : ''} ${props.class ?? ''}`} style={animalVars(props.animal)}>
      <PixelArt art={ANIMALS[props.animal]} size={props.size} label={props.label} />
    </span>
  )
}
