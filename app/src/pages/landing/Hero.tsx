import Button from '../../components/Button'
import styles from './Hero.module.css'

export default function Hero() {
  return (
    <section class={styles.hero}>
      <h1 class={styles.title}>The parts of the stack you were never taught.</h1>
      <div class={styles.side}>
        <p class={styles.lede}>
          Short, hands-on lessons about distributed systems, databases and the rest of the stack.
        </p>
        <div class={styles.actions}>
          <Button size="lg" href="/signup">
            Start free
          </Button>
          <Button variant="plain" size="lg" href="/catalog">
            Browse courses
          </Button>
        </div>
      </div>
    </section>
  )
}
