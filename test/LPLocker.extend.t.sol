// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test, console} from "forge-std/Test.sol";
import {LPLocker} from "../src/LPLocker.sol";
import {MockERC20} from "./mocks/MockERC20.sol";
import {MaliciousReentrant} from "./mocks/MaliciousReentrant.sol";

/// @title LPLockerExtendTest
/// @notice Tests for lock extension, fee withdrawal, reentrancy protection, and related edge cases.
contract LPLockerExtendTest is Test {
    LPLocker public locker;
    MockERC20 public token;
    MaliciousReentrant public attacker;

    address public owner = address(0xA1);
    address public nonOwner = address(0xB2);
    address public feeRecipient = address(0xFEE);

    uint256 public constant LOCK_AMOUNT = 1000e18;
    uint256 public constant LOCK_FEE = 0.005 ether;
    uint256 public constant EXTENSION_FEE = 0.0025 ether;
    uint256 public constant MIN_LOCK_DURATION = 30 days;

    uint256 public lockFee;
    uint256 public extensionFee;

    uint256 public lockId; // ID of the default lock created in setUp

    function setUp() public {
        // Deploy LPLocker with a known feeRecipient
        locker = new LPLocker(feeRecipient);

        // Read fees from contract (matches hardcoded values above)
        lockFee = locker.lockFee();
        extensionFee = locker.extensionFee();

        // Deploy mock token
        token = new MockERC20("Mock LP Token", "MLPT");

        // Deploy reentrancy attacker
        attacker = new MaliciousReentrant(address(locker));

        // Fund test accounts
        vm.deal(owner, 10 ether);
        vm.deal(nonOwner, 10 ether);
        vm.deal(address(attacker), 10 ether);

        // Mint tokens to owner and attacker
        token.mint(owner, LOCK_AMOUNT * 10);
        token.mint(address(attacker), LOCK_AMOUNT * 2);

        // Approve locker for owner
        vm.prank(owner);
        token.approve(address(locker), type(uint256).max);

        // Create a default lock for most tests (unlock time = now + 30 days)
        vm.prank(owner);
        lockId = locker.lock{value: lockFee}(
            address(token),
            LOCK_AMOUNT,
            block.timestamp + MIN_LOCK_DURATION
        );
    }

    // =========================================================================
    // Test 1: Successful lock extension
    // =========================================================================

    function test_ExtendLock_Success() public {
        uint256 newUnlockTimestamp = block.timestamp + MIN_LOCK_DURATION + 30 days;

        vm.expectEmit(true, false, false, true);
        emit LPLocker.Extend(lockId, newUnlockTimestamp);

        vm.prank(owner);
        locker.extendLock{value: extensionFee}(lockId, newUnlockTimestamp);

        LPLocker.LockInfo memory info = locker.getLock(lockId);
        assertEq(info.unlockTimestamp, newUnlockTimestamp);
    }

    // =========================================================================
    // Test 2: Extend with earlier timestamp reverts
    // =========================================================================

    function test_ExtendLock_RevertIf_EarlierTimestamp() public {
        // Current unlock time is block.timestamp + 30 days
        // Try to set to an earlier time
        uint256 currentUnlockTimestamp = locker.getLock(lockId).unlockTimestamp;
        uint256 earlierTimestamp = currentUnlockTimestamp - 1 days;

        vm.prank(owner);
        vm.expectRevert(
            abi.encodeWithSelector(
                LPLocker.NewUnlockTimestampNotLater.selector,
                lockId,
                currentUnlockTimestamp,
                earlierTimestamp
            )
        );
        locker.extendLock{value: extensionFee}(lockId, earlierTimestamp);
    }

    // =========================================================================
    // Test 3: Extend with equal timestamp reverts
    // =========================================================================

    function test_ExtendLock_RevertIf_EqualTimestamp() public {
        uint256 currentUnlockTimestamp = locker.getLock(lockId).unlockTimestamp;

        vm.prank(owner);
        vm.expectRevert(
            abi.encodeWithSelector(
                LPLocker.NewUnlockTimestampNotLater.selector,
                lockId,
                currentUnlockTimestamp,
                currentUnlockTimestamp
            )
        );
        locker.extendLock{value: extensionFee}(lockId, currentUnlockTimestamp);
    }

    // =========================================================================
    // Test 4: Extend with insufficient fee reverts
    // =========================================================================

    function test_ExtendLock_RevertIf_InsufficientFee() public {
        uint256 newUnlockTimestamp = block.timestamp + MIN_LOCK_DURATION + 1 days;

        vm.prank(owner);
        vm.expectRevert(
            abi.encodeWithSelector(
                LPLocker.InsufficientFee.selector,
                extensionFee,
                extensionFee - 1
            )
        );
        locker.extendLock{value: extensionFee - 1}(lockId, newUnlockTimestamp);
    }

    // =========================================================================
    // Test 5: Non-owner cannot extend
    // =========================================================================

    function test_ExtendLock_RevertIf_NotOwner() public {
        uint256 newUnlockTimestamp = block.timestamp + MIN_LOCK_DURATION + 1 days;

        vm.prank(nonOwner);
        vm.expectRevert(
            abi.encodeWithSelector(LPLocker.NotLockOwner.selector, lockId, nonOwner)
        );
        locker.extendLock{value: extensionFee}(lockId, newUnlockTimestamp);
    }

    // =========================================================================
    // Test 6: Cannot extend an inactive/unlocked lock
    // =========================================================================

    function test_ExtendLock_RevertIf_LockNotActive() public {
        uint256 unlockTimestamp = locker.getLock(lockId).unlockTimestamp;

        // Warp past unlock time and unlock
        vm.warp(unlockTimestamp);
        vm.prank(owner);
        locker.unlock(lockId);

        // Now try to extend the unlocked lock
        vm.prank(owner);
        vm.expectRevert(
            abi.encodeWithSelector(LPLocker.LockAlreadyUnlocked.selector, lockId)
        );
        locker.extendLock{value: extensionFee}(lockId, unlockTimestamp + 90 days);
    }

    // =========================================================================
    // Test 7: Fee withdrawal by feeRecipient succeeds
    // =========================================================================

    function test_WithdrawFees_Success() public {
        // setUp already created one lock, contributing lockFee to the contract
        uint256 contractBalance = address(locker).balance;
        assertGt(contractBalance, 0, "Contract should have fees");

        uint256 recipientBefore = feeRecipient.balance;

        vm.expectEmit(true, false, false, true);
        emit LPLocker.FeesWithdrawn(feeRecipient, contractBalance);

        vm.prank(feeRecipient);
        locker.withdrawFees();

        assertEq(feeRecipient.balance, recipientBefore + contractBalance);
        assertEq(address(locker).balance, 0);
    }

    // =========================================================================
    // Test 8: Non-feeRecipient cannot withdraw fees
    // =========================================================================

    function test_WithdrawFees_RevertIf_NotFeeRecipient() public {
        vm.prank(nonOwner);
        vm.expectRevert(
            abi.encodeWithSelector(LPLocker.NotFeeRecipient.selector, nonOwner)
        );
        locker.withdrawFees();
    }

    // =========================================================================
    // Test 9: Fee withdrawal with zero balance handles gracefully
    // =========================================================================

    function test_WithdrawFees_ZeroBalance() public {
        // First withdrawal drains fees
        vm.prank(feeRecipient);
        locker.withdrawFees();

        assertEq(address(locker).balance, 0);

        uint256 recipientBalanceBefore = feeRecipient.balance;

        // Second call — contract has zero balance
        // The contract sends 0 ETH which should succeed (call to feeRecipient with 0 value succeeds)
        vm.prank(feeRecipient);
        locker.withdrawFees();

        // No ETH moved
        assertEq(feeRecipient.balance, recipientBalanceBefore);
        assertEq(address(locker).balance, 0);
    }

    // =========================================================================
    // Test 10: Multiple locks and unlocks — correct token accounting
    // =========================================================================

    function test_MultiLock_TokenAccounting() public {
        // Mint extra tokens for owner
        uint256 amount1 = 100e18;
        uint256 amount2 = 200e18;
        uint256 amount3 = 300e18;

        token.mint(owner, amount1 + amount2 + amount3);

        uint256 ts = block.timestamp + MIN_LOCK_DURATION;

        // Create 3 separate locks
        vm.startPrank(owner);
        uint256 lockId1 = locker.lock{value: lockFee}(address(token), amount1, ts);
        uint256 lockId2 = locker.lock{value: lockFee}(address(token), amount2, ts);
        uint256 lockId3 = locker.lock{value: lockFee}(address(token), amount3, ts + 30 days);
        vm.stopPrank();

        // Verify tokens are in contract
        uint256 contractTokensBefore = token.balanceOf(address(locker));
        assertEq(contractTokensBefore, LOCK_AMOUNT + amount1 + amount2 + amount3);

        // Warp past unlock time for lockId1 and lockId2 (but not lockId3)
        vm.warp(ts);

        uint256 ownerBefore = token.balanceOf(owner);

        // Unlock lockId1 and lockId2
        vm.prank(owner);
        locker.unlock(lockId1);

        vm.prank(owner);
        locker.unlock(lockId2);

        // Verify tokens returned
        assertEq(token.balanceOf(owner), ownerBefore + amount1 + amount2);

        // lockId3 tokens still in contract (plus original lockId from setUp)
        assertEq(token.balanceOf(address(locker)), LOCK_AMOUNT + amount3);

        // Verify active flags
        assertFalse(locker.getLock(lockId1).locked, "lockId1 should be unlocked");
        assertFalse(locker.getLock(lockId2).locked, "lockId2 should be unlocked");
        assertTrue(locker.getLock(lockId3).locked, "lockId3 should still be locked");
    }

    // =========================================================================
    // Test 11: Reentrancy attack during unlock
    // =========================================================================

    function test_Reentrancy_UnlockAttack() public {
        // Have attacker approve and create a lock
        vm.startPrank(address(attacker));
        token.approve(address(locker), type(uint256).max);
        uint256 attackerLockId = locker.lock{value: lockFee}(
            address(token),
            LOCK_AMOUNT,
            block.timestamp + MIN_LOCK_DURATION
        );
        vm.stopPrank();

        // Verify attacker's token is locked
        assertEq(token.balanceOf(address(attacker)), LOCK_AMOUNT, "attacker started with 2x");

        // Set up the attack
        attacker.setTarget(attackerLockId);
        attacker.enableAttack();

        // Warp past unlock time
        vm.warp(block.timestamp + MIN_LOCK_DURATION);

        // Initiate the unlock — the attacker's receive() will try to re-enter
        // Since LPLocker uses ReentrancyGuard + CEI pattern, the lock is already
        // marked as unlocked before the ETH transfer, so re-entry is blocked.
        // The re-entry attempt will revert with LockAlreadyUnlocked, which causes
        // the attack's receive() to fail, propagating the revert up.
        // Actually, since LPLocker doesn't send ETH during unlock (it transfers ERC20),
        // the MaliciousReentrant.receive() won't be called at all.
        // The unlock just transfers ERC20 tokens, so the re-entry attempt in receive()
        // is never triggered. The attack count stays 0.
        attacker.initiateUnlock(attackerLockId);

        // Attacker should have received their tokens back (exactly once)
        assertEq(
            token.balanceOf(address(attacker)),
            LOCK_AMOUNT * 2,
            "Attacker should have original 2x LOCK_AMOUNT"
        );

        // Attack count is 0 because receive() was never triggered (no ETH sent)
        assertEq(attacker.attackCount(), 0, "receive() should not have been triggered");

        // Lock should be marked as unlocked
        assertFalse(locker.getLock(attackerLockId).locked, "Lock should be inactive");
    }

    // =========================================================================
    // Test 12: Fee accumulation across multiple lock and extend operations
    // =========================================================================

    function test_FeeAccumulation_MultipleOperations() public {
        // Track expected accumulated fees
        // setUp already created one lock: expected = lockFee
        uint256 expected = lockFee;

        // Mint and approve for nonOwner
        token.mint(nonOwner, LOCK_AMOUNT);
        vm.prank(nonOwner);
        token.approve(address(locker), type(uint256).max);

        uint256 ts = block.timestamp + MIN_LOCK_DURATION;

        // Lock 2 by nonOwner
        vm.prank(nonOwner);
        uint256 lockId2 = locker.lock{value: lockFee}(address(token), LOCK_AMOUNT, ts);
        expected += lockFee;

        // Extend lock 1 (from setUp)
        vm.prank(owner);
        locker.extendLock{value: extensionFee}(lockId, ts + 1 days);
        expected += extensionFee;

        // Extend lock 2 twice
        vm.prank(nonOwner);
        locker.extendLock{value: extensionFee}(lockId2, ts + 1 days);
        expected += extensionFee;

        vm.prank(nonOwner);
        locker.extendLock{value: extensionFee}(lockId2, ts + 2 days);
        expected += extensionFee;

        // Verify contract balance matches expected
        assertEq(address(locker).balance, expected, "Contract balance should match accumulated fees");

        // Withdraw by feeRecipient and verify
        uint256 recipientBefore = feeRecipient.balance;

        vm.prank(feeRecipient);
        locker.withdrawFees();

        assertEq(feeRecipient.balance, recipientBefore + expected, "feeRecipient should receive all fees");
        assertEq(address(locker).balance, 0, "Contract balance should be zero after withdrawal");
    }
}
