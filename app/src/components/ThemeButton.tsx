import { Show } from 'solid-js'
import { theme, toggleTheme } from '../lib/theme'
import { MOON, SUN } from './pixel/art/icons'
import PixelArt from './pixel/PixelArt'
import styles from './ThemeButton.module.css'

/** Switches between the light and dark themes: an icon in the header, with its name beside it (`labelled`) in the footer. */
export default function ThemeButton(props: { labelled?: boolean; class?: string }) {
  const label = () => (theme() === 'dark' ? 'Light mode' : 'Dark mode')
  return (
    <button
      type="button"
      class={`${props.labelled ? styles.labelled : styles.icon} ${props.class ?? ''}`}
      aria-label={label()}
      title={props.labelled ? undefined : label()}
      onClick={(e) => toggleTheme(e.currentTarget)}
    >
      <PixelArt art={theme() === 'dark' ? SUN : MOON} size={props.labelled ? 18 : 24} />
      <Show when={props.labelled}>{label()}</Show>
    </button>
  )
}
