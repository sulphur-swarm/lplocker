import { useEffect } from 'preact/hooks'

const BASE_TITLE = 'LP Locker'

/**
 * Sets document.title for the current page.
 * Pass null or undefined to use just the base title.
 *
 * @param {string|null} pageTitle - e.g. 'Create Lock', 'Browse Locks'
 */
export function useTitle(pageTitle) {
  useEffect(() => {
    document.title = pageTitle ? `${pageTitle} — ${BASE_TITLE}` : BASE_TITLE
    return () => {
      document.title = BASE_TITLE
    }
  }, [pageTitle])
}
