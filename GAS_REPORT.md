# LPLocker Gas Report

Generated with `forge test --gas-report`.

## Contract: LPLocker

| Function           | Min    | Avg    | Median | Max    | # Calls |
|--------------------|--------|--------|--------|--------|---------|
| lock               | 27,028 | 215,696| 211,822| 311,368| 24,194  |
| unlock             | 28,745 | 35,687 | 33,296 | 65,117 | 21,250  |
| extendLock         | 28,921 | 34,846 | 34,963 | 34,963 | 20,383  |
| withdrawFees       | 25,394 | 29,677 | 32,094 | 32,094 | 20,300  |
| getLock            | 11,403 | 11,403 | 11,403 | 11,403 | 20,444  |
| getLocksForToken   | 2,817  | 5,557  | 5,124  | 7,362  | 5       |
| getLocksForOwner   | 2,838  | 5,121  | 5,143  | 7,382  | 3       |

### Deployment

| Deployment Cost | Deployment Size |
|-----------------|-----------------|
| 843,374         | 3,844 bytes     |

## Notes

- Gas costs measured on Foundry local EVM (equivalent to Base L2 opcodes, Cancun/Dencun)
- `lock` gas range reflects the fact that the first SSTORE for a new slot costs ~20k more than subsequent writes (cold vs. warm storage), and mappings for `_locksByToken` and `_locksByOwner` grow dynamically
- `getLock` is a pure view call over a struct stored in a single mapping slot
- `getLocksForToken` and `getLocksForOwner` return dynamic arrays; gas scales with number of locks per token/owner
- `withdrawFees` gas varies based on whether the ETH transfer to `feeRecipient` is a cold or warm address
- All figures represent gas units; at 0.001 gwei base fee on Base L2, 1M gas ≈ $0.001
- Fuzz tests run 10,000 iterations; invariant tests run 500 sequences of 100 calls each
