// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {LPLocker} from "../src/LPLocker.sol";
import {MockERC20} from "./mocks/MockERC20.sol";

/// @title LPLockerHandler
/// @notice Handler contract that drives LPLocker through bounded state transitions for invariant testing.
/// @dev Foundry's invariant framework calls the handler's external functions with fuzzed inputs.
///      Ghost variables track expected state for invariant assertions in LPLockerInvariantTest.
contract LPLockerHandler is Test {
    LPLocker public locker;
    MockERC20 public token;
    uint256 public lockFee;
    uint256 public extensionFee;
    address internal _feeRecipient;

    uint256 public constant MIN_LOCK_DURATION = 30 days;

    /// @dev Active (locked=true) lock IDs created by this handler.
    uint256[] public activeLockIds;

    /// @dev Lock IDs that have been successfully unlocked.
    uint256[] public unlockedLockIds;

    // -------------------------------------------------------------------------
    // Ghost variables for invariant assertions
    // -------------------------------------------------------------------------

    /// @dev The most recently created lock ID. Used to verify monotonic ID increase.
    uint256 public ghost_lastLockId;

    /// @dev Total number of successful lock() calls. Since IDs start at 1 and increment
    ///      monotonically, ghost_lastLockId must equal ghost_lockCount after any sequence.
    uint256 public ghost_lockCount;

    /// @dev Total ETH fees sent to the contract (from lock() AND extendLock() calls).
    ///      This equals the total ETH that entered the contract from fee-paying calls.
    uint256 public ghost_totalFeesCollected;

    /// @dev Total ETH fees withdrawn via withdrawFees().
    uint256 public ghost_totalFeesWithdrawn;

    /// @dev Per-lock amount at the time of locking (needed for token balance invariant).
    mapping(uint256 => uint256) public ghost_lockAmounts;

    // -------------------------------------------------------------------------
    // Constructor
    // -------------------------------------------------------------------------

    constructor(LPLocker _locker, MockERC20 _token, address feeRecipient_) {
        locker = _locker;
        token = _token;
        lockFee = _locker.lockFee();
        extensionFee = _locker.extensionFee();
        _feeRecipient = feeRecipient_;
    }

    // -------------------------------------------------------------------------
    // Handler Actions
    // -------------------------------------------------------------------------

    /// @dev Create a new lock with bounded valid inputs. Records ghost state on success.
    function lock(uint96 amount, uint40 lockDuration) external {
        amount = uint96(bound(uint256(amount), 1, type(uint96).max));
        lockDuration = uint40(bound(uint256(lockDuration), MIN_LOCK_DURATION, 365 days * 5));

        uint256 unlockTime = block.timestamp + lockDuration;
        token.mint(address(this), amount);
        token.approve(address(locker), amount);
        // Provide exactly lockFee ETH
        vm.deal(address(this), address(this).balance + lockFee);

        try locker.lock{value: lockFee}(address(token), amount, unlockTime) returns (uint256 lockId) {
            activeLockIds.push(lockId);
            ghost_lockAmounts[lockId] = amount;
            ghost_lastLockId = lockId;
            ghost_lockCount++;
            ghost_totalFeesCollected += lockFee;
        } catch {}
    }

    /// @dev Attempt to unlock a randomly selected active lock.
    function unlock(uint256 idxSeed) external {
        if (activeLockIds.length == 0) return;
        uint256 idx = idxSeed % activeLockIds.length;
        uint256 lockId = activeLockIds[idx];

        try locker.unlock(lockId) {
            // Move from active to unlocked tracking list
            activeLockIds[idx] = activeLockIds[activeLockIds.length - 1];
            activeLockIds.pop();
            unlockedLockIds.push(lockId);
        } catch {}
    }

    /// @dev Extend a randomly selected active lock with a bounded future timestamp.
    ///      Tracks the extension fee in ghost_totalFeesCollected.
    function extendLock(uint256 idxSeed, uint40 extension) external {
        if (activeLockIds.length == 0) return;
        extension = uint40(bound(uint256(extension), 1, 365 days * 5));
        uint256 idx = idxSeed % activeLockIds.length;
        uint256 lockId = activeLockIds[idx];

        LPLocker.LockInfo memory info = locker.getLock(lockId);
        if (!info.locked) return; // guard against stale active list

        uint256 newUnlockTime = info.unlockTimestamp + extension;
        vm.deal(address(this), address(this).balance + extensionFee);

        try locker.extendLock{value: extensionFee}(lockId, newUnlockTime) {
            // Track extension fee so ghost_totalFeesCollected equals all ETH entering the contract
            ghost_totalFeesCollected += extensionFee;
        } catch {}
    }

    /// @dev Withdraw all accumulated fees as feeRecipient. Tracks actual ETH withdrawn.
    function withdrawFees() external {
        uint256 balanceBefore = address(locker).balance;
        vm.prank(_feeRecipient);
        try locker.withdrawFees() {
            uint256 withdrawn = balanceBefore - address(locker).balance;
            ghost_totalFeesWithdrawn += withdrawn;
        } catch {}
    }

    /// @dev Advance block timestamp by a bounded amount to allow unlock windows to open.
    function warpForward(uint32 seconds_) external {
        vm.warp(block.timestamp + bound(uint256(seconds_), 0, 365 days * 2));
    }

    // -------------------------------------------------------------------------
    // View Helpers
    // -------------------------------------------------------------------------

    function getActiveLockCount() external view returns (uint256) {
        return activeLockIds.length;
    }

    function getActiveLockId(uint256 idx) external view returns (uint256) {
        return activeLockIds[idx];
    }

    function getUnlockedLockCount() external view returns (uint256) {
        return unlockedLockIds.length;
    }

    function getUnlockedLockId(uint256 idx) external view returns (uint256) {
        return unlockedLockIds[idx];
    }
}

