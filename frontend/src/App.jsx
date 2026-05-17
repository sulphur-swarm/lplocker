import { currentRoute } from './lib/router.js'
import { Navbar } from './components/Navbar.jsx'
import { Footer } from './components/Footer.jsx'
import { ToastContainer } from './components/Toast.jsx'
import { Landing } from './pages/Landing.jsx'
import { CreateLock } from './pages/CreateLock.jsx'
import { BrowseLocks } from './pages/BrowseLocks.jsx'

function PageContent() {
  const route = currentRoute.value
  if (route.startsWith('/create')) return <CreateLock />
  if (route.startsWith('/browse')) return <BrowseLocks />
  return <Landing />
}

export function App() {
  const route = currentRoute.value
  return (
    <div class="app-shell">
      <Navbar />
      <div class="page-fade" key={route}>
        <PageContent />
      </div>
      <Footer />
      <ToastContainer />
    </div>
  )
}
