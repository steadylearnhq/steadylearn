import { For, Show } from 'solid-js'
import { subject as subjectOf } from '../../lib/subject'
import styles from './PixelArt.module.css'

/** One picture as the layers the design draws it in, each an SVG path of whole pixels. */
export type Art = {
  /** In the subject's main colour. */
  body?: string
  /** In its darker shade. */
  shade?: string
  white?: string
  /** Eyes and lines: near-black in both themes, or the text colour when `loose`. */
  dark?: string
  /** Small details, such as the insides of ears. */
  mark?: string
  /** In the colour of the text around it, for icons. */
  ink?: string
  /** Its dark details sit outside the body, straight on the page. */
  loose?: boolean
  /** The SVG viewBox, when it isn't 16 by 16. */
  view?: string
}

const LAYERS = ['body', 'shade', 'white', 'dark', 'mark', 'ink'] as const

type PixelArtProps = {
  art: Art
  /** Width and height in px; leave it out to size it in CSS through `class`. */
  size?: number
  /** Draws it in this domain's colours. Without it, it takes those of the nearest element styled by `subject(id).vars`. */
  subject?: string
  /** What the picture says. Without it, it is decoration and hidden from screen readers. */
  label?: string
  class?: string
}

/** Draws one of the pictures in `./art`. */
export default function PixelArt(props: PixelArtProps) {
  return (
    <svg
      class={`${styles.art} ${props.class ?? ''}`}
      width={props.size}
      height={props.size}
      viewBox={props.art.view ?? '0 0 16 16'}
      shape-rendering="crispEdges"
      style={props.subject === undefined ? undefined : subjectOf(props.subject).vars}
      role={props.label ? 'img' : undefined}
      aria-label={props.label}
      aria-hidden={props.label ? undefined : 'true'}
    >
      <For each={LAYERS}>
        {(layer) => (
          <Show when={props.art[layer]}>
            {(d) => <path class={styles[layer]} classList={{ [styles.loose]: layer === 'dark' && props.art.loose }} d={d()} />}
          </Show>
        )}
      </For>
    </svg>
  )
}
