import { signal, computed } from '@preact/signals'

/**
 * Minimal hash router.
 * Routes are matched against window.location.hash (e.g. '#/', '#/create', '#/browse').
 * Signals-based: components can subscribe to currentRoute.
 */

// Read the current hash route, defaulting to '/'
function getHash() {
  const hash = window.location.hash.slice(1) || '/'
  return hash.startsWith('/') ? hash : '/' + hash
}

export const currentRoute = signal(getHash())

// Update signal when hash changes
window.addEventListener('hashchange', () => {
  currentRoute.value = getHash()
})

/**
 * Navigate to a hash route.
 * @param {string} path - e.g. '/', '/create', '/browse'
 */
export function navigate(path) {
  window.location.hash = path
}

/**
 * Returns a computed signal that is true when the current route matches the given path.
 * Used for nav link active states.
 */
export function isActive(path) {
  return computed(() =>
    path === '/'
      ? currentRoute.value === '/'
      : currentRoute.value.startsWith(path)
  )
}
