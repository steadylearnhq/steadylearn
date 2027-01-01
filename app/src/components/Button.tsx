import { splitProps, type JSX } from 'solid-js'
import { Dynamic } from 'solid-js/web'
import styles from './Button.module.css'

/**
 * - `primary` is the one thing to do here, in the text colour.
 * - `soft` is a second choice, on the page or on a card.
 * - `plain` has no fill until the pointer is on it.
 * - `card` is a second choice on a coloured panel.
 * - `pink` is the header's "Log in".
 * - `danger` ends something, such as a subscription; `dangerOutline` leads to it.
 *
 * `outline` and `ghost` are the old names of `soft` and `plain`.
 */
type Variant = 'primary' | 'soft' | 'plain' | 'card' | 'pink' | 'danger' | 'dangerOutline' | 'outline' | 'ghost'
/** 36, 44, 48 and 56px tall. `lg` is a page's main button, `sm` a row's; `xs` is only for pages from before the redesign. */
type Size = 'xs' | 'sm' | 'md' | 'lg'

type ButtonProps = {
  variant?: Variant
  size?: Size
  /** Renders an anchor instead of a button. */
  href?: string
} & JSX.ButtonHTMLAttributes<HTMLButtonElement> &
  JSX.AnchorHTMLAttributes<HTMLAnchorElement>

export default function Button(props: ButtonProps) {
  const [local, rest] = splitProps(props, ['variant', 'size', 'class', 'href'])
  const variant = () => {
    if (local.variant === 'outline') return 'soft'
    if (local.variant === 'ghost') return 'plain'
    return local.variant ?? 'primary'
  }
  const className = () =>
    [styles.button, styles[variant()], styles[local.size ?? 'md'], local.class]
      .filter(Boolean)
      .join(' ')

  return (
    <Dynamic
      component={local.href ? 'a' : 'button'}
      href={local.href}
      type={local.href ? undefined : (rest.type ?? 'button')}
      class={className()}
      {...rest}
    />
  )
}
