# Deployment Scripts

## Prerequisites

1. Install [Foundry](https://getfoundry.sh/)
2. Copy `.env.example` to `.env` and fill in all values:
   ```bash
   cp .env.example .env
   ```
3. Edit `.env` with your deployer private key, fee recipient address, and Basescan API key.

## Environment Variables

| Variable | Description |
|---|---|
| `PRIVATE_KEY` | Deployer wallet private key (without 0x prefix) |
| `FEE_RECIPIENT` | Address that receives protocol fees |
| `BASESCAN_API_KEY` | API key from https://basescan.org for contract verification |
| `BASE_SEPOLIA_RPC_URL` | RPC URL for Base Sepolia (default: https://sepolia.base.org) |
| `BASE_MAINNET_RPC_URL` | RPC URL for Base mainnet (default: https://mainnet.base.org) |

## Deploying to Base Sepolia (Testnet)

```bash
source .env

forge script script/DeployBaseSepolia.s.sol:DeployBaseSepolia \
  --rpc-url $BASE_SEPOLIA_RPC_URL \
  --broadcast \
  --verify \
  --etherscan-api-key $BASESCAN_API_KEY \
  -vvvv
```

## Deploying to Base Mainnet

```bash
source .env

forge script script/DeployBaseMainnet.s.sol:DeployBaseMainnet \
  --rpc-url $BASE_MAINNET_RPC_URL \
  --broadcast \
  --verify \
  --etherscan-api-key $BASESCAN_API_KEY \
  -vvvv
```

## Manual Contract Verification

If automatic verification fails during deployment, verify manually:

### Base Sepolia

```bash
forge verify-contract <DEPLOYED_ADDRESS> LPLocker \
  --chain base-sepolia \
  --etherscan-api-key $BASESCAN_API_KEY \
  --constructor-args $(cast abi-encode "constructor(address)" <FEE_RECIPIENT_ADDRESS>)
```

### Base Mainnet

```bash
forge verify-contract <DEPLOYED_ADDRESS> LPLocker \
  --chain base \
  --etherscan-api-key $BASESCAN_API_KEY \
  --constructor-args $(cast abi-encode "constructor(address)" <FEE_RECIPIENT_ADDRESS>)
```

Replace `<DEPLOYED_ADDRESS>` with the address printed after deployment and `<FEE_RECIPIENT_ADDRESS>` with your actual fee recipient address.

## Contract Details

The `LPLocker` constructor accepts one argument:

- `feeRecipient` — the address that receives protocol fees

The following values are hardcoded in the constructor:
- `lockFee` = 0.005 ether
- `extensionFee` = 0.0025 ether

## Notes

- Never commit your `.env` file — it is listed in `.gitignore`
- The `.env.example` file is safe to commit (no real secrets)
- Always test on Base Sepolia before deploying to mainnet
