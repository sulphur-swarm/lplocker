import { navigate, isActive } from '../lib/router.js'

const navLinks = [
  { path: '/',        label: 'Home' },
  { path: '/create',  label: 'Create Lock' },
  { path: '/browse',  label: 'Browse Locks' },
]

function NavLink({ path, label }) {
  const active = isActive(path)
  return (
    <a
      href={`#${path}`}
      class={`nav-link${active.value ? ' nav-link--active' : ''}`}
      onClick={(e) => {
        e.preventDefault()
        navigate(path)
      }}
    >
      {label}
    </a>
  )
}

export function Navbar() {
  return (
    <header class="navbar">
      <div class="container navbar__inner">
        <a href="#/" class="navbar__brand" onClick={(e) => { e.preventDefault(); navigate('/') }}>
          <span class="navbar__logo">🔒</span>
          <span class="navbar__title">LP Locker</span>
        </a>

        <nav class="navbar__links" aria-label="Main navigation">
          {navLinks.map(({ path, label }) => (
            <NavLink key={path} path={path} label={label} />
          ))}
        </nav>

        <div class="navbar__actions">
          {/* Wallet connect button — placeholder for future feature work */}
          <button class="btn btn-primary connect-btn" disabled>
            Connect Wallet
          </button>
        </div>
      </div>
    </header>
  )
}
