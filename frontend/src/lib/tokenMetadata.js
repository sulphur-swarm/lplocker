import { publicClient } from './viem.js'
import { ERC20_ABI } from './abi.js'

// In-memory cache: address → { name, symbol, decimals }
const cache = new Map()

/**
 * Best-effort fetch of ERC-20 token metadata.
 * Never throws — returns null fields if the token doesn't support them.
 *
 * @param {string} tokenAddress - checksummed or lowercase address
 * @returns {Promise<{ name: string|null, symbol: string|null, decimals: number }>}
 */
export async function getTokenMetadata(tokenAddress) {
  const key = tokenAddress.toLowerCase()
  if (cache.has(key)) return cache.get(key)

  let name = null
  let symbol = null
  let decimals = 18

  try {
    const results = await publicClient.multicall({
      contracts: [
        { address: tokenAddress, abi: ERC20_ABI, functionName: 'name' },
        { address: tokenAddress, abi: ERC20_ABI, functionName: 'symbol' },
        { address: tokenAddress, abi: ERC20_ABI, functionName: 'decimals' },
      ],
      allowFailure: true,
    })

    if (results[0].status === 'success') name = results[0].result
    if (results[1].status === 'success') symbol = results[1].result
    if (results[2].status === 'success') decimals = Number(results[2].result)
  } catch {
    // Silently ignore — best-effort
  }

  const meta = { name, symbol, decimals }
  cache.set(key, meta)
  return meta
}
