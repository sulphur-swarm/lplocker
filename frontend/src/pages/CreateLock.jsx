import { useState, useEffect, useRef } from 'preact/hooks'
import { isAddress, parseUnits, formatUnits, createWalletClient, custom } from 'viem'
import { base } from 'viem/chains'
import { address, isConnected, provider, isOnBase, switchToBase } from '../lib/wallet.js'
import { publicClient } from '../lib/viem.js'
import { useTokenInfo } from '../hooks/useTokenInfo.js'
import { TransactionStatus } from '../components/TransactionStatus.jsx'
import { ERC20_ABI, LOCKER_ABI, getLockerAddress, getLockerAddressSync } from '../lib/abi.js'
import { LOCK_FEE, MIN_LOCK_DAYS, EXPLORER_URL } from '../lib/config.js'
import { navigate } from '../lib/router.js'
import { addToast } from '../components/Toast.jsx'
import { useTitle } from '../lib/useTitle.js'

// Minimum unlock date: today + MIN_LOCK_DAYS
function getMinUnlockDate() {
  const d = new Date()
  d.setDate(d.getDate() + MIN_LOCK_DAYS)
  return d.toISOString().split('T')[0]
}

function formatTokenAmount(amount, decimals) {
  if (amount === undefined || amount === null) return '0'
  return formatUnits(amount, decimals)
}

function parseTokenAmount(input, decimals) {
  if (!input || isNaN(Number(input))) return null
  try {
    return parseUnits(input, decimals)
  } catch {
    return null
  }
}

function parseWalletError(err) {
  const msg = err?.message || err?.shortMessage || String(err)
  if (msg.includes('User rejected') || msg.includes('user rejected') || msg.includes('4001'))
    return 'Transaction rejected by user'
  if (msg.includes('insufficient funds'))
    return 'Insufficient ETH for transaction fee'
  if (msg.includes('revert'))
    return `Contract reverted: ${msg.slice(0, 120)}`
  return msg.slice(0, 200)
}

