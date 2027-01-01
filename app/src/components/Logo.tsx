import styles from './Logo.module.css'

/** The wordmark. Its square takes the colour of the subject around it, pink where there is none. */
export default function Logo(props: { size?: 'md' | 'sm'; class?: string }) {
  return (
    <a href="/" class={`${styles.logo} ${props.size === 'sm' ? styles.sm : ''} ${props.class ?? ''}`} aria-label="Steadylearn home">
      steadylearn
      <span class={styles.dot} />
    </a>
  )
}
