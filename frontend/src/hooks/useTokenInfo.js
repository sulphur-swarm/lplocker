import { useState, useEffect } from 'preact/hooks'
import { isAddress } from 'viem'
import { ERC20_ABI } from '../lib/abi.js'

/**
 * Fetches ERC-20 token metadata and user balance for a given token address.
 *
 * @param {string} tokenAddress - Token contract address
 * @param {string|null} userAddress - Connected wallet address (for balance)
 * @param {import('viem').PublicClient} publicClient - Viem public client
 * @returns {{ tokenInfo: object|null, loading: boolean, error: string|null }}
 */
export function useTokenInfo(tokenAddress, userAddress, publicClient) {
  const [tokenInfo, setTokenInfo] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!tokenAddress || !isAddress(tokenAddress)) {
      setTokenInfo(null)
      setError(null)
      return
    }
    if (!publicClient) return

    let cancelled = false
    setLoading(true)
    setError(null)

    async function fetchTokenInfo() {
      try {
        const calls = [
          { address: tokenAddress, abi: ERC20_ABI, functionName: 'name' },
          { address: tokenAddress, abi: ERC20_ABI, functionName: 'symbol' },
          { address: tokenAddress, abi: ERC20_ABI, functionName: 'decimals' },
        ]
        if (userAddress) {
          calls.push({
            address: tokenAddress,
            abi: ERC20_ABI,
            functionName: 'balanceOf',
            args: [userAddress],
          })
        }

        const results = await publicClient.multicall({
          contracts: calls,
          allowFailure: true,
        })

        if (cancelled) return

        const [nameRes, symbolRes, decimalsRes, balanceRes] = results

        if (nameRes.status === 'failure' || symbolRes.status === 'failure') {
          throw new Error('Not a valid ERC-20 token at this address')
        }

        setTokenInfo({
          name: nameRes.result,
          symbol: symbolRes.result,
          decimals: decimalsRes.status === 'success' ? decimalsRes.result : 18,
          balance: balanceRes?.status === 'success' ? balanceRes.result : 0n,
        })
      } catch (err) {
        if (!cancelled) setError(err.message || 'Failed to fetch token info')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    fetchTokenInfo()
    return () => {
      cancelled = true
    }
  }, [tokenAddress, userAddress, publicClient])

  return { tokenInfo, loading, error }
}
