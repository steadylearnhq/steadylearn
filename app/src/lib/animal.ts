import { createRoot, createSignal } from 'solid-js'
import type { Animal } from './subject'

/** The animals a member can pick as their own, in the order the design offers them. */
export const PICKABLE = ['rabbit', 'elephant', 'crocodile', 'owl', 'parrot', 'cat'] as const satisfies Animal[]

const STORAGE_KEY = 'sl-animal'

function readStoredAnimal(): Animal {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    const known = PICKABLE.find((a) => a === stored)
    if (known) return known
  } catch {
    // Storage can be unavailable (private mode, blocked site data).
  }
  return 'owl'
}

const [animal, setAnimalSignal] = createRoot(() => createSignal<Animal>(readStoredAnimal()))

/** The member's animal, shown as their avatar. The API doesn't keep it, so it belongs to this browser. */
export { animal }

export function setAnimal(next: (typeof PICKABLE)[number]) {
  setAnimalSignal(next)
  try {
    localStorage.setItem(STORAGE_KEY, next)
  } catch {
    // Ignore: the choice still holds for this session.
  }
}
