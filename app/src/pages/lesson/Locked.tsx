import { createResource, For, onMount, Show } from 'solid-js'
import Button from '../../components/Button'
import PeekingCard from '../../components/pixel/PeekingCard'
import { useAccent } from '../../lib/accent'
import { CHECKOUT_HREF, loadBilling } from '../../lib/billing'
import { fetchCatalog, fetchCourse } from '../../lib/catalog'
import { subject } from '../../lib/subject'
import { usePageTitle } from '../../lib/title'
import { PRICE } from '../subscription/plans'
import page from './Lesson.module.css'
import styles from './Locked.module.css'

const Check = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M4 12.5l5.5 5.5L20 7" />
  </svg>
)

/**
 * What a member gets in place of a lesson the API says needs a subscription:
 * which lesson it is, what subscribing costs and gives, and the free course.
 */
export default function Locked(props: { courseId: string; code: string }) {
  // The API sends nothing of a lesson it refuses, so its title and length come
  // from the course. The offer stands without them, so a failure only leaves
  // out what it would have filled in.
  const [about] = createResource(
    () => props.courseId,
    async (id) => {
      const [course, catalog] = await Promise.all([
        fetchCourse(id).catch(() => undefined),
        fetchCatalog().catch(() => undefined),
      ])
      return { course, catalog }
    },
  )
  const domain = () => about()?.course?.domain
  const lesson = () =>
    about()
      ?.course?.modules.flatMap((m) => m.lessons ?? [])
      .find((l) => l.code === props.code)
  const freeCourse = () => about()?.catalog?.courses.find((c) => c.isFree)
  const benefits = () => {
    const count = about()?.catalog?.courses.length
    return [count ? `All ${count} courses` : 'Every course', 'New courses as they come out', 'Cancel any time']
  }

  usePageTitle('This lesson needs a subscription')
  useAccent(domain)
  // The refusal may be news to the app: a subscription that ended since billing
  // was loaded would have checkout send the member away.
  onMount(() => void loadBilling(true).catch(() => {}))

  return (
    <main class={page.page}>
      <Button variant="soft" size="sm" href={`/courses/${encodeURIComponent(props.courseId)}`} class={styles.back}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M14.5 5.5L8 12l6.5 6.5" />
        </svg>
        Back to the course
      </Button>
      {/* Held back until the course is known, so the animal doesn't change under the member. */}
      <Show when={about()} fallback={<p class={page.loading} aria-busy="true">Loading the lesson…</p>}>
        <div class={styles.offer}>
          <PeekingCard sitting animal={domain() ? subject(domain()!).animal : 'rabbit'}>
            <h1 class={styles.title}>This lesson needs a subscription</h1>
            <Show when={lesson()}>
              {(l) => (
                <div class={styles.lesson}>
                  <svg class={styles.lock} width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path fill="currentColor" d="M4.5 10.5h15V20a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 20z" />
                    <path stroke="currentColor" stroke-width="2.5" d="M7.75 10.5V7.25a4.25 4.25 0 0 1 8.5 0v3.25" />
                  </svg>
                  <span class={styles.lessonTitle}>{l().title}</span>
                  <span class={styles.length}>{l().minutes} min</span>
                </div>
              )}
            </Show>
            <p class={styles.price}>
              <span class={styles.amount}>{PRICE}</span>
              <span class={styles.period}>a month</span>
            </p>
            <ul class={styles.benefits}>
              <For each={benefits()}>
                {(benefit) => (
                  <li>
                    <Check />
                    {benefit}
                  </li>
                )}
              </For>
            </ul>
            <Button size="lg" href={CHECKOUT_HREF} class={styles.subscribe}>
              Subscribe
            </Button>
          </PeekingCard>
          <Show when={freeCourse()}>
            {(free) => (
              <p class={styles.free}>
                Not yet?{' '}
                <a href={`/courses/${encodeURIComponent(free().id)}`} class={styles.freeLink}>
                  Take the free course
                </a>
              </p>
            )}
          </Show>
        </div>
      </Show>
    </main>
  )
}
