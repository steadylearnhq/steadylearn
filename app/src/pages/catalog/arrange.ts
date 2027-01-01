import type { Course, Domain } from '../../data/catalog'

/** A subject with those of its courses that the filters let through. */
export type Group = { domain: Domain; courses: Course[] }

/** How many courses a subject shows before "Show more". */
export const SHOWN = 3

/** Whether a group of `count` courses folds. One that would hide a single course doesn't. */
export const folds = (count: number) => count > SHOWN + 1

/** The courses by subject, in the catalog's order but with those `going` first in each. Subjects with none are left out. */
export const bySubject = (domains: Domain[], courses: Course[], going: (c: Course) => boolean): Group[] =>
  domains
    .map((domain) => ({
      domain,
      courses: courses
        .filter((c) => c.domain === domain.id)
        .sort((a, b) => Number(going(b)) - Number(going(a))),
    }))
    .filter((g) => g.courses.length > 0)

// A panel's height in px when its courses are folded: its heading, its rows and "Show more".
const height = (g: Group, folding: boolean) => {
  const folded = folding && folds(g.courses.length)
  return 110 + (folded ? SHOWN : g.courses.length) * 92 + (folded ? 64 : 0)
}

/**
 * Splits the groups, in order, over `count` columns of about the same height.
 * Fewer groups than that take a column each and leave the last ones empty. An
 * opened group counts as folded, so nothing changes column when it opens.
 */
export function intoColumns(groups: Group[], folding: boolean, count: number): Group[][] {
  const size = Math.max(1, Math.min(count, groups.length))
  // Every split, as the digits of a number in base `size`: digit n - 1 is group n's column. The first is always in column 0.
  const columnOf = (split: number, n: number) => (n ? Math.floor(split / size ** (n - 1)) % size : 0)
  let best = 0
  let gap = Infinity
  for (let split = 0; split < size ** Math.max(0, groups.length - 1); split++) {
    const heights = Array<number>(size).fill(0)
    groups.forEach((g, n) => (heights[columnOf(split, n)] += height(g, folding)))
    const difference = Math.max(...heights) - Math.min(...heights)
    if (difference < gap) {
      gap = difference
      best = split
    }
  }
  const columns = Array.from({ length: size }, (_, column) => groups.filter((_, n) => columnOf(best, n) === column))
  // The split says what goes together; the columns then stand in the order of their first groups.
  columns.sort((a, b) => groups.indexOf(a[0]) - groups.indexOf(b[0]))
  return [...columns, ...Array.from({ length: count - size }, () => [])]
}

/** The courses in one list that changes subject as often as it can: the largest subject spread evenly, the rest in turn between. */
export function mixed(groups: Group[]): Course[] {
  if (!groups.length) return []
  const largest = groups.reduce((a, g) => (g.courses.length > a.courses.length ? g : a))
  const others = groups.filter((g) => g !== largest)
  const rest = largest.courses.flatMap((_, n) => others.flatMap((g) => g.courses.slice(n, n + 1)))
  const total = largest.courses.length + rest.length
  const step = (total - 1) / Math.max(1, largest.courses.length - 1)
  const spots = new Set(largest.courses.map((_, n) => Math.round(n * step)))
  const spread = [...largest.courses]
  return Array.from({ length: total }, (_, n) => (spots.has(n) ? spread : rest).shift()!)
}
