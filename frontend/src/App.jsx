import { currentRoute } from './lib/router.js'
import { Navbar } from './components/Navbar.jsx'
import { Landing } from './pages/Landing.jsx'
import { CreateLock } from './pages/CreateLock.jsx'
import { BrowseLocks } from './pages/BrowseLocks.jsx'

function Router() {
  const route = currentRoute.value

  if (route.startsWith('/create')) return <CreateLock />
  if (route.startsWith('/browse')) return <BrowseLocks />
  return <Landing />
}

export function App() {
  return (
    <>
      <Navbar />
      <Router />
      <footer class="footer">
        <div class="container footer__inner">
          <span class="footer__text">
            LP Locker — Built on{' '}
            <a href="https://base.org" target="_blank" rel="noopener noreferrer">Base</a>
          </span>
          <span class="footer__text" style="color: var(--color-text-muted); font-size: var(--font-size-xs);">
            Smart contract not yet deployed
          </span>
        </div>
      </footer>
    </>
  )
}
