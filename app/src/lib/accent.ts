import { createEffect, createSignal, onCleanup } from 'solid-js'

// The square in the header's wordmark is the brand's pink, except on a page
// about one subject, which lends it that subject's colour.
const [accent, setAccent] = createSignal<string>()

/** The domain the mounted page is about, if it is about one. */
export { accent }

/** Colours the header's wordmark for the domain `id` returns while the calling page is mounted. */
export function useAccent(id: () => string | undefined) {
  createEffect(() => setAccent(id()))
  onCleanup(() => setAccent(undefined))
}
