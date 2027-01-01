import type { LessonStage } from '../../../lib/lessons'

const name = (stage: LessonStage) => {
  switch (stage.kind) {
    case 'learn':
      // One with both opens on the video, and offers the text beside it.
      return stage.steps[0] === 'watch' ? 'Watch' : 'Read'
    case 'interactive':
      return 'Try'
    case 'questions':
      return 'Answer'
    case 'review':
      return 'Review'
    default:
      // A kind the API adds before the app can draw it.
      return 'Step'
  }
}

/** What each of a lesson's tabs says. Kinds can repeat, so a second "Try" is "Try 2". */
export function tabLabels(stages: LessonStage[]): string[] {
  const seen = new Map<string, number>()
  return stages.map((stage) => {
    const label = name(stage)
    const count = (seen.get(label) ?? 0) + 1
    seen.set(label, count)
    return count > 1 ? `${label} ${count}` : label
  })
}
