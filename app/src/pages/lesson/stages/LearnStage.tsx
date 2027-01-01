import { createSignal, Show } from 'solid-js'
import Segmented from '../../../components/Segmented'
import type { StageOf } from '../../../lib/lessons'
import Placeholder from './Placeholder'
import styles from './stages.module.css'

type Mode = StageOf<'learn'>['steps'][number]

const MODE_LABELS: Record<Mode, string> = { watch: 'Watch', read: 'Read' }

/**
 * The lesson's video or text. The modes are the stage's steps, in their
 * order; with both, the member picks one, starting on the first.
 */
export default function LearnStage(props: { stage: StageOf<'learn'> }) {
  // A stage always has one; reading is the fallback a lesson without either gets.
  const modes = (): Mode[] => (props.stage.steps.length ? props.stage.steps : ['read'])
  const [mode, setMode] = createSignal(modes()[0])

  return (
    <>
      <Show when={modes().length > 1}>
        <div class={styles.modes}>
          <Segmented
            label="How to learn"
            hideLabel
            options={modes().map((m) => ({ value: m, label: MODE_LABELS[m] }))}
            value={mode()}
            onChange={setMode}
          />
        </div>
      </Show>
      <Show
        when={mode() === 'watch'}
        fallback={<Placeholder label="Nothing to read yet" class={styles.text} />}
      >
        <Placeholder label="No video yet" class={styles.video} />
      </Show>
    </>
  )
}
