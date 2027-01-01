import { createSignal, Show } from 'solid-js'
import Segmented from '../../../components/Segmented'
import type { StageOf } from '../../../lib/lessons'
import Placeholder from './Placeholder'
import styles from './stages.module.css'

type Mode = StageOf<'learn'>['steps'][number]

const MODE_LABELS: Record<Mode, string> = { watch: 'Watch', read: 'Read' }

/** How long the video or the text will be. */
function length(mode: Mode, minutes: number) {
  if (mode === 'read') return `${Math.max(1, Math.round(minutes))} min read`
  const seconds = Math.round(minutes * 60)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} long`
}

/**
 * The lesson's video or text. The modes are the stage's steps, in their
 * order; with both, the member picks one, starting on the first.
 */
export default function LearnStage(props: { stage: StageOf<'learn'> }) {
  // A stage always has one; reading is the fallback a lesson without either gets.
  const modes = (): Mode[] => (props.stage.steps.length ? props.stage.steps : ['read'])
  const [mode, setMode] = createSignal(modes()[0])

  const detail = () => {
    const minutes = props.stage.content[mode()]?.minutes
    return minutes ? length(mode(), minutes) : undefined
  }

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
        fallback={<Placeholder label="Nothing to read yet" detail={detail()} class={styles.text} />}
      >
        <Placeholder label="No video yet" detail={detail()} class={styles.video} />
      </Show>
    </>
  )
}
