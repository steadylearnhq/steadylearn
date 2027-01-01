import { PICTURES } from '../../components/pixel/art/pictures'
import type { Art } from '../../components/pixel/PixelArt'

// Which picture each chapter of a course has, in syllabus order. This is
// design, so it lives here rather than in the API; a course or a chapter the
// API adds before it has one goes without.
const BY_COURSE: Record<string, (keyof typeof PICTURES)[]> = {
  'replication-consensus': ['cracked', 'overlap', 'ballot', 'lock'],
  'clocks-time-ordering': ['clocks', 'clock', 'halves', 'hourglass'],
  'partitioning-rebalancing': ['scales', 'flame', 'box'],
  'distributed-transactions': ['linked', 'scales', 'undo', 'coin'],
  'failure-detection-gossip': ['hourglass', 'gauge', 'horn'],
  'crdts-local-first': ['overlap', 'scales', 'branch'],
  'storage-engines': ['stack', 'scales', 'coin', 'notes'],
  'isolation-honestly': ['cursors', 'pencil', 'scales'],
  'compilers-for-practitioners': ['notes', 'flame', 'halves', 'lens'],
  'applied-cryptography': ['key', 'overlap', 'hourglass', 'lens'],
  'serving-large-models': ['scales', 'chip', 'squares', 'coin'],
  'quantization-in-practice': ['chip', 'gauge'],
  'tail-latency-queueing': ['bars', 'hourglass', 'overlap'],
  estimation: ['stack', 'dice'],
}

export const chapterPicture = (courseId: string, index: number): Art | undefined => {
  const name = Object.hasOwn(BY_COURSE, courseId) ? BY_COURSE[courseId][index] : undefined
  return name && PICTURES[name]
}
