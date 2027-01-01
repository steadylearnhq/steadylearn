import { createSignal, For, Show } from 'solid-js'
import Button from '../../components/Button'
import { PICTURES } from '../../components/pixel/art/pictures'
import type { Feedback } from '../../lib/enrollments'
import FeedbackDialog, { RATINGS } from './FeedbackDialog'
import SideCard from './SideCard'
import styles from './FeedbackCard.module.css'

type Props = {
  course: { domain: string; title: string }
  /** What the member has left so far. */
  feedback?: Feedback
  /** False for a member whose subscription ended: they see what they left, but can't change it. */
  editable: boolean
  onSend: (feedback: Feedback) => Promise<void>
}

/** An enrolled member's feedback on the course, and the dialog they leave or change it in. */
export default function FeedbackCard(props: Props) {
  const [editing, setEditing] = createSignal(false)
  const send = async (feedback: Feedback) => {
    await props.onSend(feedback)
    setEditing(false)
  }
  const Open = (button: { label: string }) => (
    <Show when={props.editable}>
      <Button variant="soft" size="md" class={styles.open} onClick={() => setEditing(true)}>
        {button.label}
      </Button>
    </Show>
  )

  return (
    <>
      <SideCard title={props.feedback ? 'Your feedback' : 'Leave feedback'} art={PICTURES.chat}>
        <Show
          when={props.feedback}
          fallback={
            <>
              <p>Tell the course author what is working and what is not. It takes a minute.</p>
              <Open label="Leave feedback" />
            </>
          }
        >
          {/* When it was left waits for the API to send it. */}
          {(f) => (
            <>
              <div class={styles.rating}>
                <span class={styles.stars} role="img" aria-label={`${f().rating} of 5 stars`}>
                  <For each={RATINGS}>{(_, i) => <span classList={{ [styles.lit]: i() < f().rating }}>★</span>}</For>
                </span>
                <span class={styles.label}>{RATINGS[f().rating - 1]}</span>
              </div>
              <Show when={f().message.trim()} fallback={<p class={styles.none}>No message added.</p>}>
                <p class={styles.message}>{f().message}</p>
              </Show>
              <Open label="Edit feedback" />
            </>
          )}
        </Show>
      </SideCard>
      <Show when={editing()}>
        <FeedbackDialog
          course={props.course}
          current={props.feedback}
          onClose={() => setEditing(false)}
          onSend={send}
        />
      </Show>
    </>
  )
}
