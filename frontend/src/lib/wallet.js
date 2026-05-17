// frontend/src/lib/wallet.js
import { signal, computed } from '@preact/signals'

// ─── Base Network Config ────────────────────────────────────────────────────
export const BASE_CHAIN_ID = 8453
export const BASE_CHAIN = {
  id: BASE_CHAIN_ID,
  name: 'Base',
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: {
    default: { http: ['https://mainnet.base.org'] },
    public: { http: ['https://mainnet.base.org'] },
  },
  blockExplorers: {
    default: { name: 'Basescan', url: 'https://basescan.org' },
  },
}

// ─── Reactive State ─────────────────────────────────────────────────────────
export const address = signal(null)          // string | null — connected address
export const chainId = signal(null)          // number | null — current chain
export const balance = signal(null)          // string | null — ETH balance formatted
export const provider = signal(null)         // EIP-1193 provider object
export const walletType = signal(null)       // 'injected' | 'walletconnect' | null
export const connecting = signal(false)      // loading state
export const error = signal(null)            // string | null — last error message
export const availableWallets = signal([])   // EIP-6963 discovered wallets

// ─── Derived / Computed ─────────────────────────────────────────────────────
export const isConnected = computed(() => address.value !== null)
export const isOnBase = computed(() => chainId.value === BASE_CHAIN_ID)
export const shortAddress = computed(() => {
  const addr = address.value
  if (!addr) return null
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`
})
export const networkName = computed(() => {
  if (chainId.value === BASE_CHAIN_ID) return 'Base'
  if (chainId.value === 1) return 'Ethereum'
  if (chainId.value === null) return null
  return `Chain ${chainId.value}`
})

// ─── EIP-1193 Event Handlers ────────────────────────────────────────────────
function attachProviderEvents(prov) {
  prov.on('accountsChanged', (accounts) => {
    if (!accounts || accounts.length === 0) {
      disconnect()
    } else {
      address.value = accounts[0]
      refreshBalance()
    }
  })
  prov.on('chainChanged', (hexChainId) => {
    chainId.value = parseInt(hexChainId, 16)
  })
  prov.on('disconnect', () => {
    disconnect()
  })
}

// ─── Balance Refresh ────────────────────────────────────────────────────────
async function refreshBalance() {
  const prov = provider.value
  const addr = address.value
  if (!prov || !addr) return
  try {
    const hexBalance = await prov.request({
      method: 'eth_getBalance',
      params: [addr, 'latest'],
    })
    const wei = BigInt(hexBalance)
    const eth = Number(wei) / 1e18
    balance.value = eth.toFixed(4)
  } catch {
    balance.value = null
  }
}

// ─── EIP-6963: Discover Injected Wallets ────────────────────────────────────
const discovered = []

function handleAnnounceProvider(event) {
  const { info, provider: prov } = event.detail
  if (!discovered.find((w) => w.info.uuid === info.uuid)) {
    discovered.push({ info, provider: prov })
    availableWallets.value = [...discovered]
  }
}

export function discoverWallets() {
  window.addEventListener('eip6963:announceProvider', handleAnnounceProvider)
  window.dispatchEvent(new Event('eip6963:requestProvider'))
}

// ─── Connect: Injected (EIP-6963 or legacy window.ethereum) ────────────────
export async function connectInjected(walletProvider) {
  connecting.value = true
  error.value = null
  try {
    const prov = walletProvider ?? window.ethereum
    if (!prov) {
      error.value = 'No wallet detected. Please install MetaMask.'
      return
    }

    const accounts = await prov.request({ method: 'eth_requestAccounts' })
    if (!accounts || accounts.length === 0) {
      error.value = 'No accounts returned. Did you reject the connection?'
      return
    }

    const hexChainId = await prov.request({ method: 'eth_chainId' })

    provider.value = prov
    address.value = accounts[0]
    chainId.value = parseInt(hexChainId, 16)
    walletType.value = 'injected'

    attachProviderEvents(prov)
    await refreshBalance()

    // Persist connection type for auto-reconnect
    localStorage.setItem('lplocker_wallet', 'injected')

    // Prompt to switch network if not on Base
    if (chainId.value !== BASE_CHAIN_ID) {
      await switchToBase()
    }
  } catch (err) {
    if (err.code === 4001) {
      error.value = 'Connection rejected by user.'
    } else {
      error.value = `Connection failed: ${err.message ?? err}`
    }
  } finally {
    connecting.value = false
  }
}

// ─── Connect: WalletConnect ──────────────────────────────────────────────────
// Lazy-load WalletConnect to avoid bundling it until needed.
export async function connectWalletConnect(onUri) {
  connecting.value = true
  error.value = null
  try {
    const { EthereumProvider } = await import('@walletconnect/ethereum-provider')

    // TODO: Replace 'demo' with a real project ID from https://cloud.walletconnect.com
    const wc = await EthereumProvider.init({
      projectId: import.meta.env.VITE_WALLETCONNECT_PROJECT_ID ?? 'demo',
      chains: [BASE_CHAIN_ID],
      showQrModal: false, // We render our own modal
      metadata: {
        name: 'LP Locker',
        description: 'Lock your LP tokens on Base',
        url: window.location.origin,
        icons: [`${window.location.origin}/favicon.ico`],
      },
    })

    // Emit the QR URI for external rendering
    wc.on('display_uri', (uri) => {
      if (typeof onUri === 'function') onUri(uri)
    })

    await wc.connect()

    const accounts = wc.accounts
    const hexChainId = await wc.request({ method: 'eth_chainId' })

    provider.value = wc
    address.value = accounts[0]
    chainId.value = parseInt(hexChainId, 16)
    walletType.value = 'walletconnect'

    attachProviderEvents(wc)
    await refreshBalance()

    localStorage.setItem('lplocker_wallet', 'walletconnect')
  } catch (err) {
    if (err.message?.includes('User rejected') || err.code === 4001) {
      error.value = 'Connection rejected by user.'
    } else {
      error.value = `WalletConnect failed: ${err.message ?? err}`
    }
  } finally {
    connecting.value = false
  }
}

// ─── Disconnect ──────────────────────────────────────────────────────────────
export async function disconnect() {
  const prov = provider.value
  if (prov && walletType.value === 'walletconnect') {
    try { await prov.disconnect() } catch { /* ignore */ }
  }
  address.value = null
  chainId.value = null
  balance.value = null
  provider.value = null
  walletType.value = null
  error.value = null
  localStorage.removeItem('lplocker_wallet')
}

// ─── Switch to Base ────────────────────────────────────────────────────────
export async function switchToBase() {
  const prov = provider.value
  if (!prov) return
  const hexChainId = `0x${BASE_CHAIN_ID.toString(16)}`
  try {
    await prov.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: hexChainId }],
    })
  } catch (err) {
    // Error code 4902: chain not added to wallet yet
    if (err.code === 4902) {
      try {
        await prov.request({
          method: 'wallet_addEthereumChain',
          params: [{
            chainId: hexChainId,
            chainName: 'Base',
            nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
            rpcUrls: ['https://mainnet.base.org'],
            blockExplorerUrls: ['https://basescan.org'],
          }],
        })
      } catch (addErr) {
        if (addErr.code !== 4001) {
          error.value = `Failed to add Base network: ${addErr.message}`
        }
      }
    } else if (err.code !== 4001) {
      error.value = `Failed to switch network: ${err.message}`
    }
  }
}

// ─── Auto-Reconnect on Page Load ──────────────────────────────────────────
export async function tryAutoReconnect() {
  const saved = localStorage.getItem('lplocker_wallet')
  if (!saved) return

  if (saved === 'injected') {
    // Check if wallet is still authorized (don't prompt — use eth_accounts not eth_requestAccounts)
    const prov = window.ethereum
    if (!prov) return
    try {
      const accounts = await prov.request({ method: 'eth_accounts' })
      if (accounts && accounts.length > 0) {
        const hexChainId = await prov.request({ method: 'eth_chainId' })
        provider.value = prov
        address.value = accounts[0]
        chainId.value = parseInt(hexChainId, 16)
        walletType.value = 'injected'
        attachProviderEvents(prov)
        await refreshBalance()
      } else {
        localStorage.removeItem('lplocker_wallet')
      }
    } catch {
      localStorage.removeItem('lplocker_wallet')
    }
  }
  // WalletConnect auto-reconnect is handled by the WC provider internally,
  // but we skip it here to avoid loading WC code on every page load.
}
