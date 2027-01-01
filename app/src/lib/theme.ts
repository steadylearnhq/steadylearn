import { createRoot, createSignal } from 'solid-js'

export type Theme = 'light' | 'dark'

const STORAGE_KEY = 'sl-theme'

function readStoredTheme(): Theme {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored === 'light' || stored === 'dark') return stored
  } catch {
    // Storage can be unavailable (private mode, blocked site data).
  }
  return 'light'
}

// A single app-wide theme signal. index.html applies the stored theme before
// first paint; this keeps <html data-theme> in sync afterwards.
const store = createRoot(() => {
  const [theme, setThemeSignal] = createSignal<Theme>(readStoredTheme())

  const setTheme = (next: Theme) => {
    setThemeSignal(next)
    document.documentElement.dataset.theme = next
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // Ignore: the theme still applies for this session.
    }
  }

  return { theme, setTheme }
})

export const theme = store.theme
export const setTheme = store.setTheme

const toggle = () => setTheme(theme() === 'dark' ? 'light' : 'dark')

let reveal: ViewTransition | undefined
// The control the last reveal spread from.
let control: Element | undefined

/**
 * Chrome and Safari send a press that begins during a transition to <html>, not
 * to what is under it, so this hands the control's own back to it. It listens on
 * after the reveal, since a press can be let go once that is over.
 */
function pressAgain(e: MouseEvent) {
  if (!control || e.target !== document.documentElement) return
  const box = control.getBoundingClientRect()
  const inside = e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom
  if (inside) toggleTheme(control)
}

/**
 * Switches to the other theme, spreading it out in a circle from the centre of
 * `from`, or at once where that can't or shouldn't animate. The circle is drawn
 * by ThemeButton.module.css.
 */
export function toggleTheme(from: Element) {
  if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    toggle()
    return
  }

  const box = from.getBoundingClientRect()
  const x = box.left + box.width / 2
  const y = box.top + box.height / 2
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
  const root = document.documentElement
  root.style.setProperty('--reveal-at', `${x}px ${y}px`)
  root.style.setProperty('--reveal-radius', `${radius}px`)
  root.dataset.themeReveal = ''
  root.addEventListener('click', pressAgain) // the same listener each time, so only ever one
  control = from

  // The browser runs `toggle` a moment later, and still does when another press
  // cuts this transition short, so each press reads the theme the last one set.
  const transition = document.startViewTransition(toggle)
  reveal = transition
  // Rejects when the transition is cut short or the tab is hidden; the theme has switched all the same.
  transition.ready.catch(() => {})
  void transition.finished.finally(() => {
    if (reveal !== transition) return
    delete root.dataset.themeReveal
    root.style.removeProperty('--reveal-at')
    root.style.removeProperty('--reveal-radius')
  })
}
