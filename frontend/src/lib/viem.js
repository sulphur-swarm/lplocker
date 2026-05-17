import { createPublicClient, http } from 'viem'
import { base } from 'viem/chains'

/**
 * Shared public client for read-only contract calls.
 * Works without a connected wallet.
 */
export const publicClient = createPublicClient({
  chain: base,
  transport: http('https://mainnet.base.org'),
})
