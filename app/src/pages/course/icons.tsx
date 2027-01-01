/** The page's small line icons, in the colour of the text around them. */

export const Chevron = (props: { class?: string }) => (
  <svg class={props.class} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M5 9l7 7 7-7" />
  </svg>
)

export const Back = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M14.5 5.5L8 12l6.5 6.5" />
  </svg>
)

export const Check = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
)

export const Play = (props: { size: number }) => (
  <svg width={props.size} height={props.size} viewBox="0 0 24 24" aria-hidden="true">
    <path fill="currentColor" d="M6 3.5v17L20.5 12z" />
  </svg>
)

export const Lock = () => (
  <svg role="img" aria-label="Needs a subscription" width="18" height="18" viewBox="0 0 24 24" fill="none">
    <path fill="currentColor" d="M4.5 10.5h15V20a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 20z" />
    <path stroke="currentColor" stroke-width="2.5" d="M7.75 10.5V7.25a4.25 4.25 0 0 1 8.5 0v3.25" />
  </svg>
)
