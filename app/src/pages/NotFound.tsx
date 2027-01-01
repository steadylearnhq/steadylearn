import Button from '../components/Button'
import PixelArt from '../components/pixel/PixelArt'
import { PEEKING } from '../components/pixel/art/peeking'
import { useNoCookieBanner } from '../lib/consent'
import { usePageTitle } from '../lib/title'
import styles from './NotFound.module.css'

export default function NotFound() {
  usePageTitle('Page not found')
  useNoCookieBanner()

  return (
    <main class={styles.page}>
      <PixelArt art={PEEKING.rabbit.shut} size={176} />
      <h1 class={styles.title}>No heartbeat from this page.</h1>
      <p class={styles.lede}>The address may be mistyped, or the page has moved.</p>
      <Button size="lg" href="/">
        Back to the overview
      </Button>
    </main>
  )
}
