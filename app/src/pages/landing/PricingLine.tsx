import Button from '../../components/Button'
import { COURSES } from '../../data/catalog'
import { PRICE } from '../subscription/plans'
import styles from './PricingLine.module.css'

export default function PricingLine() {
  return (
    <section class={styles.section}>
      <p class={styles.text}>{`One course is free. All ${COURSES.length} are ${PRICE} a month.`}</p>
      <Button size="lg" href="/pricing">
        See pricing
      </Button>
    </section>
  )
}
