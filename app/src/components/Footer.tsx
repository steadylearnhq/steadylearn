import { openCookieSettings } from '../lib/consent'
import Logo from './Logo'
import ThemeButton from './ThemeButton'
import styles from './Footer.module.css'

export default function Footer() {
  return (
    <footer class={styles.footer}>
      <div class={styles.inner}>
        <span class={styles.brand}>
          <Logo size="sm" /> {new Date().getFullYear()}
        </span>
        <ThemeButton labelled class={styles.theme} />
        <nav class={styles.links} aria-label="Footer">
          <a href="/catalog">Courses</a>
          <a href="/pricing">Pricing</a>
          <a href="/terms">Terms &amp; Conditions</a>
          <a href="/privacy">Privacy Policy</a>
          <button type="button" onClick={openCookieSettings}>
            Cookie settings
          </button>
        </nav>
      </div>
    </footer>
  )
}
