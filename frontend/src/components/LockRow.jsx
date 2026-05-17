import { formatUnits } from 'viem'

/**
 * Truncates an Ethereum address for display.
 * @param {string} addr
 */
function truncateAddress(addr) {
  if (!addr) return ''
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`
}

/**
 * Formats a Unix timestamp as a human-readable date string.
 * @param {bigint} unixTimestamp
 */
function formatDate(unixTimestamp) {
  return new Date(Number(unixTimestamp) * 1000).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

/**
 * A single row in the lock results table.
 *
 * Props:
 * - lock: hydrated lock object
 * - onClick: called with the lock when the row is clicked
 */
export function LockRow({ lock, onClick }) {
  const tokenLabel = lock.tokenSymbol
    ? `${lock.tokenSymbol} (${truncateAddress(lock.token)})`
    : truncateAddress(lock.token)

  const amountDisplay = formatUnits(lock.amount, lock.tokenDecimals)
  const statusLabel = lock.isExpired ? 'Unlockable' : 'Locked'
  const statusClass = lock.isExpired
    ? 'lock-status lock-status--unlockable'
    : 'lock-status lock-status--locked'

  return (
    <tr class="lock-row" onClick={() => onClick(lock)}>
      <td class="lock-row__id">#{lock.id.toString()}</td>
      <td class="lock-row__token" title={lock.token}>{tokenLabel}</td>
      <td class="lock-row__amount">{amountDisplay}</td>
      <td class="lock-row__owner" title={lock.owner}>{truncateAddress(lock.owner)}</td>
      <td class="lock-row__date">{formatDate(lock.unlockTimestamp)}</td>
      <td class="lock-row__status">
        <span class={statusClass}>{statusLabel}</span>
      </td>
    </tr>
  )
}
