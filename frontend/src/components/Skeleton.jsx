/**
 * Skeleton placeholder — mirrors the shape of content while loading.
 * width/height accept any CSS length string.
 */
export function Skeleton({ width = '100%', height = '1em', style = {}, class: cls = '' }) {
  return (
    <span
      class={`skeleton ${cls}`.trim()}
      aria-hidden="true"
      style={{ width, height, display: 'block', borderRadius: '4px', ...style }}
    />
  )
}

export function SkeletonText({ lines = 3 }) {
  return (
    <div class="skeleton-text">
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton
          key={i}
          width={i === lines - 1 ? '65%' : '100%'}
          height="1em"
          style={{ marginBottom: '0.5em' }}
        />
      ))}
    </div>
  )
}
