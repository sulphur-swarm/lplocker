// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {LPLocker} from "../src/LPLocker.sol";
import {MockERC20} from "./mocks/MockERC20.sol";

/// @title LPLockerFuzzTest
/// @notice Fuzz tests for the LPLocker contract covering lock, unlock, and extendLock functions.
/// @dev Uses bound() instead of vm.assume() for range parameters to avoid excessive rejections
///      when fuzz runs = 10000 is configured in foundry.toml.
contract LPLockerFuzzTest is Test {
    LPLocker public locker;
    MockERC20 public token;
    uint256 public lockFee;
    uint256 public extensionFee;
    address public feeRecipient;

    uint256 public constant MIN_LOCK_DURATION = 30 days;

    function setUp() public {
        feeRecipient = makeAddr("feeRecipient");
        locker = new LPLocker(feeRecipient);
        token = new MockERC20("Mock LP", "MLP");
        lockFee = locker.lockFee();
        extensionFee = locker.extensionFee();
    }

    // =========================================================================
    // lock() Fuzz Tests
    // =========================================================================

    /// @dev Fuzz: lock() with valid token, non-zero amount, and unlock time >= 30 days always succeeds.
    function testFuzz_lock_validInputs(uint96 amount, uint40 lockDuration) public {
        amount = uint96(bound(uint256(amount), 1, type(uint96).max));
        lockDuration = uint40(bound(uint256(lockDuration), MIN_LOCK_DURATION, 365 days * 10));

        uint256 unlockTime = block.timestamp + lockDuration;

        token.mint(address(this), amount);
        token.approve(address(locker), amount);
        vm.deal(address(this), lockFee);

        uint256 lockId = locker.lock{value: lockFee}(address(token), amount, unlockTime);

        LPLocker.LockInfo memory info = locker.getLock(lockId);
        assertEq(info.token, address(token));
        assertEq(info.owner, address(this));
        assertEq(info.amount, amount);
        assertEq(info.unlockTimestamp, unlockTime);
        assertTrue(info.locked);
    }

    /// @dev Fuzz: lock() with zero amount always reverts with InvalidAmount.
    function testFuzz_lock_zeroAmount_reverts(uint40 lockDuration) public {
        lockDuration = uint40(bound(uint256(lockDuration), MIN_LOCK_DURATION, 365 days * 10));

        uint256 unlockTime = block.timestamp + lockDuration;
        token.approve(address(locker), type(uint256).max);
        vm.deal(address(this), lockFee);

        vm.expectRevert(LPLocker.InvalidAmount.selector);
        locker.lock{value: lockFee}(address(token), 0, unlockTime);
    }

    /// @dev Fuzz: lock() with unlock time less than 30 days in the future always reverts.
    function testFuzz_lock_insufficientDuration_reverts(uint96 amount, uint40 lockDuration) public {
        amount = uint96(bound(uint256(amount), 1, type(uint96).max));
        // Bound to strictly less than MIN_LOCK_DURATION (0 to 30 days - 1)
        lockDuration = uint40(bound(uint256(lockDuration), 0, MIN_LOCK_DURATION - 1));

        uint256 unlockTime = block.timestamp + lockDuration;
        token.mint(address(this), amount);
        token.approve(address(locker), amount);
        vm.deal(address(this), lockFee);

        vm.expectRevert();
        locker.lock{value: lockFee}(address(token), amount, unlockTime);
    }

    /// @dev Fuzz: lock() with insufficient ETH fee always reverts.
    function testFuzz_lock_insufficientFee_reverts(
        uint96 amount,
        uint40 lockDuration,
        uint256 feeSent
    ) public {
        amount = uint96(bound(uint256(amount), 1, type(uint96).max));
        lockDuration = uint40(bound(uint256(lockDuration), MIN_LOCK_DURATION, 365 days * 10));
        feeSent = bound(feeSent, 0, lockFee - 1);

        uint256 unlockTime = block.timestamp + lockDuration;
        token.mint(address(this), amount);
        token.approve(address(locker), amount);
        vm.deal(address(this), feeSent);

        vm.expectRevert();
        locker.lock{value: feeSent}(address(token), amount, unlockTime);
    }

    /// @dev Fuzz: lock() with zero address token always reverts with InvalidToken.
    function testFuzz_lock_zeroAddress_reverts(uint96 amount, uint40 lockDuration) public {
        amount = uint96(bound(uint256(amount), 1, type(uint96).max));
        lockDuration = uint40(bound(uint256(lockDuration), MIN_LOCK_DURATION, 365 days * 10));

        uint256 unlockTime = block.timestamp + lockDuration;
        vm.deal(address(this), lockFee);

        vm.expectRevert(LPLocker.InvalidToken.selector);
        locker.lock{value: lockFee}(address(0), amount, unlockTime);
    }

    // =========================================================================
    // unlock() Fuzz Tests
    // =========================================================================

    /// @dev Fuzz: unlock() at or after expiry by the lock owner always succeeds.
    function testFuzz_unlock_validOwnedExpiredLock(uint96 amount, uint40 lockDuration) public {
        amount = uint96(bound(uint256(amount), 1, type(uint96).max));
        lockDuration = uint40(bound(uint256(lockDuration), MIN_LOCK_DURATION, 365 days * 10));

        uint256 unlockTime = block.timestamp + lockDuration;
        token.mint(address(this), amount);
        token.approve(address(locker), amount);
        vm.deal(address(this), lockFee);

        uint256 lockId = locker.lock{value: lockFee}(address(token), amount, unlockTime);
        vm.warp(unlockTime);

        uint256 balanceBefore = token.balanceOf(address(this));
        locker.unlock(lockId);
        assertEq(token.balanceOf(address(this)) - balanceBefore, amount);

        LPLocker.LockInfo memory info = locker.getLock(lockId);
        assertFalse(info.locked);
        assertEq(info.amount, 0);
    }

    /// @dev Fuzz: unlock() before expiry always reverts.
    function testFuzz_unlock_beforeExpiry_reverts(uint96 amount, uint40 lockDuration) public {
        amount = uint96(bound(uint256(amount), 1, type(uint96).max));
        // Duration strictly greater than MIN_LOCK_DURATION so we can warp to one second before
        lockDuration = uint40(bound(uint256(lockDuration), MIN_LOCK_DURATION + 1, 365 days * 10));

        uint256 unlockTime = block.timestamp + lockDuration;
        token.mint(address(this), amount);
        token.approve(address(locker), amount);
        vm.deal(address(this), lockFee);

        uint256 lockId = locker.lock{value: lockFee}(address(token), amount, unlockTime);
        vm.warp(unlockTime - 1);

        vm.expectRevert();
        locker.unlock(lockId);
    }

    /// @dev Fuzz: unlock() by a non-owner always reverts.
    function testFuzz_unlock_nonOwner_reverts(
        uint96 amount,
        uint40 lockDuration,
        address caller
    ) public {
        amount = uint96(bound(uint256(amount), 1, type(uint96).max));
        lockDuration = uint40(bound(uint256(lockDuration), MIN_LOCK_DURATION, 365 days * 10));
        vm.assume(caller != address(this) && caller != address(0));

        uint256 unlockTime = block.timestamp + lockDuration;
        token.mint(address(this), amount);
        token.approve(address(locker), amount);
        vm.deal(address(this), lockFee);

        uint256 lockId = locker.lock{value: lockFee}(address(token), amount, unlockTime);
        vm.warp(unlockTime);

        vm.prank(caller);
        vm.expectRevert();
        locker.unlock(lockId);
    }

    /// @dev Fuzz: unlock() with a non-existent lockId always reverts.
    function testFuzz_unlock_invalidLockId_reverts(uint256 lockId) public {
        // No locks have been created in setUp, so any lockId is non-existent
        vm.expectRevert();
        locker.unlock(lockId);
    }

    // =========================================================================
    // extendLock() Fuzz Tests
    // =========================================================================

    /// @dev Fuzz: extendLock() with a strictly later unlock timestamp always succeeds.
    function testFuzz_extendLock_validExtension(
        uint96 amount,
        uint40 lockDuration,
        uint40 extension
    ) public {
        amount = uint96(bound(uint256(amount), 1, type(uint96).max));
        lockDuration = uint40(bound(uint256(lockDuration), MIN_LOCK_DURATION, 365 days * 5));
        extension = uint40(bound(uint256(extension), 1, 365 days * 5));

        uint256 unlockTime = block.timestamp + lockDuration;
        uint256 newUnlockTime = unlockTime + extension;

        token.mint(address(this), amount);
        token.approve(address(locker), amount);
        vm.deal(address(this), lockFee + extensionFee);

        uint256 lockId = locker.lock{value: lockFee}(address(token), amount, unlockTime);
        locker.extendLock{value: extensionFee}(lockId, newUnlockTime);

        LPLocker.LockInfo memory info = locker.getLock(lockId);
        assertEq(info.unlockTimestamp, newUnlockTime);
    }

    /// @dev Fuzz: extendLock() with an earlier or equal timestamp always reverts.
    function testFuzz_extendLock_shorterTime_reverts(
        uint96 amount,
        uint40 lockDuration,
        uint40 shortenBy
    ) public {
        amount = uint96(bound(uint256(amount), 1, type(uint96).max));
        lockDuration = uint40(bound(uint256(lockDuration), MIN_LOCK_DURATION + 1, 365 days * 5));
        shortenBy = uint40(bound(uint256(shortenBy), 1, lockDuration));

        uint256 unlockTime = block.timestamp + lockDuration;
        uint256 newUnlockTime = unlockTime - shortenBy; // strictly less than unlockTime

        token.mint(address(this), amount);
        token.approve(address(locker), amount);
        vm.deal(address(this), lockFee + extensionFee);

        uint256 lockId = locker.lock{value: lockFee}(address(token), amount, unlockTime);

        vm.expectRevert();
        locker.extendLock{value: extensionFee}(lockId, newUnlockTime);
    }

    /// @dev Fuzz: extendLock() by a non-owner always reverts.
    function testFuzz_extendLock_nonOwner_reverts(
        uint96 amount,
        uint40 lockDuration,
        uint40 extension,
        address caller
    ) public {
        amount = uint96(bound(uint256(amount), 1, type(uint96).max));
        lockDuration = uint40(bound(uint256(lockDuration), MIN_LOCK_DURATION, 365 days * 5));
        extension = uint40(bound(uint256(extension), 1, 365 days * 5));
        vm.assume(caller != address(this) && caller != address(0));

        uint256 unlockTime = block.timestamp + lockDuration;
        token.mint(address(this), amount);
        token.approve(address(locker), amount);
        vm.deal(address(this), lockFee);

        uint256 lockId = locker.lock{value: lockFee}(address(token), amount, unlockTime);

        vm.deal(caller, extensionFee);
        vm.prank(caller);
        vm.expectRevert();
        locker.extendLock{value: extensionFee}(lockId, unlockTime + extension);
    }

    /// @dev Fuzz: extendLock() on an already-unlocked lock always reverts.
    function testFuzz_extendLock_afterUnlock_reverts(
        uint96 amount,
        uint40 lockDuration,
        uint40 extension
    ) public {
        amount = uint96(bound(uint256(amount), 1, type(uint96).max));
        lockDuration = uint40(bound(uint256(lockDuration), MIN_LOCK_DURATION, 365 days * 5));
        extension = uint40(bound(uint256(extension), 1, 365 days * 5));

        uint256 unlockTime = block.timestamp + lockDuration;
        token.mint(address(this), amount);
        token.approve(address(locker), amount);
        vm.deal(address(this), lockFee + extensionFee);

        uint256 lockId = locker.lock{value: lockFee}(address(token), amount, unlockTime);
        vm.warp(unlockTime);
        locker.unlock(lockId);

        vm.expectRevert(abi.encodeWithSelector(LPLocker.LockAlreadyUnlocked.selector, lockId));
        locker.extendLock{value: extensionFee}(lockId, unlockTime + extension);
    }
}
