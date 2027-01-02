import { Navigate, useSearchParams } from '@solidjs/router'
import { createEffect, createMemo, createResource, For, Match, Show, Switch } from 'solid-js'
import Button from '../../components/Button'
import Segmented from '../../components/Segmented'
import { plural, type Course } from '../../data/catalog'
import { useAccent } from '../../lib/accent'
import { authReady, user } from '../../lib/auth'
import { billing, loadBilling, subscribed } from '../../lib/billing'
import { fetchCatalog } from '../../lib/catalog'
import { followEnrollments } from '../../lib/follow'
import { useMedia } from '../../lib/media'
import { savedIds, savedPending } from '../../lib/saved'
import { subject } from '../../lib/subject'
import { usePageTitle } from '../../lib/title'
import { bySubject, intoColumns, mixed } from './arrange'
import CourseCard from './CourseCard'
import { useCatalogFilters, type Status } from './filters'
import { CardsIcon, Cross, SearchIcon, SubjectsIcon } from './icons'
import LevelPicker from './LevelPicker'
import { isOpened, toggleOpened } from './opened'
import SubjectPanel from './SubjectPanel'
import styles from './Catalog.module.css'

// Made once, since Segmented tells its buttons apart by these objects.
const STATUSES: { value: Status; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'saved', label: 'Saved' },
  { value: 'started', label: 'Started' },
  { value: 'new', label: 'Not started' },
]
const WITHOUT_SAVED = STATUSES.filter((s) => s.value !== 'saved')

/**
 * Every course, by subject or as cards. A course once opened over this page, at
 * ?course=<id>, so once the catalog is in, a link to a course it has goes to
 * that course's own page. An id it doesn't have is ignored.
 */
