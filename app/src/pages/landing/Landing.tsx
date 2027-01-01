import Hero from './Hero'
import PricingLine from './PricingLine'
import Subjects from './Subjects'
import { usePageTitle } from '../../lib/title'
import styles from './Landing.module.css'

export default function Landing() {
  usePageTitle()

  return (
    <main class={styles.page}>
      <Hero />
      <Subjects />
      <PricingLine />
    </main>
  )
}
