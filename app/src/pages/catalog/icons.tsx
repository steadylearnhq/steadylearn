import { LEVELS, type Level } from '../../data/catalog'
import styles from './icons.module.css'

const line = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round',
  'aria-hidden': 'true',
} as const

export const SearchIcon = () => (
  <svg {...line} class={styles.icon} width="20" height="20" stroke-width="2.25">
    <path d="M17 11a6 6 0 1 1-12 0a6 6 0 0 1 12 0zM20 20l-4.6-4.6" />
  </svg>
)

export const Chevron = (props: { size: number; stroke: number; up: boolean }) => (
  <svg {...line} class={styles.chevron} classList={{ [styles.up]: props.up }} width={props.size} height={props.size} stroke-width={props.stroke}>
    <path d="M5 9l7 7 7-7" />
  </svg>
)

export const Tick = (props: { size: number; stroke: number }) => (
  <svg {...line} class={styles.icon} width={props.size} height={props.size} stroke-width={props.stroke}>
    <path d="M4 12.5l5.5 5.5L20 7" />
  </svg>
)

export const Cross = () => (
  <svg {...line} class={styles.icon} width="18" height="18" stroke-width="2.5">
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
)

export const SubjectsIcon = () => (
  <svg {...line} stroke-linecap="butt" class={styles.icon} width="22" height="22" stroke-width="2.25">
    <path d="M4 4.5h16v6H4zM4 13.5h16v6H4z" />
  </svg>
)

export const CardsIcon = () => (
  <svg {...line} stroke-linecap="butt" class={styles.icon} width="22" height="22" stroke-width="2.25">
    <path d="M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z" />
  </svg>
)

const BARS = ['M0 4h1.5v2h-1.5z', 'M2.25 2h1.5v4h-1.5z', 'M4.5 0h1.5v6h-1.5z']

/** A level as up to three filled bars; none of them for any level. */
export const LevelBars = (props: { level: Level | undefined }) => (
  <svg class={styles.icon} width="18" height="18" viewBox="0 0 6 6" shape-rendering="crispEdges" aria-hidden="true">
    {BARS.map((d, i) => (
      <path class={styles.bar} classList={{ [styles.filled]: i <= LEVELS.findIndex((l) => l.id === props.level) }} d={d} />
    ))}
  </svg>
)
