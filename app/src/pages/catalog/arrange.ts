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
 * Splits the groups, in order, over two columns of about the same height. An
 * opened group counts as folded, so nothing changes column when it opens.
 */
export function intoColumns(groups: Group[], folding: boolean): Group[][] {
  // Every split, as the bits of a number: bit n - 1 puts group n on the right. The first is always on the left.
  const onRight = (split: number, n: number) => n > 0 && ((split >> (n - 1)) & 1) === 1
  let best = 0
  let gap = Infinity
  for (let split = 0; split < 1 << Math.max(0, groups.length - 1); split++) {
    const difference = Math.abs(
      groups.reduce((sum, g, n) => sum + (onRight(split, n) ? 1 : -1) * height(g, folding), 0),
    )
    if (difference < gap) {
      gap = difference
      best = split
    }
  }
  return [groups.filter((_, n) => !onRight(best, n)), groups.filter((_, n) => onRight(best, n))]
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
