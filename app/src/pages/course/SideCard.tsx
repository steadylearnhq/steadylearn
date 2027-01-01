import { createSignal, createUniqueId, Show, type JSX } from 'solid-js'
import PixelArt, { type Art } from '../../components/pixel/PixelArt'
import { Chevron } from './icons'
import styles from './SideCard.module.css'

/** An outlined card beside the chapters, with a picture by its title. It starts open and folds. */
export default function SideCard(props: { title: string; art: Art; children: JSX.Element }) {
  const [open, setOpen] = createSignal(true)
  const body = createUniqueId()
  return (
    <section class={styles.card}>
      <h2 class={styles.title}>
        <button
          type="button"
          class={styles.head}
          aria-expanded={open()}
          aria-controls={open() ? body : undefined}
          onClick={() => setOpen((o) => !o)}
        >
          <PixelArt art={props.art} size={60} />
          <span class={styles.name}>{props.title}</span>
          <span class={styles.fold} classList={{ [styles.open]: open() }}>
            <Chevron />
          </span>
        </button>
      </h2>
      <Show when={open()}>
        <div id={body} class={styles.body}>
          {props.children}
        </div>
      </Show>
    </section>
  )
}