export function CreateLock() {
  useTitle('Create Lock')

  // ─── Wallet state (signals read in render for reactivity) ───────────────
  const userAddress = address.value
  const connected = isConnected.value
  const onBase = isOnBase.value

  // ─── Form state ──────────────────────────────────────────────────────────
  const [tokenAddress, setTokenAddress] = useState('')
  const [debouncedTokenAddress, setDebouncedTokenAddress] = useState('')
  const [amountInput, setAmountInput] = useState('')
  const [unlockDate, setUnlockDate] = useState(getMinUnlockDate())

  // ─── Token info ──────────────────────────────────────────────────────────
  const { tokenInfo, loading: tokenLoading, error: tokenError } = useTokenInfo(
    debouncedTokenAddress,
    userAddress,
    publicClient,
  )

  // ─── ETH balance ─────────────────────────────────────────────────────────
  const [ethBalance, setEthBalance] = useState(null)

  // ─── Allowance ───────────────────────────────────────────────────────────
  const [currentAllowance, setCurrentAllowance] = useState(0n)

  // ─── Approve tx state ────────────────────────────────────────────────────
  const [approveStatus, setApproveStatus] = useState('idle')
  const [approveTxHash, setApproveTxHash] = useState(null)
  const [approveError, setApproveError] = useState(null)

  // ─── Lock tx state ───────────────────────────────────────────────────────
  const [lockStatus, setLockStatus] = useState('idle')
  const [lockTxHash, setLockTxHash] = useState(null)
  const [lockError, setLockError] = useState(null)
  const [lockId, setLockId] = useState(null)

  // ─── Debounce token address input (300ms) ────────────────────────────────
  const debounceRef = useRef(null)
  useEffect(() => {
    clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      setDebouncedTokenAddress(tokenAddress)
    }, 300)
    return () => clearTimeout(debounceRef.current)
  }, [tokenAddress])

  // ─── Fetch ETH balance when connected ────────────────────────────────────
  useEffect(() => {
    if (!userAddress) return
    publicClient.getBalance({ address: userAddress }).then(setEthBalance).catch(() => {})
  }, [userAddress])

  // ─── Fetch allowance when token/address/approve changes ──────────────────
  useEffect(() => {
    if (
      !debouncedTokenAddress ||
      !isAddress(debouncedTokenAddress) ||
      !userAddress
    ) {
      setCurrentAllowance(0n)
      return
    }
    const lockerAddress = getLockerAddressSync()
    publicClient
      .readContract({
        address: debouncedTokenAddress,
        abi: ERC20_ABI,
        functionName: 'allowance',
        args: [userAddress, lockerAddress],
      })
      .then(setCurrentAllowance)
      .catch(() => setCurrentAllowance(0n))
  }, [debouncedTokenAddress, userAddress, approveStatus])

  // ─── Derived values ───────────────────────────────────────────────────────
  const decimals = tokenInfo?.decimals ?? 18
  const parsedAmount = parseTokenAmount(amountInput, decimals)
  const unlockTimestamp = unlockDate
    ? BigInt(Math.floor(new Date(unlockDate + 'T00:00:00').getTime() / 1000))
    : null
  const minUnlockDate = getMinUnlockDate()

  const tokenAddressValid = isAddress(tokenAddress)
  const tokenAddressError =
    tokenAddress && !tokenAddressValid ? 'Invalid Ethereum address' : null

  const amountError = (() => {
    if (!amountInput) return null
    if (!parsedAmount || parsedAmount <= 0n) return 'Amount must be greater than 0'
    if (tokenInfo && parsedAmount > tokenInfo.balance)
      return 'Amount exceeds your balance'
    return null
  })()

  const unlockDateError = (() => {
    if (!unlockDate) return null
    if (unlockDate < minUnlockDate)
      return `Minimum lock duration is ${MIN_LOCK_DAYS} days`
    return null
  })()

  const hasEnoughEth = ethBalance !== null && ethBalance >= LOCK_FEE
  const needsApprove = parsedAmount !== null && currentAllowance < parsedAmount
  const formValid =
    tokenAddressValid &&
    !!tokenInfo &&
    !amountError &&
    parsedAmount !== null &&
    parsedAmount > 0n &&
    !unlockDateError &&
    !!unlockTimestamp &&
    hasEnoughEth

  // ─── Approve handler ──────────────────────────────────────────────────────
  async function handleApprove() {
    const prov = provider.value
    if (!prov || !userAddress || !parsedAmount) return
    setApproveStatus('pending')
    setApproveError(null)
    setApproveTxHash(null)
    try {
      const lockerAddress = await getLockerAddress()
      const walletClient = createWalletClient({ chain: base, transport: custom(prov) })
      const hash = await walletClient.writeContract({
        address: debouncedTokenAddress,
        abi: ERC20_ABI,
        functionName: 'approve',
        args: [lockerAddress, parsedAmount],
        account: userAddress,
      })
      setApproveTxHash(hash)
      await publicClient.waitForTransactionReceipt({ hash })
      setApproveStatus('confirmed')
      addToast(`${tokenInfo?.symbol || 'Token'} approval confirmed!`, 'success')
    } catch (err) {
      setApproveStatus('error')
      const errMsg = parseWalletError(err)
      setApproveError(errMsg)
      addToast(`Approval failed: ${errMsg}`, 'error')
    }
  }

  // ─── Lock handler ─────────────────────────────────────────────────────────
  async function handleLock() {
    const prov = provider.value
    if (!prov || !userAddress || !parsedAmount || !unlockTimestamp) return
    setLockStatus('pending')
    setLockError(null)
    setLockTxHash(null)
    setLockId(null)
    try {
      const lockerAddress = await getLockerAddress()
      const walletClient = createWalletClient({ chain: base, transport: custom(prov) })
      const hash = await walletClient.writeContract({
        address: lockerAddress,
        abi: LOCKER_ABI,
        functionName: 'lock',
        args: [debouncedTokenAddress, parsedAmount, unlockTimestamp],
        value: LOCK_FEE,
        account: userAddress,
      })
      setLockTxHash(hash)
      const receipt = await publicClient.waitForTransactionReceipt({ hash })
      setLockStatus('confirmed')
      addToast('Lock created successfully! 🔒', 'success')

      // Try to extract lockId from the LockCreated event log
      // LockCreated(uint256 indexed lockId, address indexed owner, ...)
      // lockId is the first indexed topic (topics[1])
      if (receipt.logs && receipt.logs.length > 0) {
        for (const log of receipt.logs) {
          if (log?.topics?.[1]) {
            try {
              setLockId(BigInt(log.topics[1]))
              break
            } catch {
              // try next log
            }
          }
        }
      }
    } catch (err) {
      setLockStatus('error')
      const errMsg = parseWalletError(err)
      setLockError(errMsg)
      addToast(`Lock failed: ${errMsg}`, 'error')
    }
  }

  // ─── Max button ──────────────────────────────────────────────────────────
  function handleMax() {
    if (tokenInfo) {
      setAmountInput(formatTokenAmount(tokenInfo.balance, decimals))
    }
  }

  // ─── Navigate to lock browser ────────────────────────────────────────────
  function handleViewLock(id) {
    navigate(`/browse?lockId=${id.toString()}`)
  }

  // ─── Reset form after successful lock ────────────────────────────────────
  function handleReset() {
    setTokenAddress('')
    setDebouncedTokenAddress('')
    setAmountInput('')
    setUnlockDate(getMinUnlockDate())
    setApproveStatus('idle')
    setLockStatus('idle')
    setLockId(null)
  }

  // ─── Render: not connected ────────────────────────────────────────────────
  if (!connected) {
    return (
      <main class="page-content">
        <div class="container">
          <div class="page-header">
            <h1 class="page-header__title">Create a Lock</h1>
            <p class="page-header__subtitle">
              Lock your LP tokens for a set duration. Connect your wallet to get started.
            </p>
          </div>
          <div class="card create-connect-prompt">
            <p class="create-connect-prompt__text">
              Please connect your wallet using the button in the top-right corner to create a lock.
            </p>
          </div>
        </div>
      </main>
    )
  }

  // ─── Render: wrong network ────────────────────────────────────────────────
  if (!onBase) {
    return (
      <main class="page-content">
        <div class="container">
          <div class="page-header">
            <h1 class="page-header__title">Create a Lock</h1>
          </div>
          <div class="card create-network-warning">
            <p class="create-network-warning__text">
              ⚠️ You're not connected to Base network. Please switch to continue.
            </p>
            <button class="btn btn-warning" type="button" onClick={switchToBase}>
              Switch to Base
            </button>
          </div>
        </div>
      </main>
    )
  }

  // ─── Render: main form ────────────────────────────────────────────────────
  return (
    <main class="page-content">
      <div class="container">
        <div class="page-header">
          <h1 class="page-header__title">Create a Lock</h1>
          <p class="page-header__subtitle">
            Lock your LP tokens for a set duration on Base.
          </p>
        </div>

        <div class="create-layout">
          {/* ─── Lock Form ─────────────────────────────────────────────── */}
          <div class="card create-form">
            <h2 class="card-title">Lock Details</h2>

            {/* Token Address */}
            <div class="form-group">
              <label class="form-label" for="token-address">LP Token Address</label>
              <input
                id="token-address"
                class={`form-input${tokenAddressError ? ' form-input--error' : ''}`}
                type="text"
                placeholder="0x…"
                value={tokenAddress}
                onInput={(e) => setTokenAddress(e.target.value.trim())}
                autocomplete="off"
                spellcheck={false}
              />
              {tokenAddressError && (
                <p class="form-error">{tokenAddressError}</p>
              )}
              {tokenLoading && (
                <p class="form-hint">Fetching token info…</p>
              )}
              {tokenError && (
                <p class="form-error">{tokenError}</p>
              )}
              {tokenInfo && (
                <div class="token-info">
                  <span class="token-info__name">{tokenInfo.name}</span>
                  <span class="token-info__symbol">({tokenInfo.symbol})</span>
                  <span class="token-info__balance">
                    Balance:{' '}
                    {formatTokenAmount(tokenInfo.balance, decimals)}{' '}
                    {tokenInfo.symbol}
                  </span>
                </div>
              )}
              {!tokenInfo && !tokenLoading && !tokenError && (
                <p class="form-hint">Enter the LP token contract address you want to lock.</p>
              )}
            </div>

            {/* Amount */}
            <div class="form-group">
              <label class="form-label" for="amount">Amount to Lock</label>
              <div class="form-input-row">
                <input
                  id="amount"
                  class={`form-input${amountError ? ' form-input--error' : ''}`}
                  type="number"
                  min="0"
                  step="any"
                  placeholder="0.0"
                  value={amountInput}
                  onInput={(e) => setAmountInput(e.target.value)}
                  disabled={!tokenInfo}
                />
                <button
                  class="btn btn-secondary btn-small"
                  type="button"
                  onClick={handleMax}
                  disabled={!tokenInfo || tokenInfo.balance === 0n}
                >
                  Max
                </button>
              </div>
              {amountError && <p class="form-error">{amountError}</p>}
            </div>

            {/* Unlock Date */}
            <div class="form-group">
              <label class="form-label" for="unlock-date">Unlock Date</label>
              <input
                id="unlock-date"
                class={`form-input${unlockDateError ? ' form-input--error' : ''}`}
                type="date"
                min={minUnlockDate}
                value={unlockDate}
                onInput={(e) => setUnlockDate(e.target.value)}
              />
              {unlockDateError && <p class="form-error">{unlockDateError}</p>}
              {unlockDate && !unlockDateError && (
                <p class="form-hint">
                  Tokens will be locked until{' '}
                  <strong>
                    {new Date(unlockDate + 'T00:00:00').toLocaleDateString(undefined, {
                      dateStyle: 'long',
                    })}
                  </strong>
                </p>
              )}
            </div>

            {/* Fee */}
            <div class="form-group">
              <div class="fee-display">
                <span class="fee-display__label">Lock Fee</span>
                <span class="fee-display__value">0.005 ETH</span>
              </div>
              {ethBalance !== null && (
                <p class={`form-hint${!hasEnoughEth ? ' form-hint--error' : ''}`}>
                  Your ETH balance:{' '}
                  <strong>{formatUnits(ethBalance, 18)} ETH</strong>
                  {!hasEnoughEth && ' — insufficient for fee'}
                </p>
              )}
            </div>

            {/* Approve step */}
            {lockStatus === 'idle' && (
              <>
                <TransactionStatus
                  status={approveStatus}
                  txHash={approveTxHash}
                  error={approveError}
                  label="Approve"
                />
                {needsApprove && approveStatus !== 'confirmed' && (
                  <div class="form-actions">
                    <button
                      class="btn btn-primary"
                      type="button"
                      onClick={handleApprove}
                      disabled={!formValid || approveStatus === 'pending'}
                    >
                      {approveStatus === 'pending'
                        ? 'Approving…'
                        : `Approve ${tokenInfo?.symbol || 'Token'}`}
                    </button>
                  </div>
                )}
              </>
            )}

            {/* Lock step */}
            {(!needsApprove || approveStatus === 'confirmed') &&
              lockStatus !== 'confirmed' && (
                <div class="form-actions">
                  <button
                    class="btn btn-primary"
                    type="button"
                    onClick={handleLock}
                    disabled={!formValid || lockStatus === 'pending'}
                  >
                    {lockStatus === 'pending' ? 'Locking…' : 'Lock Tokens'}
                  </button>
                </div>
              )}

            <TransactionStatus
              status={lockStatus}
              txHash={lockTxHash}
              error={lockError}
              label="Lock"
              lockId={lockId}
              onViewLock={handleViewLock}
            />

            {/* Reset after success */}
            {lockStatus === 'confirmed' && (
              <div class="form-actions">
                <button
                  class="btn btn-ghost"
                  type="button"
                  onClick={handleReset}
                >
                  Create Another Lock
                </button>
              </div>
            )}
          </div>

          {/* ─── Summary Panel ───────────────────────────────────────────── */}
          <div class="card create-summary">
            <h2 class="card-title">Summary</h2>
            <div class="summary-row">
              <span class="summary-label">Token</span>
              <span class="summary-value">
                {tokenInfo ? `${tokenInfo.symbol}` : '—'}
              </span>
            </div>
            <div class="summary-row">
              <span class="summary-label">Amount</span>
              <span class="summary-value">
                {amountInput && tokenInfo
                  ? `${amountInput} ${tokenInfo.symbol}`
                  : '—'}
              </span>
            </div>
            <div class="summary-row">
              <span class="summary-label">Lock Until</span>
              <span class="summary-value">
                {unlockDate && !unlockDateError
                  ? new Date(unlockDate + 'T00:00:00').toLocaleDateString(undefined, {
                      dateStyle: 'medium',
                    })
                  : '—'}
              </span>
            </div>
            <div class="summary-row">
              <span class="summary-label">Fee</span>
              <span class="summary-value">0.005 ETH</span>
            </div>
          </div>
        </div>
      </div>
    </main>
  )
}
