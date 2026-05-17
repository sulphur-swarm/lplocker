import { useState, useCallback } from 'preact/hooks'
import { isAddress, createWalletClient, custom, parseEther } from 'viem'
import { base } from 'viem/chains'
import { address as walletAddress, provider as walletProvider } from '../lib/wallet.js'
import { getLockIdsForToken, getLockIdsForOwner, hydrateLocks } from '../lib/locks.js'
import { LOCKER_ABI, getLockerAddress } from '../lib/abi.js'
import { publicClient } from '../lib/viem.js'
import { LockRow } from '../components/LockRow.jsx'
import { LockDetailModal } from '../components/LockDetailModal.jsx'
import { addToast } from '../components/Toast.jsx'
import { useTitle } from '../lib/useTitle.js'

const PAGE_SIZE = 10
const EXTEND_FEE_WEI = parseEther('0.005')

const SEARCH_MODE = { TOKEN: 'token', OWNER: 'owner' }

/**
 * Lock Browser page.
 * Allows searching locks by token address or owner address,
 * viewing lock details, and performing owner actions (unlock, extend).
 */
export function BrowseLocks() {
  useTitle('Browse Locks')

  const [searchMode, setSearchMode] = useState(SEARCH_MODE.TOKEN)
  const [searchInput, setSearchInput] = useState('')
  const [searchError, setSearchError] = useState('')
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useState(false) // true once a search has been submitted
  const [allLocks, setAllLocks] = useState([])
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const [selectedLock, setSelectedLock] = useState(null)
  const [txStatus, setTxStatus] = useState({ state: 'idle', message: '' })

  // ── Search ──────────────────────────────────────────────────────────────
  const runSearch = useCallback(async (mode, input) => {
    const trimmed = input.trim()

    if (!isAddress(trimmed)) {
      setSearchError('Please enter a valid Ethereum address.')
      return
    }

    setSearchError('')
    setLoading(true)
    setAllLocks([])
    setVisibleCount(PAGE_SIZE)
    setSearched(true)

    try {
      const ids =
        mode === SEARCH_MODE.TOKEN
          ? await getLockIdsForToken(trimmed)
          : await getLockIdsForOwner(trimmed)

      if (ids.length === 0) {
        setAllLocks([])
        setLoading(false)
        return
      }

      const locks = await hydrateLocks(ids)
      setAllLocks(locks)
    } catch (err) {
      setSearchError('Failed to fetch locks. Check the address and try again.')
      console.error(err)
    } finally {
      setLoading(false)
    }
  }, [])

  function handleSearch(e) {
    e?.preventDefault()
    runSearch(searchMode, searchInput)
  }

  // ── "My Locks" shortcut ────────────────────────────────────────────────
  function handleMyLocks() {
    const addr = walletAddress.value
    if (!addr) return
    setSearchMode(SEARCH_MODE.OWNER)
    setSearchInput(addr)
    runSearch(SEARCH_MODE.OWNER, addr)
  }

  // ── Unlock ──────────────────────────────────────────────────────────────
  async function handleUnlock(lockId) {
    const prov = walletProvider.value
    if (!prov) return

    setTxStatus({ state: 'pending', message: 'Confirm unlock in your wallet…' })
    try {
      const lockerAddress = await getLockerAddress()
      const walletClient = createWalletClient({
        chain: base,
        transport: custom(prov),
      })
      const [account] = await walletClient.getAddresses()
      const hash = await walletClient.writeContract({
        address: lockerAddress,
        abi: LOCKER_ABI,
        functionName: 'unlock',
        args: [lockId],
        account,
      })
      setTxStatus({
        state: 'pending',
        message: `Transaction submitted: ${hash.slice(0, 10)}… — waiting for confirmation`,
      })

      await publicClient.waitForTransactionReceipt({ hash })

      setTxStatus({ state: 'confirmed', message: '✓ Unlock confirmed! Tokens are now claimable.' })
      addToast('Unlock confirmed! Tokens are now claimable.', 'success')
      await refreshLock(lockId)
    } catch (err) {
      const msg = err?.shortMessage || err?.message || 'Transaction failed.'
      setTxStatus({ state: 'error', message: msg })
      addToast(`Unlock failed: ${msg}`, 'error')
    }
  }

  // ── Extend Lock ──────────────────────────────────────────────────────────
  async function handleExtend(lockId, newTimestamp) {
    const prov = walletProvider.value
    if (!prov) return

    setTxStatus({ state: 'pending', message: 'Confirm extension in your wallet…' })
    try {
      const lockerAddress = await getLockerAddress()
      const walletClient = createWalletClient({
        chain: base,
        transport: custom(prov),
      })
      const [account] = await walletClient.getAddresses()
      const hash = await walletClient.writeContract({
        address: lockerAddress,
        abi: LOCKER_ABI,
        functionName: 'extendLock',
        args: [lockId, newTimestamp],
        account,
        value: EXTEND_FEE_WEI,
      })
      setTxStatus({
        state: 'pending',
        message: `Transaction submitted: ${hash.slice(0, 10)}… — waiting for confirmation`,
      })

      await publicClient.waitForTransactionReceipt({ hash })

      setTxStatus({ state: 'confirmed', message: '✓ Lock extended successfully!' })
      addToast('Lock extended successfully!', 'success')
      await refreshLock(lockId)
    } catch (err) {
      const msg = err?.shortMessage || err?.message || 'Transaction failed.'
      setTxStatus({ state: 'error', message: msg })
      addToast(`Extension failed: ${msg}`, 'error')
    }
  }

  // ── Refresh a single lock after action ───────────────────────────────────
  async function refreshLock(lockId) {
    try {
      const updated = await hydrateLocks([lockId])
      if (updated.length > 0) {
        const updatedLock = updated[0]
        setAllLocks((prev) => prev.map((l) => (l.id === lockId ? updatedLock : l)))
        setSelectedLock(updatedLock)
      }
    } catch {
      // Non-critical — ignore
    }
  }

  // ── Reset tx status when modal closes ────────────────────────────────────
  function handleModalClose() {
    setSelectedLock(null)
    setTxStatus({ state: 'idle', message: '' })
  }

  // ── Pagination ────────────────────────────────────────────────────────────
  const visibleLocks = allLocks.slice(0, visibleCount)
  const hasMore = visibleCount < allLocks.length
  const connected = Boolean(walletAddress.value)

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <main class="page-content">
      <div class="container">
        {/* Page header */}
        <div class="page-header browse-header">
          <div class="browse-header__text">
            <h1 class="page-header__title">Browse Locks</h1>
            <p class="page-header__subtitle">
              Search and verify LP token locks on Base.
            </p>
          </div>
          {connected && (
            <button class="btn btn-secondary" onClick={handleMyLocks}>
              My Locks
            </button>
          )}
        </div>

        {/* Search form */}
        <form class="search-form card" onSubmit={handleSearch}>
          {/* Mode toggle */}
          <div class="search-mode-toggle">
            <button
              type="button"
              class={`toggle-btn${searchMode === SEARCH_MODE.TOKEN ? ' toggle-btn--active' : ''}`}
              onClick={() => setSearchMode(SEARCH_MODE.TOKEN)}
            >
              By Token
            </button>
            <button
              type="button"
              class={`toggle-btn${searchMode === SEARCH_MODE.OWNER ? ' toggle-btn--active' : ''}`}
              onClick={() => setSearchMode(SEARCH_MODE.OWNER)}
            >
              By Owner
            </button>
          </div>

          {/* Input row */}
          <div class="search-input-row">
            <input
              type="text"
              class="search-input"
              placeholder={
                searchMode === SEARCH_MODE.TOKEN
                  ? 'Token address (0x…)'
                  : 'Owner address (0x…)'
              }
              value={searchInput}
              onInput={(e) => setSearchInput(e.target.value)}
              spellcheck={false}
              autocomplete="off"
            />
            <button type="submit" class="btn btn-primary" disabled={loading}>
              {loading ? 'Searching…' : 'Search'}
            </button>
          </div>

          {searchError && (
            <p class="search-error" role="alert">
              {searchError}
            </p>
          )}
        </form>

        {/* Loading */}
        {loading && (
          <div class="browse-loading" aria-live="polite">
            Loading locks…
          </div>
        )}

        {/* Empty state */}
        {!loading && searched && allLocks.length === 0 && !searchError && (
          <div class="browse-empty">
            <p>
              No locks found for this{' '}
              {searchMode === SEARCH_MODE.TOKEN ? 'token' : 'address'}.
            </p>
          </div>
        )}

        {/* Results table */}
        {allLocks.length > 0 && (
          <div class="browse-results">
            <p class="browse-results__count">
              {allLocks.length} lock{allLocks.length !== 1 ? 's' : ''} found
            </p>
            <div class="locks-table-wrapper">
              <table class="locks-table">
                <thead>
                  <tr>
                    <th>Lock ID</th>
                    <th>Token</th>
                    <th class="col-amount">Amount</th>
                    <th>Owner</th>
                    <th>Unlock Date</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleLocks.map((lock) => (
                    <LockRow
                      key={lock.id.toString()}
                      lock={lock}
                      onClick={setSelectedLock}
                    />
                  ))}
                </tbody>
              </table>
            </div>

            {hasMore && (
              <div class="browse-load-more">
                <button
                  class="btn btn-secondary"
                  onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                >
                  Load more ({allLocks.length - visibleCount} remaining)
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Detail modal */}
      <LockDetailModal
        lock={selectedLock}
        onClose={handleModalClose}
        walletAddress={walletAddress.value}
        onUnlock={handleUnlock}
        onExtend={handleExtend}
        txStatus={txStatus}
      />
    </main>
  )
}
