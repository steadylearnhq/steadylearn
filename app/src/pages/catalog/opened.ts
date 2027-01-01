import { createRoot, createSignal } from 'solid-js'

const STORAGE_KEY = 'sl-open-subjects'

function readOpened(): ReadonlySet<string> {
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '[]')
    if (Array.isArray(stored)) return new Set(stored)
  } catch {
    // Storage can be unavailable (private mode, blocked site data) or hold something else.
  }
  return new Set()
}

// The subjects opened with "Show more". Kept outside the page, and in the tab's
// session, so they are still open on coming back from a course or reloading.
const [opened, setOpened] = createRoot(() => createSignal(readOpened()))

export const isOpened = (domain: string) => opened().has(domain)

export function toggleOpened(domain: string) {
  const next = new Set(opened())
  if (!next.delete(domain)) next.add(domain)
  setOpened(next)
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify([...next]))
  } catch {
    // Ignore: they stay open until the page is reloaded.
  }
}