export default function Catalog() {
  usePageTitle('Courses')
  // Asked again on signing in or out, since a member's catalog carries their enrollments.
  const [catalog, { mutate, refetch }] = createResource(() => authReady() && (user()?.id ?? 'visitor'), () => fetchCatalog())
  followEnrollments({ data: catalog, load: fetchCatalog, mutate, refetch })
  // Reading an errored resource throws, so everything below reads this instead.
  const loaded = () => (catalog.state === 'ready' ? catalog() : undefined)

  const [params] = useSearchParams<{ course?: string }>()
  const linked = () => loaded()?.courses.find((c) => c.id === params.course)

  const enrollments = createMemo(() => new Map((user() && loaded()?.enrollments)?.map((e) => [e.courseId, e])))
  const enrollmentOf = (id: string) => enrollments().get(id)
  const saved = createMemo(() => savedIds(loaded()))
  // Undefined when it can't be saved; a started course shows its progress instead. What groups the
  // courses may not follow this, or a click would rebuild the list.
  const savedOf = (id: string) => (enrollmentOf(id) ? undefined : saved()?.includes(id))
  // The free course says so to anyone without a subscription, and not before a member's plan is known.
  createEffect(() => {
    if (user()) void loadBilling().catch(() => {})
  })
  const showFree = (c: Course) => c.isFree && (!user() || (!!billing() && !subscribed()))
  const going = (c: Course) => (enrollmentOf(c.id)?.progress ?? 100) < 100
  const filters = useCatalogFilters(
    loaded,
    () => (user() ? (c) => enrollments().has(c.id) : undefined),
    saved,
    (asked) => savedPending(loaded(), asked),
  )
  // The saved courses also wait for the flag, and it isn't known before then that there are none.
  const listed = () => !!loaded() && (filters.status() !== 'saved' || !!filters.kept())
  // The header's wordmark takes the colour of the subject picked.
  useAccent(() => filters.domain()?.id)

  const wide = useMedia('(min-width: 900px)')
  const roomy = useMedia('(min-width: 1240px)')
  const large = useMedia('(min-width: 1680px)')
  const huge = useMedia('(min-width: 2240px)')
  const groups = createMemo(() => bySubject(loaded()?.domains ?? [], filters.laidOut(), going))
  const isShown = (c: Course) => filters.filtered().includes(c)
  const alone = () => groups().length === 1
  // Saved and started courses are all in sight, so a finished one is never behind "Show more".
  const folding = () => !alone() && filters.status() !== 'saved' && filters.status() !== 'started'
  const columns = createMemo(() => (wide() && !alone() ? intoColumns(groups(), folding(), huge() ? 4 : large() ? 3 : 2) : [groups()]))
  const cards = createMemo(() => mixed(groups()))
  // The first card takes two columns when that leaves no gap in the last row.
  const across = () => (huge() ? 5 : large() ? 4 : roomy() ? 3 : 2)
  const lead = () => (wide() && !alone() && cards().length % across() === across() - 1 ? cards()[0] : undefined)

  const nothing = () => {
    if (filters.kept()?.size === 0) return "You haven't saved a course yet."
    if (filters.status() === 'started' && enrollments().size === 0) return "You haven't started a course yet."
    return 'No course matches that.'
  }

  return (
    <Show
      when={linked()}
      fallback={
        <main class={styles.page}>
          <h1 class={styles.title}>Courses</h1>
          {/* Nothing until the stored session is read, so the filters don't move when it turns out to be a member's. */}
          <Show when={authReady()}>
            <div class={styles.filters} classList={{ [styles.withSaved]: filters.canSave() }}>
              <Show when={user()}>
                <div class={styles.status}>
                  <Segmented
                    label="Show"
                    hideLabel
                    value={filters.status()}
                    onChange={filters.setStatus}
                    options={filters.canSave() ? STATUSES : WITHOUT_SAVED}
                  />
                </div>
              </Show>
              <Show when={filters.domain()}>
                {(d) => (
                  <button
                    type="button"
                    class={styles.subject}
                    style={subject(d().id).vars}
                    aria-label={`${d().name}, show every subject`}
                    onClick={filters.clearDomain}
                  >
                    {d().name}
                    <Cross />
                  </button>
                )}
              </Show>
              <label class={styles.search} classList={{ [styles.narrower]: !!filters.domain() }}>
                <SearchIcon />
                <span class="visually-hidden">Search courses</span>
                <input
                  type="search"
                  value={filters.query()}
                  onInput={(e) => filters.setQuery(e.currentTarget.value)}
                  placeholder="Search"
                  autocomplete="off"
                  spellcheck={false}
                />
              </label>
              <LevelPicker value={filters.level()} onChange={filters.setLevel} />
              <div classList={{ [styles.pushed]: !user() }}>
                <Segmented
                  label="View"
                  hideLabel
                  value={filters.view()}
                  onChange={filters.setView}
                  options={[
                    { value: 'subjects', label: 'By subject', icon: SubjectsIcon },
                    { value: 'cards', label: 'Cards', icon: CardsIcon },
                  ]}
                />
              </div>
            </div>

            <span class="visually-hidden" aria-live="polite">
              <Show when={listed()}>{plural(filters.filtered().length, 'course')}</Show>
            </span>

            <Switch>
              <Match when={catalog.error}>
                <div role="alert">
                  <p class={styles.message}>The courses didn't load.</p>
                  <Button variant="soft" size="lg" onClick={() => void refetch()}>
                    Try again
                  </Button>
                </div>
              </Match>
              <Match when={!listed()}>
                <p class={styles.message} aria-busy="true">
                  Loading courses…
                </p>
              </Match>
              <Match when={filters.filtered().length === 0}>
                <p class={styles.message}>{nothing()}</p>
                <Button variant="soft" size="lg" onClick={filters.clear}>
                  Show all courses
                </Button>
              </Match>
              <Match when={filters.view() === 'cards'}>
                <ul class={styles.cards}>
                  <For each={cards().filter(isShown)}>
                    {(course) => (
                      <li classList={{ [styles.lead]: lead() === course }}>
                        <CourseCard
                          course={course}
                          enrollment={enrollmentOf(course.id)}
                          free={showFree(course)}
                          lead={lead() === course}
                          saved={savedOf(course.id)}
                        />
                      </li>
                    )}
                  </For>
                </ul>
              </Match>
              <Match when={filters.view() === 'subjects'}>
                <div class={styles.columns}>
                  <For each={columns()}>
                    {(column) => (
                      <div class={styles.column}>
                        <For each={column.filter((g) => g.courses.some(isShown))}>
                          {(group) => (
                            <SubjectPanel
                              group={group}
                              isShown={isShown}
                              enrollmentOf={enrollmentOf}
                              showFree={showFree}
                              savedOf={savedOf}
                              folding={folding()}
                              open={isOpened(group.domain.id)}
                              onToggle={() => toggleOpened(group.domain.id)}
                              alone={alone()}
                            />
                          )}
                        </For>
                      </div>
                    )}
                  </For>
                </div>
              </Match>
            </Switch>
          </Show>
        </main>
      }
    >
      {(course) => <Navigate href={`/courses/${course().id}`} />}
    </Show>
  )
}
