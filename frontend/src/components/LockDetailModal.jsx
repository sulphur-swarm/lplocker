import { useState, useEffect } from 'preact/hooks'
import { formatUnits } from 'viem'

const EXTEND_FEE = '0.005' // ETH (display)

/**
 * Truncates an Ethereum address.
 */
function truncateAddress(addr) {
  if (!addr) return ''
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`
}

/**
 * Lock detail modal.
 *
 * Props:
 * - lock {object|null}           — hydrated lock, or null to hide
 * - onClose {function}           — close callback
 * - walletAddress {string|null}  — connected wallet address
 * - onUnlock {function}          — (lockId) => void
 * - onExtend {function}          — (lockId, newTimestamp) => void
 * - txStatus {{ state: 'idle'|'pending'|'confirmed'|'error', message: string }}
 */
export function LockDetailModal({
  lock,
  onClose,
  walletAddress,
  onUnlock,
  onExtend,
  txStatus,
}) {
  const [extendDate, setExtendDate] = useState('')
  const [showExtend, setShowExtend] = useState(false)

  // Reset extend form whenever the modal opens for a new lock
  useEffect(() => {
    if (lock) {
      setExtendDate('')
      setShowExtend(false)
    }
  }, [lock?.id?.toString()])

  // Close on Escape key
  useEffect(() => {
    if (!lock) return
    function handleKey(e) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [lock, onClose])

  if (!lock) return null

  const isOwner =
    walletAddress &&
    lock.owner.toLowerCase() === walletAddress.toLowerCase()
  const canUnlock = isOwner && lock.isExpired

  // Minimum extend date: one day after current unlock timestamp
  const minExtendDate = new Date((Number(lock.unlockTimestamp) + 86400) * 1000)
    .toISOString()
    .split('T')[0]

  function handleExtendSubmit(e) {
    e.preventDefault()
    if (!extendDate) return
    const newTimestamp = BigInt(
      Math.floor(new Date(extendDate).getTime() / 1000)
    )
    onExtend(lock.id, newTimestamp)
  }

  const txClass = {
    pending: 'tx-status tx-status--pending',
    confirmed: 'tx-status tx-status--confirmed',
    error: 'tx-status tx-status--error',
  }[txStatus.state] ?? ''

  return (
    <div class="modal-overlay" onClick={onClose} role="dialog" aria-modal="true">
      <div class="modal" onClick={(e) => e.stopPropagation()}>
        <button class="modal-close" onClick={onClose} aria-label="Close">×</button>

        <h2 class="modal-title">Lock #{lock.id.toString()}</h2>

        <dl class="lock-details">
          <dt>Token</dt>
          <dd>
            {lock.tokenName && <strong>{lock.tokenName}</strong>}
            {lock.tokenSymbol && <span> ({lock.tokenSymbol})</span>}
            <br />
            <code class="addr-code">{lock.token}</code>
          </dd>

          <dt>Amount</dt>
          <dd>
            {formatUnits(lock.amount, lock.tokenDecimals)}{' '}
            {lock.tokenSymbol || ''}
          </dd>

          <dt>Owner</dt>
          <dd>
            <code class="addr-code" title={lock.owner}>
              {lock.owner}
            </code>
          </dd>

          <dt>Unlock Date</dt>
          <dd>
            {new Date(Number(lock.unlockTimestamp) * 1000).toLocaleString()}
          </dd>

          <dt>Status</dt>
          <dd>
            <span
              class={
                lock.isExpired
                  ? 'lock-status lock-status--unlockable'
                  : 'lock-status lock-status--locked'
              }
            >
              {lock.isExpired ? 'Unlockable' : 'Locked'}
            </span>
          </dd>
        </dl>

        {/* Transaction status */}
        {txStatus.state !== 'idle' && (
          <div class={txClass} role="status">
            {txStatus.message}
          </div>
        )}

        {/* Owner actions */}
        {isOwner && (
          <div class="owner-actions">
            {canUnlock && (
              <button
                class="btn btn-primary"
                onClick={() => onUnlock(lock.id)}
                disabled={txStatus.state === 'pending'}
              >
                {txStatus.state === 'pending' ? 'Processing…' : 'Unlock Tokens'}
              </button>
            )}

            {!showExtend ? (
              <button
                class="btn btn-secondary"
                onClick={() => setShowExtend(true)}
                disabled={txStatus.state === 'pending'}
              >
                Extend Lock
              </button>
            ) : (
              <form class="extend-form" onSubmit={handleExtendSubmit}>
                <label class="extend-form__label">
                  New Unlock Date{' '}
                  <span class="extend-form__fee">(fee: {EXTEND_FEE} ETH)</span>
                  <input
                    type="date"
                    class="extend-form__input"
                    value={extendDate}
                    min={minExtendDate}
                    onInput={(e) => setExtendDate(e.target.value)}
                    required
                  />
                </label>
                <div class="extend-form__actions">
                  <button
                    type="submit"
                    class="btn btn-primary"
                    disabled={txStatus.state === 'pending' || !extendDate}
                  >
                    {txStatus.state === 'pending'
                      ? 'Processing…'
                      : `Extend (${EXTEND_FEE} ETH)`}
                  </button>
                  <button
                    type="button"
                    class="btn btn-ghost"
                    onClick={() => setShowExtend(false)}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
