import { isAuthPage, user } from './auth'

// The pages App.tsx puts under RequireAuth, which would send a visitor on to log in.
const MEMBERS_ONLY = /^\/(dashboard|my-courses|account|subscription|courses\/[^/]+\/lessons)(\/|$)/

/** A page's path, however its link was written. */
const pathOf = (url: string) => new URL(url).pathname.toLowerCase().replace(/(.)\/$/, '$1')

/**
 * The last page in this tab's history worth going back to: not the one that is
 * open, which signing up returns to, and not an auth page or one that leads
 * there. The browser lists only the unbroken run of this site's own entries, so
 * another site is never among them. Undefined when there is none, or in a
 * browser without the Navigation API.
 */
function previousPage(): NavigationHistoryEntry | undefined {
  const { navigation } = window as { navigation?: Navigation }
  const index = navigation?.currentEntry?.index ?? 0
  const here = pathOf(location.href)
  return navigation?.entries().findLast((entry) => {
    if (entry.index >= index || !entry.url) return false
    const path = pathOf(entry.url)
    return path !== here && !isAuthPage(path) && (!!user() || !MEMBERS_ONLY.test(path))
  })
}

/**
 * Makes a link go back to the previous page in the app, as it was left. With
 * none, or when the link is opened in a new tab, its own href is followed.
 */
export function goBack(e: MouseEvent) {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  const page = previousPage()
  if (!page) return
  e.preventDefault()
  window.navigation.traverseTo(page.key)
}
