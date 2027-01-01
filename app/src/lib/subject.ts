import type { JSX } from 'solid-js'

/** The animals, one for each subject and the frog, which has none. */
export type Animal = 'rabbit' | 'elephant' | 'crocodile' | 'owl' | 'parrot' | 'cat' | 'frog'

export type Subject = {
  animal: Animal
  /**
   * The subject's colours as `--sub-bg`, `-g`, `-s`, `-t` and `-m`. Put them on
   * an element's `style`, and its CSS and everything inside read `--sub-*`
   * without knowing which subject it is.
   */
  vars: JSX.CSSProperties
}

const TONES = ['bg', 'g', 's', 't', 'm']

const styled = (animal: Animal, tokens: string): Subject => ({
  animal,
  vars: Object.fromEntries(TONES.map((tone) => [`--sub-${tone}`, `var(--${tokens}-${tone})`])),
})

const SUBJECTS: Record<string, Subject> = {
  dist: styled('rabbit', 'dist'),
  db: styled('elephant', 'db'),
  comp: styled('crocodile', 'comp'),
  crypto: styled('owl', 'crypto'),
  ml: styled('parrot', 'ml'),
  prob: styled('cat', 'prob'),
}

// A domain the API adds before the app has a style for it gets the frog, in teal.
const FALLBACK = styled('frog', 'frog')

/** How a domain is drawn, by its id, e.g. "dist". */
export const subject = (domain: string): Subject => (Object.hasOwn(SUBJECTS, domain) ? SUBJECTS[domain] : FALLBACK)

/** An animal's own colours, whichever page it is on. */
export const animalVars = (animal: Animal): JSX.CSSProperties =>
  (Object.values(SUBJECTS).find((s) => s.animal === animal) ?? FALLBACK).vars
