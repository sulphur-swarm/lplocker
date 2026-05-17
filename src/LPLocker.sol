// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title LPLocker
/// @notice Immutable LP token locker for Base L2. Allows token projects to lock DEX LP tokens
///         for a minimum of 30 days, providing verifiable on-chain anti-rug protection.
/// @dev Deployed once and never upgraded. All fee parameters are set immutably at construction.
///      Lock fee: 0.005 ETH. Extension fee: 0.0025 ETH.
///      Only the feeRecipient can withdraw accumulated ETH fees; no other admin functions exist.
contract LPLocker is ReentrancyGuard {
    using SafeERC20 for IERC20;

    // =========================================================================
    // Custom Errors
    // =========================================================================

    /// @dev Thrown when msg.value is less than the required ETH fee.
    error InsufficientFee(uint256 required, uint256 provided);

    /// @dev Thrown when unlockTimestamp is earlier than block.timestamp + MIN_LOCK_DURATION.
    error LockDurationTooShort(uint256 unlockTimestamp, uint256 minUnlockTimestamp);

    /// @dev Thrown when the token address is the zero address.
    error InvalidToken();

    /// @dev Thrown when the lock amount is zero.
    error InvalidAmount();

    /// @dev Thrown when the feeRecipient address is the zero address in the constructor.
    error InvalidFeeRecipient();

    /// @dev Thrown when a lockId refers to a non-existent lock.
    error LockDoesNotExist(uint256 lockId);

    /// @dev Thrown when attempting to unlock or extend a lock that has already been unlocked.
    error LockAlreadyUnlocked(uint256 lockId);

    /// @dev Thrown when caller is not the owner of the specified lock.
    error NotLockOwner(uint256 lockId, address caller);

    /// @dev Thrown when caller is not the feeRecipient.
    error NotFeeRecipient(address caller);

    /// @dev Thrown when unlock() is called before the lock's unlockTimestamp.
    error LockNotExpired(uint256 lockId, uint256 unlockTimestamp);

    /// @dev Thrown when newUnlockTimestamp <= current unlockTimestamp in extendLock().
    error NewUnlockTimestampNotLater(
        uint256 lockId,
        uint256 currentUnlockTimestamp,
        uint256 newUnlockTimestamp
    );

    /// @dev Thrown when the ETH transfer in withdrawFees() fails.
    error ETHTransferFailed();

    // =========================================================================
    // Structs
    // =========================================================================

    /// @notice Stores all information about a single lock.
    /// @dev Named LockInfo (not Lock) to avoid namespace collision with the Lock event.
    struct LockInfo {
        address token;           // ERC-20 LP token address
        address owner;           // address permitted to call unlock()
        uint256 amount;          // actual tokens held (accounts for fee-on-transfer)
        uint256 unlockTimestamp; // unix timestamp when unlock is permitted (inclusive)
        bool locked;             // true = tokens are locked; false = already unlocked
    }

    // =========================================================================
    // Events
    // =========================================================================

    /// @notice Emitted when LP tokens are locked.
    /// @param lockId   Globally unique lock identifier (starts at 1).
    /// @param token    Address of the LP token locked.
    /// @param owner    Address that can unlock the tokens.
    /// @param amount   Actual amount of tokens locked (after fee-on-transfer adjustment).
    /// @param unlockTimestamp Unix timestamp when unlock becomes available.
    event Lock(
        uint256 indexed lockId,
        address indexed token,
        address indexed owner,
        uint256 amount,
        uint256 unlockTimestamp
    );

    /// @notice Emitted when LP tokens are unlocked and returned to the owner.
    /// @param lockId The lock identifier that was unlocked.
    event Unlock(uint256 indexed lockId);

    /// @notice Emitted when a lock's unlock timestamp is extended.
    /// @param lockId            The lock identifier that was extended.
    /// @param newUnlockTimestamp The new unlock timestamp.
    event Extend(uint256 indexed lockId, uint256 newUnlockTimestamp);

    /// @notice Emitted when accumulated ETH fees are withdrawn by the feeRecipient.
    /// @param recipient The feeRecipient address that received the ETH.
    /// @param amount    Amount of ETH withdrawn (in wei).
    event FeesWithdrawn(address indexed recipient, uint256 amount);

    // =========================================================================
    // Immutable Variables
    // =========================================================================

    /// @notice Flat ETH fee required to create a new lock. Fixed at 0.005 ETH.
    uint256 public immutable lockFee;

    /// @notice Flat ETH fee required to extend an existing lock. Fixed at 0.0025 ETH.
    uint256 public immutable extensionFee;

    /// @notice Address that may call withdrawFees(). Set once at construction.
    address public immutable feeRecipient;

    // =========================================================================
    // Constants
    // =========================================================================

    /// @notice Minimum lock duration. unlockTimestamp must be at least this far in the future.
    uint256 public constant MIN_LOCK_DURATION = 30 days;

    // =========================================================================
    // State Variables
    // =========================================================================

    /// @dev Auto-incrementing lock ID counter. Pre-incremented, so first lock ID = 1.
    uint256 private _lockIdCounter;

    /// @dev Primary lock data storage. lockId => LockInfo.
    mapping(uint256 => LockInfo) private _locks;

    /// @dev Index of lock IDs by token address. token => lockId[].
    mapping(address => uint256[]) private _locksByToken;

    /// @dev Index of lock IDs by owner address. owner => lockId[].
    mapping(address => uint256[]) private _locksByOwner;

    // =========================================================================
    // Constructor
    // =========================================================================

    /// @notice Deploy the LPLocker contract with immutable fee parameters.
    /// @dev All state set here is permanent. No admin can change fees or recipient post-deployment.
    /// @param _feeRecipient Address that will receive accumulated ETH lock fees. Must not be zero.
    constructor(address _feeRecipient) {
        if (_feeRecipient == address(0)) revert InvalidFeeRecipient();
        lockFee = 0.005 ether;
        extensionFee = 0.0025 ether;
        feeRecipient = _feeRecipient;
    }

    // =========================================================================
    // External State-Modifying Functions
    // =========================================================================

    /// @notice Lock LP tokens for at least 30 days.
    /// @dev Requires msg.value >= lockFee (0.005 ETH). Excess ETH is kept as additional fees.
    ///      Uses balance-delta accounting to correctly handle fee-on-transfer tokens.
    ///      Lock IDs start at 1 and increment monotonically.
    /// @param token           Address of the ERC-20 LP token to lock.
    /// @param amount          Amount of LP tokens to transfer from caller (pre-fee-on-transfer).
    /// @param unlockTimestamp Unix timestamp after which unlock() may be called.
    ///                        Must be at least block.timestamp + 30 days.
    /// @return lockId         The globally unique ID of the newly created lock.
    function lock(
        address token,
        uint256 amount,
        uint256 unlockTimestamp
    ) external payable nonReentrant returns (uint256 lockId) {
        if (token == address(0)) revert InvalidToken();
        if (amount == 0) revert InvalidAmount();
        if (msg.value < lockFee) revert InsufficientFee(lockFee, msg.value);
        if (unlockTimestamp < block.timestamp + MIN_LOCK_DURATION) {
            revert LockDurationTooShort(unlockTimestamp, block.timestamp + MIN_LOCK_DURATION);
        }

        // Fee-on-transfer protection: record actual received balance
        uint256 balBefore = IERC20(token).balanceOf(address(this));
        IERC20(token).safeTransferFrom(msg.sender, address(this), amount);
        uint256 received = IERC20(token).balanceOf(address(this)) - balBefore;

        // Assign globally unique lock ID (first ID = 1)
        lockId = ++_lockIdCounter;

        // Store lock
        _locks[lockId] = LockInfo({
            token: token,
            owner: msg.sender,
            amount: received,
            unlockTimestamp: unlockTimestamp,
            locked: true
        });

        // Update indexes
        _locksByToken[token].push(lockId);
        _locksByOwner[msg.sender].push(lockId);

        emit Lock(lockId, token, msg.sender, received, unlockTimestamp);
    }

    /// @notice Unlock LP tokens after the lock's unlock timestamp has passed.
    /// @dev Only the lock owner may call this. Follows Checks-Effects-Interactions strictly.
    ///      The lock record is preserved with locked=false and amount=0 for historical queries.
    /// @param lockId The ID of the lock to unlock.
    function unlock(uint256 lockId) external nonReentrant {
        LockInfo storage lockInfo = _locks[lockId];
        if (lockInfo.owner == address(0)) revert LockDoesNotExist(lockId);
        if (!lockInfo.locked) revert LockAlreadyUnlocked(lockId);
        if (lockInfo.owner != msg.sender) revert NotLockOwner(lockId, msg.sender);
        if (block.timestamp < lockInfo.unlockTimestamp) {
            revert LockNotExpired(lockId, lockInfo.unlockTimestamp);
        }

        // Effects: update state before external interaction (CEI)
        uint256 amount = lockInfo.amount;
        address token = lockInfo.token;
        lockInfo.locked = false;
        lockInfo.amount = 0;

        // Interaction: transfer tokens back to owner
        IERC20(token).safeTransfer(msg.sender, amount);

        emit Unlock(lockId);
    }

    /// @notice Extend the unlock timestamp of an existing lock.
    /// @dev Requires msg.value >= extensionFee (0.0025 ETH). The new timestamp must be strictly
    ///      greater than the current unlock timestamp. Only the lock owner may call this.
    ///      Excess ETH is kept as additional fees.
    /// @param lockId             The ID of the lock to extend.
    /// @param newUnlockTimestamp The new unlock timestamp. Must be > current unlockTimestamp.
    function extendLock(
        uint256 lockId,
        uint256 newUnlockTimestamp
    ) external payable nonReentrant {
        LockInfo storage lockInfo = _locks[lockId];
        if (lockInfo.owner == address(0)) revert LockDoesNotExist(lockId);
        if (!lockInfo.locked) revert LockAlreadyUnlocked(lockId);
        if (lockInfo.owner != msg.sender) revert NotLockOwner(lockId, msg.sender);
        if (msg.value < extensionFee) revert InsufficientFee(extensionFee, msg.value);
        if (newUnlockTimestamp <= lockInfo.unlockTimestamp) {
            revert NewUnlockTimestampNotLater(
                lockId,
                lockInfo.unlockTimestamp,
                newUnlockTimestamp
            );
        }

        lockInfo.unlockTimestamp = newUnlockTimestamp;

        emit Extend(lockId, newUnlockTimestamp);
    }

    /// @notice Withdraw all accumulated ETH fees to the feeRecipient.
    /// @dev Only callable by feeRecipient. Sends the entire contract ETH balance.
    ///      Uses low-level call to avoid 2300 gas stipend limitation of transfer/send.
    function withdrawFees() external nonReentrant {
        if (msg.sender != feeRecipient) revert NotFeeRecipient(msg.sender);
        uint256 amount = address(this).balance;
        (bool success,) = feeRecipient.call{value: amount}("");
        if (!success) revert ETHTransferFailed();
        emit FeesWithdrawn(feeRecipient, amount);
    }

    // =========================================================================
    // View Functions
    // =========================================================================

    /// @notice Retrieve all data for a specific lock.
    /// @dev Returns a zeroed LockInfo struct if the lockId does not exist.
    /// @param lockId The lock identifier.
    /// @return A LockInfo struct with the lock's token, owner, amount, unlockTimestamp, and locked status.
    function getLock(uint256 lockId) external view returns (LockInfo memory) {
        return _locks[lockId];
    }

    /// @notice Get all lock IDs associated with a given LP token.
    /// @dev Includes both active (locked=true) and historical (locked=false) lock IDs.
    /// @param token The LP token address to query.
    /// @return An array of lock IDs for the given token.
    function getLocksForToken(address token) external view returns (uint256[] memory) {
        return _locksByToken[token];
    }

    /// @notice Get all lock IDs owned by a given address.
    /// @dev Includes both active (locked=true) and historical (locked=false) lock IDs.
    /// @param owner The owner address to query.
    /// @return An array of lock IDs owned by the given address.
    function getLocksForOwner(address owner) external view returns (uint256[] memory) {
        return _locksByOwner[owner];
    }
}
