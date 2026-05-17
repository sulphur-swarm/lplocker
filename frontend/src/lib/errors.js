/**
 * Converts raw wallet/contract errors into user-friendly messages.
 */
export function formatError(err) {
  const msg = err?.message ?? ''

  // User rejected the transaction
  if (err?.code === 4001 || msg.includes('rejected') || msg.includes('User rejected')) {
    return 'Transaction rejected by user.'
  }

  // Insufficient funds
  if (msg.includes('insufficient funds')) {
    return 'Insufficient funds for gas + fee.'
  }

  // viem short message
  if (err?.shortMessage) {
    return err.shortMessage
  }

  // Generic fallback
  return msg.slice(0, 200) || 'An unknown error occurred.'
}
