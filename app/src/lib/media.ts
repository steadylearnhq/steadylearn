import { createSignal, onCleanup } from 'solid-js'

/** Whether a media query matches, kept up to date while the calling component is mounted. For layouts CSS can't switch. */
export function useMedia(query: string): () => boolean {
  const list = window.matchMedia(query)
  const [matches, setMatches] = createSignal(list.matches)
  const update = () => setMatches(list.matches)
  list.addEventListener('change', update)
  onCleanup(() => list.removeEventListener('change', update))
  return matches
}
