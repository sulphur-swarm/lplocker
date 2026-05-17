import { EXPLORER_URL } from '../lib/config.js'

/**
 * Displays the current transaction state.
 * Props:
 *   status   - 'idle' | 'pending' | 'confirmed' | 'error'
 *   txHash   - string (optional) — tx hash when confirmed
 *   error    - string (optional) — error message when status is 'error'
 *   label    - string (optional) — e.g. "Approve" or "Lock"
 *   lockId   - bigint (optional) — shown after successful lock
 *   onViewLock - function (optional) — called with lockId to navigate
 */
export function TransactionStatus({ status, txHash, error, label = 'Transaction', lockId, onViewLock }) {
  if (status === 'idle') return null

  return (
    <div class={`tx-status tx-status--${status}`}>
      {status === 'pending' && (
        <div class="tx-status__pending">
          <span class="tx-status__spinner" aria-hidden="true" />
          <span>{label} pending…</span>
        </div>
      )}
      {status === 'confirmed' && (
        <div class="tx-status__confirmed">
          <span class="tx-status__icon">✓</span>
          <span>{label} confirmed!</span>
          {txHash && (
            <a
              href={`${EXPLORER_URL}/tx/${txHash}`}
              target="_blank"
              rel="noopener noreferrer"
              class="tx-status__link"
            >
              View on Basescan ↗
            </a>
          )}
          {lockId !== undefined && lockId !== null && (
            <div class="tx-status__lock-id">
              Lock ID: <strong>#{lockId.toString()}</strong>
              {onViewLock && (
                <button
                  class="btn btn-ghost tx-status__view-btn"
                  type="button"
                  onClick={() => onViewLock(lockId)}
                >
                  View Lock →
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {status === 'error' && (
        <div class="tx-status__error">
          <span class="tx-status__icon">✕</span>
          <span>{error || 'Transaction failed'}</span>
        </div>
      )}
    </div>
  )
}
