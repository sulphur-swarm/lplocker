import { publicClient } from './viem.js'
import { LOCKER_ABI, getLockerAddressSync } from './abi.js'
import { getTokenMetadata } from './tokenMetadata.js'

/**
 * Fetch lock IDs for a given token address.
 * @param {string} tokenAddress
 * @returns {Promise<bigint[]>}
 */
export async function getLockIdsForToken(tokenAddress) {
  const address = getLockerAddressSync()
  return publicClient.readContract({
    address,
    abi: LOCKER_ABI,
    functionName: 'getLocksForToken',
    args: [tokenAddress],
  })
}

/**
 * Fetch lock IDs for a given owner address.
 * @param {string} ownerAddress
 * @returns {Promise<bigint[]>}
 */
export async function getLockIdsForOwner(ownerAddress) {
  const address = getLockerAddressSync()
  return publicClient.readContract({
    address,
    abi: LOCKER_ABI,
    functionName: 'getLocksForOwner',
    args: [ownerAddress],
  })
}

/**
 * Hydrate an array of lock IDs into full lock objects using multicall.
 *
 * Each returned lock has the shape:
 * {
 *   id: bigint,
 *   owner: string,
 *   token: string,
 *   amount: bigint,
 *   unlockTimestamp: bigint,
 *   isExpired: boolean,
 *   tokenName: string|null,
 *   tokenSymbol: string|null,
 *   tokenDecimals: number,
 * }
 *
 * @param {bigint[]} lockIds
 * @returns {Promise<Array>}
 */
export async function hydrateLocks(lockIds) {
  if (!lockIds || lockIds.length === 0) return []

  const contractAddress = getLockerAddressSync()

  // Batch getLock calls with multicall
  const rawResults = await publicClient.multicall({
    contracts: lockIds.map((id) => ({
      address: contractAddress,
      abi: LOCKER_ABI,
      functionName: 'getLock',
      args: [id],
    })),
    allowFailure: true,
  })

  const now = BigInt(Math.floor(Date.now() / 1000))
  const locks = []

  for (let i = 0; i < lockIds.length; i++) {
    if (rawResults[i].status !== 'success') continue
    const [owner, token, amount, unlockTimestamp] = rawResults[i].result
    locks.push({
      id: lockIds[i],
      owner,
      token,
      amount,
      unlockTimestamp,
      isExpired: unlockTimestamp <= now,
      tokenName: null,
      tokenSymbol: null,
      tokenDecimals: 18,
    })
  }

  // Fetch unique token metadata (in parallel, best-effort)
  const uniqueTokens = [...new Set(locks.map((l) => l.token))]
  const metaMap = new Map()
  await Promise.all(
    uniqueTokens.map(async (addr) => {
      const meta = await getTokenMetadata(addr)
      metaMap.set(addr.toLowerCase(), meta)
    })
  )

  return locks.map((lock) => {
    const meta = metaMap.get(lock.token.toLowerCase()) || {}
    return {
      ...lock,
      tokenName: meta.name ?? null,
      tokenSymbol: meta.symbol ?? null,
      tokenDecimals: meta.decimals ?? 18,
    }
  })
}
