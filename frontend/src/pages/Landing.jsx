import { useTitle } from '../lib/useTitle.js'

// ─── Hero ─────────────────────────────────────────────────────────────────────

function Hero() {
  return (
    <section class="hero">
      <div class="container hero__container">
        <div class="lp-badge">Built on Base L2</div>
        <h1 class="hero__title">
          Prove you won't rug.<br />
          Lock your LP tokens on-chain.
        </h1>
        <p class="hero__subtitle">
          LP Locker lets token project teams lock their Uniswap/DEX liquidity pool
          tokens for a defined period — creating verifiable, on-chain proof of
          anti-rug commitment. No admin keys. No backend. Immutable contract.
        </p>
        <div class="hero__cta">
          <a href="#/create" class="btn btn-primary btn-lg">Lock LP Tokens</a>
          <a href="#/browse" class="btn btn-secondary btn-lg">Verify a Lock</a>
        </div>
        <p class="hero__fee-note">
          Flat fee: ~0.005 ETH per lock&nbsp;·&nbsp;No percentage of your liquidity taken
        </p>
      </div>
    </section>
  )
}

// ─── Value Props ───────────────────────────────────────────────────────────────

const VALUE_PROPS = [
  {
    icon: '💸',
    title: 'Cheaper than Unicrypt',
    body: 'Flat fee of ~0.005 ETH per lock. Unicrypt and PinkLock charge a percentage of your locked amount — typically 1–2% — which can cost hundreds of dollars on large liquidity positions.',
  },
  {
    icon: '🔐',
    title: 'Truly Immutable',
    body: 'The contract has no owner, no admin keys, and cannot be upgraded. Once deployed, no one — not even the creators — can alter it. Your lock is enforced by code alone.',
  },
  {
    icon: '⚡',
    title: 'Low Gas on Base L2',
    body: 'Deployed on Base, an Ethereum Layer 2. Transactions cost cents, not dollars. Lock, extend, and withdraw for a fraction of mainnet cost.',
  },
  {
    icon: '🌐',
    title: 'Fully Decentralized',
    body: 'No backend server, no database, no maintenance. The frontend is a static site. Even if this website goes offline, you can interact with the contract directly.',
  },
]

function ValueProps() {
  return (
    <section class="lp-section value-props-section">
      <div class="container">
        <h2 class="lp-section__title">Why LP Locker?</h2>
        <p class="lp-section__subtitle">
          Built for DeFi teams who want to earn investor trust without sacrificing
          their liquidity.
        </p>
        <div class="value-props__grid">
          {VALUE_PROPS.map(vp => (
            <div key={vp.title} class="value-card card">
              <span class="value-card__icon" aria-hidden="true">{vp.icon}</span>
              <h3 class="value-card__title">{vp.title}</h3>
              <p class="value-card__body">{vp.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

// ─── How It Works ──────────────────────────────────────────────────────────────

const STEPS = [
  {
    number: '1',
    title: 'Connect Your Wallet',
    body: 'Connect MetaMask or any EIP-6963 compatible wallet. Switch to the Base network if prompted.',
  },
  {
    number: '2',
    title: 'Approve & Lock',
    body: 'Select your LP token, set the unlock date, and pay the flat ~0.005 ETH fee. Two transactions: approve the contract, then lock.',
  },
  {
    number: '3',
    title: 'Share Proof',
    body: 'Share your lock details. Anyone can verify the lock — token, amount, unlock date, and owner address — directly on-chain via the browser.',
  },
]

function HowItWorks() {
  return (
    <section class="lp-section how-it-works-section">
      <div class="container">
        <h2 class="lp-section__title">How It Works</h2>
        <p class="lp-section__subtitle">
          Three steps to verifiable liquidity commitment.
        </p>
        <ol class="steps-list" role="list">
          {STEPS.map(step => (
            <li key={step.number} class="step-item">
              <span class="step-item__number" aria-hidden="true">{step.number}</span>
              <div class="step-item__content">
                <h3 class="step-item__title">{step.title}</h3>
                <p class="step-item__body">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

// ─── Stats ─────────────────────────────────────────────────────────────────────

const STATS = [
  { value: '—', label: 'Locks Created' },
  { value: '—', label: 'ETH Locked Value' },
  { value: '~0.005 ETH', label: 'Per Lock Fee' },
  { value: '∞', label: 'Contract Uptime' },
]

function Stats() {
  return (
    <section class="lp-section lp-stats-section">
      <div class="container">
        <div class="lp-stats__grid">
          {STATS.map(stat => (
            <div key={stat.label} class="lp-stat">
              <span class="lp-stat__value">{stat.value}</span>
              <span class="lp-stat__label">{stat.label}</span>
            </div>
          ))}
        </div>
        <p class="lp-stats__note">Live stats coming soon — contract deployed on Base.</p>
      </div>
    </section>
  )
}

// ─── CTA ───────────────────────────────────────────────────────────────────────

function CTA() {
  return (
    <section class="lp-section lp-cta-section">
      <div class="container lp-cta__inner">
        <h2 class="lp-cta__heading">Ready to prove your commitment?</h2>
        <p class="lp-cta__body">
          Lock your LP tokens now. Investors can verify the lock on-chain at any time.
        </p>
        <div class="lp-cta__actions">
          <a href="#/create" class="btn btn-primary btn-lg">Get Started — Lock Now</a>
          <a href="#/browse" class="btn btn-ghost btn-lg">Browse Existing Locks</a>
        </div>
      </div>
    </section>
  )
}

// ─── Landing Page ──────────────────────────────────────────────────────────────

export function Landing() {
  useTitle(null) // base title only
  return (
    <main>
      <Hero />
      <ValueProps />
      <HowItWorks />
      <Stats />
      <CTA />
    </main>
  )
}
