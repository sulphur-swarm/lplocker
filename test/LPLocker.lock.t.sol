// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import "forge-std/Test.sol";
import "../src/LPLocker.sol";
import "./mocks/MockERC20.sol";

/// @title LPLockerLockTest
/// @notice Unit tests for LPLocker core lock/unlock functionality.
contract LPLockerLockTest is Test {
    LPLocker public locker;
    MockERC20 public token;
    MockERC20 public token2;

    address public constant ALICE = address(0xA11CE);
    address public constant BOB = address(0xB0B);
    address public constant FEE_RECIPIENT = address(0xFEE);

    uint256 public lockFee;
    uint256 public constant LOCK_AMOUNT = 1000e18;
    uint256 public constant THIRTY_DAYS = 30 days;

    // =========================================================================
    // Setup
    // =========================================================================

    function setUp() public {
        locker = new LPLocker(FEE_RECIPIENT);
        lockFee = locker.lockFee(); // 0.005 ether

        token = new MockERC20("Test LP", "TLP");
        token2 = new MockERC20("Test LP2", "TLP2");

        vm.deal(ALICE, 100 ether);
        vm.deal(BOB, 100 ether);

        token.mint(ALICE, LOCK_AMOUNT * 10);
        token.mint(BOB, LOCK_AMOUNT * 10);
        token2.mint(ALICE, LOCK_AMOUNT * 10);
    }

    // =========================================================================
    // Internal Helper
    // =========================================================================

    function _createLock(
        address user,
        address tkn,
        uint256 amount,
        uint256 unlockTimestamp
    ) internal returns (uint256 lockId) {
        vm.startPrank(user);
        MockERC20(tkn).approve(address(locker), amount);
        lockId = locker.lock{value: lockFee}(tkn, amount, unlockTimestamp);
        vm.stopPrank();
    }

    // =========================================================================
    // Test: Successful Lock Creation
    // =========================================================================

    function test_lock_success() public {
        uint256 unlockTime = block.timestamp + THIRTY_DAYS;
        uint256 aliceBalBefore = token.balanceOf(ALICE);

        vm.startPrank(ALICE);
        token.approve(address(locker), LOCK_AMOUNT);

        vm.expectEmit(true, true, true, true);
        emit LPLocker.Lock(1, address(token), ALICE, LOCK_AMOUNT, unlockTime);

        uint256 lockId = locker.lock{value: lockFee}(address(token), LOCK_AMOUNT, unlockTime);
        vm.stopPrank();

        assertEq(lockId, 1, "First lockId should be 1");

        LPLocker.LockInfo memory lockInfo = locker.getLock(lockId);
        assertEq(lockInfo.owner, ALICE, "Lock owner should be ALICE");
        assertEq(lockInfo.token, address(token), "Lock token should match");
        assertEq(lockInfo.amount, LOCK_AMOUNT, "Lock amount should match");
        assertEq(lockInfo.unlockTimestamp, unlockTime, "Unlock timestamp should match");
        assertTrue(lockInfo.locked, "Lock should be active");

        assertEq(token.balanceOf(address(locker)), LOCK_AMOUNT, "Locker should hold tokens");
        assertEq(token.balanceOf(ALICE), aliceBalBefore - LOCK_AMOUNT, "ALICE balance reduced");
    }

    function test_lock_idIncrements() public {
        uint256 unlockTime = block.timestamp + THIRTY_DAYS;

        uint256 lockId1 = _createLock(ALICE, address(token), LOCK_AMOUNT, unlockTime);
        uint256 lockId2 = _createLock(ALICE, address(token), LOCK_AMOUNT, unlockTime);

        assertEq(lockId1, 1, "First lock should have ID 1");
        assertEq(lockId2, lockId1 + 1, "Second lockId should be first + 1");
    }

    // =========================================================================
    // Test: Successful Unlock
    // =========================================================================

    function test_unlock_success() public {
        uint256 unlockTime = block.timestamp + THIRTY_DAYS;
        uint256 lockId = _createLock(ALICE, address(token), LOCK_AMOUNT, unlockTime);

        uint256 aliceBalBefore = token.balanceOf(ALICE);

        vm.warp(unlockTime); // advance time to exactly unlock time

        vm.expectEmit(true, false, false, false);
        emit LPLocker.Unlock(lockId);

        vm.prank(ALICE);
        locker.unlock(lockId);

        assertEq(token.balanceOf(ALICE), aliceBalBefore + LOCK_AMOUNT, "ALICE should receive tokens back");
        assertEq(token.balanceOf(address(locker)), 0, "Locker should have no tokens");

        LPLocker.LockInfo memory lockInfo = locker.getLock(lockId);
        assertFalse(lockInfo.locked, "Lock should be inactive after unlock");
        assertEq(lockInfo.amount, 0, "Lock amount should be 0 after unlock");
    }

    // =========================================================================
    // Test: Revert — Not Yet Expired
    // =========================================================================

    function test_unlock_revert_notExpired() public {
        uint256 unlockTime = block.timestamp + THIRTY_DAYS;
        uint256 lockId = _createLock(ALICE, address(token), LOCK_AMOUNT, unlockTime);

        vm.warp(unlockTime - 1); // one second before unlock

        vm.prank(ALICE);
        vm.expectRevert(abi.encodeWithSelector(LPLocker.LockNotExpired.selector, lockId, unlockTime));
        locker.unlock(lockId);
    }

    // =========================================================================
    // Test: Revert — Insufficient Fee
    // =========================================================================

    function test_lock_revert_insufficientFee() public {
        uint256 unlockTime = block.timestamp + THIRTY_DAYS;

        vm.startPrank(ALICE);
        token.approve(address(locker), LOCK_AMOUNT);
        vm.expectRevert(abi.encodeWithSelector(LPLocker.InsufficientFee.selector, lockFee, lockFee - 1));
        locker.lock{value: lockFee - 1}(address(token), LOCK_AMOUNT, unlockTime);
        vm.stopPrank();
    }

    // =========================================================================
    // Test: Revert — Zero Amount
    // =========================================================================

    function test_lock_revert_zeroAmount() public {
        uint256 unlockTime = block.timestamp + THIRTY_DAYS;

        vm.startPrank(ALICE);
        token.approve(address(locker), LOCK_AMOUNT);
        vm.expectRevert(LPLocker.InvalidAmount.selector);
        locker.lock{value: lockFee}(address(token), 0, unlockTime);
        vm.stopPrank();
    }

    // =========================================================================
    // Test: Revert — Past / Too-Soon Timestamp
    // =========================================================================

    function test_lock_revert_timestampTooSoon_exactlyNow() public {
        vm.startPrank(ALICE);
        token.approve(address(locker), LOCK_AMOUNT);
        uint256 unlockTime = block.timestamp;
        vm.expectRevert(
            abi.encodeWithSelector(
                LPLocker.LockDurationTooShort.selector,
                unlockTime,
                block.timestamp + THIRTY_DAYS
            )
        );
        locker.lock{value: lockFee}(address(token), LOCK_AMOUNT, unlockTime);
        vm.stopPrank();
    }

    function test_lock_revert_timestampTooSoon_almostThirtyDays() public {
        vm.startPrank(ALICE);
        token.approve(address(locker), LOCK_AMOUNT);
        uint256 unlockTime = block.timestamp + THIRTY_DAYS - 1;
        vm.expectRevert(
            abi.encodeWithSelector(
                LPLocker.LockDurationTooShort.selector,
                unlockTime,
                block.timestamp + THIRTY_DAYS
            )
        );
        locker.lock{value: lockFee}(address(token), LOCK_AMOUNT, unlockTime);
        vm.stopPrank();
    }

    // =========================================================================
    // Test: Revert — Non-Owner Cannot Unlock
    // =========================================================================

    function test_unlock_revert_notOwner() public {
        uint256 unlockTime = block.timestamp + THIRTY_DAYS;
        uint256 lockId = _createLock(ALICE, address(token), LOCK_AMOUNT, unlockTime);

        vm.warp(unlockTime);

        vm.prank(BOB);
        vm.expectRevert(abi.encodeWithSelector(LPLocker.NotLockOwner.selector, lockId, BOB));
        locker.unlock(lockId);
    }

    // =========================================================================
    // Test: Revert — Cannot Unlock Same Lock Twice
    // =========================================================================

    function test_unlock_revert_alreadyUnlocked() public {
        uint256 unlockTime = block.timestamp + THIRTY_DAYS;
        uint256 lockId = _createLock(ALICE, address(token), LOCK_AMOUNT, unlockTime);

        vm.warp(unlockTime);

        vm.prank(ALICE);
        locker.unlock(lockId); // first unlock succeeds

        vm.prank(ALICE);
        vm.expectRevert(abi.encodeWithSelector(LPLocker.LockAlreadyUnlocked.selector, lockId));
        locker.unlock(lockId); // second unlock should revert
    }

    // =========================================================================
    // Test: Revert — Lock Does Not Exist
    // =========================================================================

    function test_unlock_revert_lockDoesNotExist() public {
        vm.prank(ALICE);
        vm.expectRevert(abi.encodeWithSelector(LPLocker.LockDoesNotExist.selector, 999));
        locker.unlock(999);
    }

    // =========================================================================
    // Test: Multiple Locks by Same User
    // =========================================================================

    function test_lock_multipleLocksBySameUser() public {
        uint256 unlockTime1 = block.timestamp + THIRTY_DAYS;
        uint256 unlockTime2 = block.timestamp + THIRTY_DAYS + 1 days;

        uint256 lockIdA = _createLock(ALICE, address(token), LOCK_AMOUNT, unlockTime1);
        uint256 lockIdB = _createLock(ALICE, address(token), LOCK_AMOUNT / 2, unlockTime2);

        assertEq(lockIdB, lockIdA + 1, "Second lockId should increment");

        LPLocker.LockInfo memory infoA = locker.getLock(lockIdA);
        LPLocker.LockInfo memory infoB = locker.getLock(lockIdB);

        assertTrue(infoA.locked, "Lock A should be active");
        assertTrue(infoB.locked, "Lock B should be active");
        assertEq(infoA.owner, ALICE, "Lock A owner should be ALICE");
        assertEq(infoB.owner, ALICE, "Lock B owner should be ALICE");

        assertEq(
            token.balanceOf(address(locker)),
            LOCK_AMOUNT + LOCK_AMOUNT / 2,
            "Locker should hold both lock amounts"
        );

        // Warp past unlockTime1 but not unlockTime2
        vm.warp(unlockTime1);

        vm.prank(ALICE);
        locker.unlock(lockIdA); // succeeds

        // Lock B is still locked and time has not passed for B
        vm.prank(ALICE);
        vm.expectRevert(abi.encodeWithSelector(LPLocker.LockNotExpired.selector, lockIdB, unlockTime2));
        locker.unlock(lockIdB); // should revert
    }

    // =========================================================================
    // Test: getLocksForToken
    // =========================================================================

    function test_lock_getLocksForToken() public {
        uint256 unlockTime = block.timestamp + THIRTY_DAYS;

        uint256 lockIdA = _createLock(ALICE, address(token), LOCK_AMOUNT, unlockTime);
        uint256 lockIdB = _createLock(BOB, address(token), LOCK_AMOUNT, unlockTime);
        uint256 lockIdC = _createLock(ALICE, address(token2), LOCK_AMOUNT, unlockTime);

        uint256[] memory tokenLocks = locker.getLocksForToken(address(token));
        assertEq(tokenLocks.length, 2, "Should have 2 locks for token");
        assertEq(tokenLocks[0], lockIdA, "First lock for token should be A");
        assertEq(tokenLocks[1], lockIdB, "Second lock for token should be B");

        uint256[] memory token2Locks = locker.getLocksForToken(address(token2));
        assertEq(token2Locks.length, 1, "Should have 1 lock for token2");
        assertEq(token2Locks[0], lockIdC, "Lock for token2 should be C");
    }
}
