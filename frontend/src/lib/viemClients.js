import { createPublicClient, createWalletClient, http, custom } from 'viem'
import { BASE_CHAIN } from './wallet.js'

// Module-level public client for read operations on Base
export const publicClient = createPublicClient({
  chain: BASE_CHAIN,
  transport: http('https://mainnet.base.org'),
})

/**
 * Create a wallet client from an EIP-1193 provider (e.g. MetaMask).
 * Call this inside transaction handlers using the current provider signal value.
 *
 * @param {object} eip1193Provider - EIP-1193 provider object
 * @returns {import('viem').WalletClient}
 */
export function createViemWalletClient(eip1193Provider) {
  return createWalletClient({
    chain: BASE_CHAIN,
    transport: custom(eip1193Provider),
  })
}
