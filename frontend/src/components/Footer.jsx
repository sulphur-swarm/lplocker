import { getLockerAddressSync } from '../lib/abi.js'

const GITHUB_URL = 'https://github.com/sulphur-swarm/lplocker'

export function Footer() {
  const contractAddress = getLockerAddressSync()
  const isDeployed =
    contractAddress &&
    contractAddress !== '0x0000000000000000000000000000000000000000'
  const basescanUrl = isDeployed
    ? `https://basescan.org/address/${contractAddress}`
    : 'https://basescan.org'

  return (
    <footer class="site-footer">
      <div class="container site-footer__inner">
        <div class="site-footer__brand">
          <span class="site-footer__logo">🔒 LP Locker</span>
          <p class="site-footer__tagline">Trustless LP token locking on Base L2</p>
        </div>

        <nav class="site-footer__links" aria-label="Footer navigation">
          <div class="site-footer__link-group">
            <h3 class="site-footer__link-heading">App</h3>
            <a href="#/create" class="site-footer__link">Create Lock</a>
            <a href="#/browse" class="site-footer__link">Browse Locks</a>
          </div>
          <div class="site-footer__link-group">
            <h3 class="site-footer__link-heading">Resources</h3>
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noopener noreferrer"
              class="site-footer__link"
            >
              GitHub ↗
            </a>
            <a
              href={basescanUrl}
              target="_blank"
              rel="noopener noreferrer"
              class="site-footer__link"
            >
              Contract on Basescan ↗
            </a>
          </div>
        </nav>
      </div>

      <div class="site-footer__bottom">
        <div class="container">
          <p class="site-footer__legal">
            LP Locker is an immutable, unaudited smart contract. Use at your own risk.
            Always verify the contract address before interacting.
          </p>
          {isDeployed ? (
            <p class="site-footer__address">
              Contract:{' '}
              <a
                href={basescanUrl}
                target="_blank"
                rel="noopener noreferrer"
                class="site-footer__link site-footer__link--mono"
              >
                {contractAddress}
              </a>
            </p>
          ) : (
            <p class="site-footer__address">
              Contract: <span class="site-footer__link--mono">Not yet deployed</span>
            </p>
          )}
        </div>
      </div>
    </footer>
  )
}
