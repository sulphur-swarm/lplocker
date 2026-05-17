export function Spinner({ size = 'md', label = 'Loading…' }) {
  const sizes = { sm: '1rem', md: '1.5rem', lg: '2.5rem' }
  return (
    <span
      class="spinner"
      role="status"
      aria-label={label}
      style={{ '--spinner-size': sizes[size] ?? sizes.md }}
    />
  )
}

export function LoadingOverlay({ label = 'Loading…' }) {
  return (
    <div class="loading-overlay" role="status" aria-live="polite">
      <Spinner size="lg" />
      <p class="loading-overlay__label">{label}</p>
    </div>
  )
}
