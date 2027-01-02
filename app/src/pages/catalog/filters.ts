import { useSearchParams } from '@solidjs/router'
import { createMemo } from 'solid-js'
import { LEVELS, type Catalog, type Course, type Level } from '../../data/catalog'

export type Status = 'all' | 'saved' | 'started' | 'new'
export type View = 'subjects' | 'cards'

type CatalogParams = {
  domain?: string
  level?: string
  status?: string
  q?: string
  view?: string
}

/**
 * Catalog filters live in the URL (?domain=&level=&status=&q=&view=) so
 * filtered views can be linked to, e.g. from the landing page's subjects. The
 * API returns the whole catalog, so filtering is done here and answers as you
 * type.
 *
 * `started` says whether the member is enrolled in a course. Without a member
 * it is undefined, and the status is always `all`. `saved` lists the courses
 * they saved, undefined without a list, and `savedPending` says whether to
 * count on one that isn't in yet, given whether the URL asks for it, so a link to the saved courses holds.
 */
export function useCatalogFilters(
  catalog: () => Catalog | undefined,
  started: () => ((c: Course) => boolean) | undefined,
  saved: () => string[] | undefined,
  savedPending: (asked: boolean) => boolean,
) {
  const [params, setParams] = useSearchParams<CatalogParams>()

  const domain = () => catalog()?.domains.find((d) => d.id === params.domain)
  const level = (): Level | undefined => LEVELS.find((l) => l.id === params.level)?.id
  // Memos, so that saving a course, which changes the list, goes no further than here.
  const hasSaved = createMemo(() => !!saved())
  const canSave = createMemo(() => hasSaved() || savedPending(params.status === 'saved'))
  const status = createMemo((): Status => {
    if (params.status === 'saved') return canSave() ? 'saved' : 'all'
    return started() && (params.status === 'started' || params.status === 'new') ? params.status : 'all'
  })
  const query = () => params.q ?? ''
  const view = (): View => (params.view === 'cards' ? 'cards' : 'subjects')

  // What "Saved" lists, clicks included; undefined until it's known. Read only under "Saved", so that
  // a click under another filter leaves the list alone.
  const kept = createMemo(() => {
    const courses = catalog()?.courses
    if (status() !== 'saved' || !hasSaved() || !courses) return undefined
    const ids = new Set(saved())
    return new Set(courses.filter((c) => ids.has(c.id)))
  })

  const matchesStatus = (c: Course) => status() === 'all' || status() === 'saved' || (status() === 'started') === started()!(c)

  // By every filter but "Saved", so a new array means that something other than a click changed.
  const matching = createMemo(() => {
    const q = query().trim().toLowerCase()
    const names = new Map(catalog()?.domains.map((d) => [d.id, d.name]))
    const text = (c: Course) => [c.title, names.get(c.domain), c.description, ...c.breakIts].join(' ').toLowerCase()
    return (catalog()?.courses ?? []).filter(
      (c) =>
        (!domain() || c.domain === domain()!.id) &&
        (!level() || c.level === level()) &&
        matchesStatus(c) &&
        (!q || text(c).includes(q)),
    )
  })
  const filtered = createMemo(() => (status() === 'saved' ? matching().filter((c) => kept()?.has(c)) : matching()))

  // A course taken off "Saved" keeps its place here, so the others stay where they are, and it comes
  // back to the same place if that fails.
  const layout = createMemo<{ from: Course[]; courses: Course[] }>((prev) => {
    const from = matching()
    const courses = filtered()
    return prev?.from === from && courses.every((c) => prev.courses.includes(c)) ? prev : { from, courses }
  })

  const update = (patch: CatalogParams) => setParams(patch, { replace: true, scroll: false })

  return {
    domain,
    level,
    status,
    query,
    view,
    filtered,
    /** The courses to lay the page out from: `filtered`, and those taken off "Saved" since. Show only the `filtered` ones. */
    laidOut: () => layout().courses,
    /** Whether "Saved" is a choice: not before that's known, unless the URL asks for it. */
    canSave,
    /** The courses "Saved" lists before the other filters; undefined under another status, or until it's known. */
    kept,
    clearDomain: () => update({ domain: undefined }),
    setLevel: (level: Level | undefined) => update({ level }),
    setStatus: (s: Status) => update({ status: s === 'all' ? undefined : s }),
    setQuery: (q: string) => update({ q: q || undefined }),
    setView: (v: View) => update({ view: v === 'subjects' ? undefined : v }),
    /** Shows every course again, in the same view. */
    clear: () => update({ domain: undefined, level: undefined, status: undefined, q: undefined }),
  }
}
