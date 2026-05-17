// frontend/src/components/ConnectWallet.jsx
import { useState } from 'preact/hooks'
import {
  isConnected, connecting, error,
  shortAddress, networkName, balance,
  isOnBase, availableWallets,
  connectInjected, connectWalletConnect, disconnect, switchToBase,
} from '../lib/wallet.js'
import { wcUri, wcModalOpen, WCModal } from './WCModal.jsx'

export function ConnectWallet() {
  const [menuOpen, setMenuOpen] = useState(false)

  // ─── Already Connected ────────────────────────────────────────────────────
  if (isConnected.value) {
    return (
      <div class="wallet-widget">
        {!isOnBase.value && (
          <button class="btn btn-warning" onClick={switchToBase}>
            ⚠️ Switch to Base
          </button>
        )}
        <div class="wallet-info" onClick={() => setMenuOpen(!menuOpen)}>
          <span class="wallet-badge">
            {isOnBase.value
              ? <span class="network-dot network-ok" title="Base" />
              : <span class="network-dot network-warn" title={networkName.value} />
            }
            {networkName.value}
          </span>
          <span class="wallet-address">{shortAddress.value}</span>
          {balance.value && (
            <span class="wallet-balance">{balance.value} ETH</span>
          )}
          <span class="wallet-chevron">{menuOpen ? '▲' : '▼'}</span>
        </div>
        {menuOpen && (
          <div class="wallet-dropdown">
            <button
              class="btn btn-disconnect"
              onClick={() => { disconnect(); setMenuOpen(false) }}
            >
              Disconnect
            </button>
          </div>
        )}
        <WCModal />
      </div>
    )
  }

  // ─── Not Connected ─────────────────────────────────────────────────────────
  async function handleWalletConnect() {
    wcModalOpen.value = true
    await connectWalletConnect((uri) => {
      wcUri.value = uri
    })
  }

  function handleInjected(walletProvider) {
    setMenuOpen(false)
    connectInjected(walletProvider)
  }

  const wallets = availableWallets.value

  return (
    <div class="wallet-widget">
      {error.value && (
        <div class="wallet-error" role="alert">{error.value}</div>
      )}
      {connecting.value ? (
        <button class="btn btn-primary" disabled>Connecting…</button>
      ) : (
        <>
          {wallets.length === 1 ? (
            // Single wallet: connect directly
            <button
              class="btn btn-primary"
              onClick={() => handleInjected(wallets[0].provider)}
            >
              Connect {wallets[0].info.name}
            </button>
          ) : wallets.length > 1 ? (
            // Multiple wallets: show dropdown
            <div class="wallet-picker">
              <button class="btn btn-primary" onClick={() => setMenuOpen(!menuOpen)}>
                Connect Wallet ▾
              </button>
              {menuOpen && (
                <div class="wallet-dropdown">
                  {wallets.map((w) => (
                    <button
                      key={w.info.uuid}
                      class="wallet-option"
                      onClick={() => handleInjected(w.provider)}
                    >
                      {w.info.icon && (
                        <img src={w.info.icon} alt="" class="wallet-icon" />
                      )}
                      {w.info.name}
                    </button>
                  ))}
                  <button class="wallet-option" onClick={handleWalletConnect}>
                    📱 WalletConnect
                  </button>
                </div>
              )}
            </div>
          ) : (
            // No injected wallets found
            <div class="wallet-picker">
              <button class="btn btn-primary" onClick={() => setMenuOpen(!menuOpen)}>
                Connect Wallet ▾
              </button>
              {menuOpen && (
                <div class="wallet-dropdown">
                  <a
                    href="https://metamask.io/download/"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="wallet-option"
                  >
                    🦊 Install MetaMask
                  </a>
                  <button class="wallet-option" onClick={handleWalletConnect}>
                    📱 WalletConnect
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}
      <WCModal />
    </div>
  )
}
