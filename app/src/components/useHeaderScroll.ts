import { useLocation } from '@solidjs/router'
import { createEffect, createSignal, on, onCleanup, onMount } from 'solid-js'

/**
 * Where the header is as the page scrolls:
 * - `rest`: in its place at the top, and moves with the page
 * - `away`: waits above the window, out of sight
 * - `show`: slides in on the way up
 * - `gone`: slides out on the way down
 */
export type HeaderPlace = 'rest' | 'show' | 'away' | 'gone'

/** Hides the header on the way down and brings it back on the way up. `stuck` is true while the page is scrolled. */
export function useHeaderScroll(header: () => HTMLElement) {
  const location = useLocation()
  const [place, setPlace] = createSignal<HeaderPlace>('rest')
  const [stuck, setStuck] = createSignal(false)

  let last = 0
  // Where the current direction began. Small moves, such as a finger settling, don't count.
  let turn = 0
  let direction = 0
  let height = 0

  const onScroll = () => {
    const page = document.documentElement
    const bar = header().offsetHeight
    // A bounce past either end isn't a change of direction.
    const y = Math.max(0, Math.min(window.scrollY, page.scrollHeight - page.clientHeight))

    // When the page's own height changes the browser may move it, which isn't the reader scrolling.
    const resized = height !== 0 && page.scrollHeight !== height
    if (page.scrollHeight !== height) {
      height = page.scrollHeight
      turn = y
      direction = 0
    }

    const was = last
    const way = Math.sign(y - was)
    if (way && way !== direction) {
      turn = resized ? y : was
      direction = way
    }
    last = y
    setStuck(y > 0)

    const moved = Math.abs(y - turn)
    setPlace((now) => {
      if (y <= 0) return now === 'show' ? 'show' : 'rest'
      if (now === 'rest') return y > bar ? 'away' : 'rest'
      if (now === 'show') {
        if (way > 0 && was <= 0) return y > bar ? 'gone' : 'rest'
        return way > 0 && y > bar && moved > 6 ? 'gone' : 'show'
      }
      return y < bar || (way < 0 && moved > 12) ? 'show' : now
    })
  }

  onMount(() => {
    window.addEventListener('scroll', onScroll, { passive: true })
    onCleanup(() => window.removeEventListener('scroll', onScroll))
  })

  // A new page starts at the top, with the header in its place.
  createEffect(
    on(
      () => location.pathname,
      () => {
        last = turn = direction = 0
        setPlace('rest')
      },
      { defer: true },
    ),
  )

  return { place, stuck }
}
