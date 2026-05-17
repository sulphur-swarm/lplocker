export function Landing() {
  return (
    <main class="page-content">
      <div class="container">
        {/* Hero Section */}
        <section class="hero">
          <h1 class="hero__title">Lock Your LP Tokens</h1>
          <p class="hero__subtitle">
            Trustlessly lock Uniswap V2 and V3 LP tokens on Base L2.
            Prove liquidity commitment to your community.
          </p>
          <div class="hero__cta">
            <a href="#/create" class="btn btn-primary">Create a Lock</a>
            <a href="#/browse" class="btn btn-secondary">Browse Locks</a>
          </div>
        </section>

        {/* Stats Row — placeholder skeletons */}
        <section class="stats-row">
          {['Total Value Locked', 'Active Locks', 'Protocols'].map((label) => (
            <div key={label} class="stat-card card">
              <p class="stat-card__label">{label}</p>
              <div class="skeleton stat-card__value-skeleton" />
            </div>
          ))}
        </section>

        {/* Features */}
        <section class="features">
          <h2 class="section-title">Why LP Locker?</h2>
          <div class="features__grid">
            {[
              { icon: '🔐', title: 'Non-Custodial', desc: 'Smart contract holds your tokens. No admin keys.' },
              { icon: '⏱️', title: 'Time-Locked', desc: 'Set a lock duration. Tokens release automatically on expiry.' },
              { icon: '🔍', title: 'Transparent', desc: 'All locks are publicly visible on-chain and in the browser.' },
              { icon: '⚡', title: 'Base L2', desc: 'Fast, cheap transactions on Base — secured by Ethereum.' },
            ].map(({ icon, title, desc }) => (
              <div key={title} class="feature-card card">
                <span class="feature-card__icon">{icon}</span>
                <h3 class="feature-card__title">{title}</h3>
                <p class="feature-card__desc">{desc}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  )
}
