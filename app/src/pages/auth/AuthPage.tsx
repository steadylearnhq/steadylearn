import type { JSX } from 'solid-js'
import Logo from '../../components/Logo'
import styles from './Auth.module.css'

/** The frame of the standalone auth pages: the wordmark, and a card in the middle of what is left. */
export default function AuthPage(props: { children: JSX.Element }) {
  return (
    <div class={styles.page}>
      <header class={styles.top}>
        <Logo />
      </header>
      <main class={styles.main}>{props.children}</main>
    </div>
  )
}