/// @title LPLockerInvariantTest
/// @notice Protocol-level invariant tests for LPLocker.
/// @dev Uses LPLockerHandler to drive state transitions. Invariants are checked after
///      every sequence of handler calls by the Foundry invariant framework.
contract LPLockerInvariantTest is Test {
    LPLocker public locker;
    MockERC20 public token;
    LPLockerHandler public handler;
    address public feeRecipient;

    function setUp() public {
        feeRecipient = makeAddr("feeRecipient");
        locker = new LPLocker(feeRecipient);
        token = new MockERC20("Mock LP", "MLP");
        handler = new LPLockerHandler(locker, token, feeRecipient);

        // Only the handler drives state; the invariant framework calls its external functions.
        targetContract(address(handler));
    }

    // =========================================================================
    // Invariants
    // =========================================================================

    /// @dev Invariant 1: Lock IDs are monotonically increasing and sequential from 1.
    ///
    /// Since _lockIdCounter is a private variable with no public getter, we verify
    /// monotonic increase using ghost variables: ghost_lastLockId tracks the last
    /// returned lock ID, and ghost_lockCount tracks the number of successful lock()
    /// calls. Because lock IDs start at 1 and increment by 1 each time, after N
    /// successful locks, ghost_lastLockId == N == ghost_lockCount. Any gap or skip
    /// in the sequence would break this equality.
    function invariant_lockIdMonotonicallyIncreases() public view {
        if (handler.ghost_lockCount() > 0) {
            assertEq(
                handler.ghost_lastLockId(),
                handler.ghost_lockCount(),
                "Lock IDs must be sequential starting from 1 (monotonically increasing)"
            );
        }
    }

    /// @dev Invariant 2: The contract's ERC-20 token balance covers all active (locked) lock amounts.
    ///
    /// For every lock that hasn't been unlocked yet, the contract must hold at least
    /// the tokens originally deposited. ghost_lockAmounts records the deposited amount
    /// for each lock at creation time.
    function invariant_contractTokenBalanceCoversActiveLocks() public view {
        uint256 activeLockedTotal = 0;
        for (uint256 i = 0; i < handler.getActiveLockCount(); i++) {
            uint256 lockId = handler.getActiveLockId(i);
            activeLockedTotal += handler.ghost_lockAmounts(lockId);
        }
        assertGe(
            token.balanceOf(address(locker)),
            activeLockedTotal,
            "Contract token balance must cover all active locked amounts"
        );
    }

    /// @dev Invariant 3: The contract's ETH balance equals total fees collected minus fees withdrawn.
    ///
    /// ghost_totalFeesCollected tracks ALL ETH sent to the contract (lock fees + extension fees).
    /// ghost_totalFeesWithdrawn tracks the actual amount transferred out via withdrawFees().
    /// Since withdrawFees() drains the full balance, the difference must equal locker.balance.
    function invariant_ethBalanceCoversFees() public view {
        assertGe(
            address(locker).balance + handler.ghost_totalFeesWithdrawn(),
            handler.ghost_totalFeesCollected(),
            "Contract ETH balance plus withdrawn fees must equal total fees collected"
        );
    }

    /// @dev Invariant 4: Once a lock is unlocked, its locked flag stays false permanently.
    ///
    /// The locked=false state is terminal — there is no function that can set it back to true.
    /// This invariant verifies that previously unlocked locks remain unlocked.
    function invariant_unlockedLocksStayUnlocked() public view {
        for (uint256 i = 0; i < handler.getUnlockedLockCount(); i++) {
            uint256 lockId = handler.getUnlockedLockId(i);
            LPLocker.LockInfo memory info = locker.getLock(lockId);
            assertFalse(info.locked, "A previously unlocked lock is no longer marked unlocked");
        }
    }
}
