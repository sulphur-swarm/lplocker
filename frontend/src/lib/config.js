// Contract address — update when deployed to Base
// Override via VITE_LOCKER_ADDRESS environment variable
export const LOCKER_ADDRESS =
  import.meta.env.VITE_LOCKER_ADDRESS ||
  '0x0000000000000000000000000000000000000000'

export const LOCK_FEE = 5000000000000000n // 0.005 ETH in wei

// Base chain ID
export const CHAIN_ID = 8453

// Base Basescan explorer
export const EXPLORER_URL = 'https://basescan.org'

// Minimum lock duration in days
export const MIN_LOCK_DAYS = 30
