/**
 * LPLocker contract ABI (subset of functions used by the frontend).
 * Contract address loaded from public/config.json at runtime.
 */
export const LOCKER_ABI = [
  // ─── Lock Creation ───────────────────────────────────────────────────────
  {
    name: 'lock',
    type: 'function',
    stateMutability: 'payable',
    inputs: [
      { name: 'token', type: 'address' },
      { name: 'amount', type: 'uint256' },
      { name: 'unlockTimestamp', type: 'uint256' },
    ],
    outputs: [{ name: 'lockId', type: 'uint256' }],
  },

  // ─── Lock Reads ──────────────────────────────────────────────────────────
  {
    name: 'getLock',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'lockId', type: 'uint256' }],
    outputs: [
      { name: 'owner', type: 'address' },
      { name: 'token', type: 'address' },
      { name: 'amount', type: 'uint256' },
      { name: 'unlockTimestamp', type: 'uint256' },
    ],
  },
  {
    name: 'getLocksForToken',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'token', type: 'address' }],
    outputs: [{ name: '', type: 'uint256[]' }],
  },
  {
    name: 'getLocksForOwner',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'owner', type: 'address' }],
    outputs: [{ name: '', type: 'uint256[]' }],
  },

  // ─── Lock Actions ─────────────────────────────────────────────────────────
  {
    name: 'unlock',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'lockId', type: 'uint256' }],
    outputs: [],
  },
  {
    name: 'extendLock',
    type: 'function',
    stateMutability: 'payable',
    inputs: [
      { name: 'lockId', type: 'uint256' },
      { name: 'newUnlockTimestamp', type: 'uint256' },
    ],
    outputs: [],
  },

  // ─── Events ───────────────────────────────────────────────────────────────
  {
    name: 'LockCreated',
    type: 'event',
    inputs: [
      { name: 'lockId', type: 'uint256', indexed: true },
      { name: 'owner', type: 'address', indexed: true },
      { name: 'token', type: 'address', indexed: false },
      { name: 'amount', type: 'uint256', indexed: false },
      { name: 'unlockTimestamp', type: 'uint256', indexed: false },
    ],
  },
]

/**
 * ERC-20 minimal ABI for token metadata reads, balance, and approval.
 */
export const ERC20_ABI = [
  {
    name: 'name',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ type: 'string' }],
  },
  {
    name: 'symbol',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ type: 'string' }],
  },
  {
    name: 'decimals',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ type: 'uint8' }],
  },
  {
    name: 'balanceOf',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'account', type: 'address' }],
    outputs: [{ type: 'uint256' }],
  },
  {
    name: 'allowance',
    type: 'function',
    stateMutability: 'view',
    inputs: [
      { name: 'owner', type: 'address' },
      { name: 'spender', type: 'address' },
    ],
    outputs: [{ type: 'uint256' }],
  },
  {
    name: 'approve',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'spender', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [{ type: 'bool' }],
  },
]

/**
 * Contract address — loaded at runtime from /config.json.
 * Falls back to zero address (placeholder) if config is not yet deployed.
 */
let _lockerAddress = null

export async function getLockerAddress() {
  if (_lockerAddress) return _lockerAddress
  try {
    const res = await fetch('/config.json')
    const cfg = await res.json()
    _lockerAddress = cfg.lockerAddress
  } catch {
    _lockerAddress = '0x0000000000000000000000000000000000000000'
  }
  return _lockerAddress
}

/**
 * Synchronous access once initialised.
 * Callers that use this must have already called getLockerAddress() once.
 */
export function getLockerAddressSync() {
  return _lockerAddress ?? '0x0000000000000000000000000000000000000000'
}

// Eagerly load the config so it's ready quickly.
getLockerAddress()
