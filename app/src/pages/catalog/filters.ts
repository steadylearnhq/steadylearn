import { useSearchParams } from '@solidjs/router'
import { createMemo } from 'solid-js'
import { LEVELS, type Catalog, type Course, type Level } from '../../data/catalog'

export type Status = 'all' | 'started' | 'new'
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
 * it is undefined, and the status is always `all`.
 */
export function useCatalogFilters(catalog: () => Catalog | undefined, started: () => ((c: Course) => boolean) | undefined) {
  const [params, setParams] = useSearchParams<CatalogParams>()

  const domain = () => catalog()?.domains.find((d) => d.id === params.domain)
  const level = (): Level | undefined => LEVELS.find((l) => l.id === params.level)?.id
  const status = (): Status => (started() && (params.status === 'started' || params.status === 'new') ? params.status : 'all')
  const query = () => params.q ?? ''
  const view = (): View => (params.view === 'cards' ? 'cards' : 'subjects')

  const filtered = createMemo(() => {
    const q = query().trim().toLowerCase()
    const names = new Map(catalog()?.domains.map((d) => [d.id, d.name]))
    const text = (c: Course) => [c.title, names.get(c.domain), c.description, ...c.breakIts].join(' ').toLowerCase()
    return (catalog()?.courses ?? []).filter(
      (c) =>
        (!domain() || c.domain === domain()!.id) &&
        (!level() || c.level === level()) &&
        (status() === 'all' || (status() === 'started') === started()!(c)) &&
        (!q || text(c).includes(q)),
    )
  })

  const update = (patch: CatalogParams) => setParams(patch, { replace: true, scroll: false })

  return {
    domain,
    level,
    status,
    query,
    view,
    filtered,
    clearDomain: () => update({ domain: undefined }),
    setLevel: (level: Level | undefined) => update({ level }),
    setStatus: (s: Status) => update({ status: s === 'all' ? undefined : s }),
    setQuery: (q: string) => update({ q: q || undefined }),
    setView: (v: View) => update({ view: v === 'subjects' ? undefined : v }),
    /** Shows every course again, in the same view. */
    clear: () => update({ domain: undefined, level: undefined, status: undefined, q: undefined }),
  }
}
