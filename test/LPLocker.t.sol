// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test, console} from "forge-std/Test.sol";
import {LPLocker} from "../src/LPLocker.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @dev A simple mock ERC20 token for testing.
contract MockERC20 is ERC20 {
    constructor(string memory name_, string memory symbol_) ERC20(name_, symbol_) {}

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

/// @dev A mock ERC20 that takes a 1% fee on every transfer (fee-on-transfer token).
contract FeeOnTransferERC20 is ERC20 {
    constructor() ERC20("FeeToken", "FEE") {}

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function transfer(address to, uint256 amount) public override returns (bool) {
        uint256 fee = amount / 100;
        _transfer(msg.sender, address(0xdead), fee);
        _transfer(msg.sender, to, amount - fee);
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) public override returns (bool) {
        uint256 fee = amount / 100;
        _spendAllowance(from, msg.sender, amount);
        _transfer(from, address(0xdead), fee);
        _transfer(from, to, amount - fee);
        return true;
    }
}

contract LPLockerTest is Test {
    LPLocker public locker;
    MockERC20 public token;
    FeeOnTransferERC20 public feeToken;

    address public feeRecipient = makeAddr("feeRecipient");
    address public alice = makeAddr("alice");
    address public bob = makeAddr("bob");

    uint256 public constant LOCK_FEE = 0.005 ether;
    uint256 public constant EXTENSION_FEE = 0.0025 ether;
    uint256 public constant MIN_LOCK_DURATION = 30 days;
    uint256 public constant LOCK_AMOUNT = 1000e18;

    function setUp() public {
        locker = new LPLocker(feeRecipient);
        token = new MockERC20("Mock LP", "MLP");
        feeToken = new FeeOnTransferERC20();

        // Fund users
        vm.deal(alice, 10 ether);
        vm.deal(bob, 10 ether);

        // Mint tokens
        token.mint(alice, 10000e18);
        token.mint(bob, 10000e18);
        feeToken.mint(alice, 10000e18);

        // Approve
        vm.prank(alice);
        token.approve(address(locker), type(uint256).max);

        vm.prank(bob);
        token.approve(address(locker), type(uint256).max);

        vm.prank(alice);
        feeToken.approve(address(locker), type(uint256).max);
    }

    // =========================================================================
    // Constructor Tests
    // =========================================================================

    function test_constructor_setsImmutables() public view {
        assertEq(locker.lockFee(), LOCK_FEE);
        assertEq(locker.extensionFee(), EXTENSION_FEE);
        assertEq(locker.feeRecipient(), feeRecipient);
        assertEq(locker.MIN_LOCK_DURATION(), MIN_LOCK_DURATION);
    }

    function test_constructor_revertsOnZeroFeeRecipient() public {
        vm.expectRevert(LPLocker.InvalidFeeRecipient.selector);
        new LPLocker(address(0));
    }

    // =========================================================================
    // lock() Tests
    // =========================================================================

    function test_lock_success() public {
        uint256 unlockTimestamp = block.timestamp + MIN_LOCK_DURATION;

        vm.prank(alice);
        uint256 lockId = locker.lock{value: LOCK_FEE}(
            address(token),
            LOCK_AMOUNT,
            unlockTimestamp
        );

        assertEq(lockId, 1);

        LPLocker.LockInfo memory info = locker.getLock(lockId);
        assertEq(info.token, address(token));
        assertEq(info.owner, alice);
        assertEq(info.amount, LOCK_AMOUNT);
        assertEq(info.unlockTimestamp, unlockTimestamp);
        assertTrue(info.locked);
    }

    function test_lock_firstIdIsOne() public {
        uint256 unlockTimestamp = block.timestamp + MIN_LOCK_DURATION;

        vm.prank(alice);
        uint256 lockId = locker.lock{value: LOCK_FEE}(address(token), LOCK_AMOUNT, unlockTimestamp);

        assertEq(lockId, 1);
    }

    function test_lock_incrementsId() public {
        uint256 unlockTimestamp = block.timestamp + MIN_LOCK_DURATION;

        vm.prank(alice);
        uint256 id1 = locker.lock{value: LOCK_FEE}(address(token), 100e18, unlockTimestamp);

        vm.prank(alice);
        uint256 id2 = locker.lock{value: LOCK_FEE}(address(token), 100e18, unlockTimestamp);

        assertEq(id1, 1);
        assertEq(id2, 2);
    }

    function test_lock_emitsEvent() public {
        uint256 unlockTimestamp = block.timestamp + MIN_LOCK_DURATION;

        vm.expectEmit(true, true, true, true);
        emit LPLocker.Lock(1, address(token), alice, LOCK_AMOUNT, unlockTimestamp);

        vm.prank(alice);
        locker.lock{value: LOCK_FEE}(address(token), LOCK_AMOUNT, unlockTimestamp);
    }

    function test_lock_transfersTokens() public {
        uint256 aliceBefore = token.balanceOf(alice);
        uint256 contractBefore = token.balanceOf(address(locker));

        uint256 unlockTimestamp = block.timestamp + MIN_LOCK_DURATION;
        vm.prank(alice);
        locker.lock{value: LOCK_FEE}(address(token), LOCK_AMOUNT, unlockTimestamp);

        assertEq(token.balanceOf(alice), aliceBefore - LOCK_AMOUNT);
        assertEq(token.balanceOf(address(locker)), contractBefore + LOCK_AMOUNT);
    }

    function test_lock_keepsExcessETH() public {
        uint256 excess = 0.01 ether;
        uint256 unlockTimestamp = block.timestamp + MIN_LOCK_DURATION;

        vm.prank(alice);
        locker.lock{value: LOCK_FEE + excess}(address(token), LOCK_AMOUNT, unlockTimestamp);

        assertEq(address(locker).balance, LOCK_FEE + excess);
    }

    function test_lock_revertsOnZeroToken() public {
        vm.prank(alice);
        vm.expectRevert(LPLocker.InvalidToken.selector);
        locker.lock{value: LOCK_FEE}(address(0), LOCK_AMOUNT, block.timestamp + MIN_LOCK_DURATION);
    }

    function test_lock_revertsOnZeroAmount() public {
        vm.prank(alice);
        vm.expectRevert(LPLocker.InvalidAmount.selector);
        locker.lock{value: LOCK_FEE}(address(token), 0, block.timestamp + MIN_LOCK_DURATION);
    }

    function test_lock_revertsOnInsufficientFee() public {
        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(LPLocker.InsufficientFee.selector, LOCK_FEE, LOCK_FEE - 1)
        );
        locker.lock{value: LOCK_FEE - 1}(
            address(token),
            LOCK_AMOUNT,
            block.timestamp + MIN_LOCK_DURATION
        );
    }

    function test_lock_revertsOnShortDuration() public {
        uint256 tooShort = block.timestamp + MIN_LOCK_DURATION - 1;
        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(
                LPLocker.LockDurationTooShort.selector,
                tooShort,
                block.timestamp + MIN_LOCK_DURATION
            )
        );
        locker.lock{value: LOCK_FEE}(address(token), LOCK_AMOUNT, tooShort);
    }

    function test_lock_feeOnTransferToken() public {
        uint256 unlockTimestamp = block.timestamp + MIN_LOCK_DURATION;

        vm.prank(alice);
        uint256 lockId = locker.lock{value: LOCK_FEE}(
            address(feeToken),
            LOCK_AMOUNT,
            unlockTimestamp
        );

        LPLocker.LockInfo memory info = locker.getLock(lockId);
        // 1% fee taken, so received = 99%
        assertEq(info.amount, LOCK_AMOUNT * 99 / 100);
    }

    function test_lock_updatesIndexes() public {
        uint256 unlockTimestamp = block.timestamp + MIN_LOCK_DURATION;

        vm.prank(alice);
        uint256 lockId = locker.lock{value: LOCK_FEE}(address(token), LOCK_AMOUNT, unlockTimestamp);

        uint256[] memory byToken = locker.getLocksForToken(address(token));
        assertEq(byToken.length, 1);
        assertEq(byToken[0], lockId);

        uint256[] memory byOwner = locker.getLocksForOwner(alice);
        assertEq(byOwner.length, 1);
        assertEq(byOwner[0], lockId);
    }

    // =========================================================================
    // unlock() Tests
    // =========================================================================

    function _createLock(address caller, uint256 amount, uint256 unlockTimestamp)
        internal
        returns (uint256 lockId)
    {
        vm.prank(caller);
        lockId = locker.lock{value: LOCK_FEE}(address(token), amount, unlockTimestamp);
    }

    function test_unlock_success() public {
        uint256 unlockTimestamp = block.timestamp + MIN_LOCK_DURATION;
        uint256 lockId = _createLock(alice, LOCK_AMOUNT, unlockTimestamp);

        uint256 aliceBefore = token.balanceOf(alice);

        vm.warp(unlockTimestamp);

        vm.prank(alice);
        locker.unlock(lockId);

        assertEq(token.balanceOf(alice), aliceBefore + LOCK_AMOUNT);

        LPLocker.LockInfo memory info = locker.getLock(lockId);
        assertFalse(info.locked);
        assertEq(info.amount, 0);
    }

    function test_unlock_emitsEvent() public {
        uint256 unlockTimestamp = block.timestamp + MIN_LOCK_DURATION;
        uint256 lockId = _createLock(alice, LOCK_AMOUNT, unlockTimestamp);

        vm.warp(unlockTimestamp);

        vm.expectEmit(true, false, false, false);
        emit LPLocker.Unlock(lockId);

        vm.prank(alice);
        locker.unlock(lockId);
    }

    function test_unlock_preservesHistoricalData() public {
        uint256 unlockTimestamp = block.timestamp + MIN_LOCK_DURATION;
        uint256 lockId = _createLock(alice, LOCK_AMOUNT, unlockTimestamp);

        vm.warp(unlockTimestamp);
        vm.prank(alice);
        locker.unlock(lockId);

        LPLocker.LockInfo memory info = locker.getLock(lockId);
        // owner and token should still be set
        assertEq(info.owner, alice);
        assertEq(info.token, address(token));
        assertEq(info.unlockTimestamp, unlockTimestamp);
        assertFalse(info.locked);
        assertEq(info.amount, 0);
    }

    function test_unlock_revertsOnNonExistentLock() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(LPLocker.LockDoesNotExist.selector, 999));
        locker.unlock(999);
    }

    function test_unlock_revertsOnAlreadyUnlocked() public {
        uint256 unlockTimestamp = block.timestamp + MIN_LOCK_DURATION;
        uint256 lockId = _createLock(alice, LOCK_AMOUNT, unlockTimestamp);

        vm.warp(unlockTimestamp);
        vm.prank(alice);
        locker.unlock(lockId);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(LPLocker.LockAlreadyUnlocked.selector, lockId));
        locker.unlock(lockId);
    }

    function test_unlock_revertsOnNotOwner() public {
        uint256 unlockTimestamp = block.timestamp + MIN_LOCK_DURATION;
        uint256 lockId = _createLock(alice, LOCK_AMOUNT, unlockTimestamp);

        vm.warp(unlockTimestamp);
        vm.prank(bob);
        vm.expectRevert(
            abi.encodeWithSelector(LPLocker.NotLockOwner.selector, lockId, bob)
        );
        locker.unlock(lockId);
    }

    function test_unlock_revertsBeforeTimestamp() public {
        uint256 unlockTimestamp = block.timestamp + MIN_LOCK_DURATION;
        uint256 lockId = _createLock(alice, LOCK_AMOUNT, unlockTimestamp);

        vm.warp(unlockTimestamp - 1);
        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(LPLocker.LockNotExpired.selector, lockId, unlockTimestamp)
        );
        locker.unlock(lockId);
    }

    // =========================================================================
    // extendLock() Tests
    // =========================================================================

    function test_extendLock_success() public {
        uint256 unlockTimestamp = block.timestamp + MIN_LOCK_DURATION;
        uint256 lockId = _createLock(alice, LOCK_AMOUNT, unlockTimestamp);

        uint256 newTimestamp = unlockTimestamp + 1 days;

        vm.expectEmit(true, false, false, true);
        emit LPLocker.Extend(lockId, newTimestamp);

        vm.prank(alice);
        locker.extendLock{value: EXTENSION_FEE}(lockId, newTimestamp);

        LPLocker.LockInfo memory info = locker.getLock(lockId);
        assertEq(info.unlockTimestamp, newTimestamp);
    }

    function test_extendLock_revertsOnNonExistentLock() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(LPLocker.LockDoesNotExist.selector, 999));
        locker.extendLock{value: EXTENSION_FEE}(999, block.timestamp + MIN_LOCK_DURATION + 1 days);
    }

    function test_extendLock_revertsOnAlreadyUnlocked() public {
        uint256 unlockTimestamp = block.timestamp + MIN_LOCK_DURATION;
        uint256 lockId = _createLock(alice, LOCK_AMOUNT, unlockTimestamp);

        vm.warp(unlockTimestamp);
        vm.prank(alice);
        locker.unlock(lockId);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(LPLocker.LockAlreadyUnlocked.selector, lockId));
        locker.extendLock{value: EXTENSION_FEE}(lockId, unlockTimestamp + 1 days);
    }

    function test_extendLock_revertsOnNotOwner() public {
        uint256 unlockTimestamp = block.timestamp + MIN_LOCK_DURATION;
        uint256 lockId = _createLock(alice, LOCK_AMOUNT, unlockTimestamp);

        vm.prank(bob);
        vm.expectRevert(
            abi.encodeWithSelector(LPLocker.NotLockOwner.selector, lockId, bob)
        );
        locker.extendLock{value: EXTENSION_FEE}(lockId, unlockTimestamp + 1 days);
    }

    function test_extendLock_revertsOnInsufficientFee() public {
        uint256 unlockTimestamp = block.timestamp + MIN_LOCK_DURATION;
        uint256 lockId = _createLock(alice, LOCK_AMOUNT, unlockTimestamp);

        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(
                LPLocker.InsufficientFee.selector,
                EXTENSION_FEE,
                EXTENSION_FEE - 1
            )
        );
        locker.extendLock{value: EXTENSION_FEE - 1}(lockId, unlockTimestamp + 1 days);
    }

    function test_extendLock_revertsOnTimestampNotLater() public {
        uint256 unlockTimestamp = block.timestamp + MIN_LOCK_DURATION;
        uint256 lockId = _createLock(alice, LOCK_AMOUNT, unlockTimestamp);

        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(
                LPLocker.NewUnlockTimestampNotLater.selector,
                lockId,
                unlockTimestamp,
                unlockTimestamp
            )
        );
        locker.extendLock{value: EXTENSION_FEE}(lockId, unlockTimestamp);
    }

    // =========================================================================
    // withdrawFees() Tests
    // =========================================================================

    function test_withdrawFees_success() public {
        uint256 unlockTimestamp = block.timestamp + MIN_LOCK_DURATION;

        vm.prank(alice);
        locker.lock{value: LOCK_FEE}(address(token), LOCK_AMOUNT, unlockTimestamp);

        uint256 recipientBefore = feeRecipient.balance;

        vm.expectEmit(true, false, false, true);
        emit LPLocker.FeesWithdrawn(feeRecipient, LOCK_FEE);

        vm.prank(feeRecipient);
        locker.withdrawFees();

        assertEq(feeRecipient.balance, recipientBefore + LOCK_FEE);
        assertEq(address(locker).balance, 0);
    }

    function test_withdrawFees_revertsOnNotFeeRecipient() public {
        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(LPLocker.NotFeeRecipient.selector, alice)
        );
        locker.withdrawFees();
    }

    function test_withdrawFees_accumulatesFromMultipleLocks() public {
        uint256 unlockTimestamp = block.timestamp + MIN_LOCK_DURATION;

        vm.prank(alice);
        locker.lock{value: LOCK_FEE}(address(token), 100e18, unlockTimestamp);

        vm.prank(bob);
        locker.lock{value: LOCK_FEE}(address(token), 100e18, unlockTimestamp);

        assertEq(address(locker).balance, LOCK_FEE * 2);

        uint256 recipientBefore = feeRecipient.balance;

        vm.prank(feeRecipient);
        locker.withdrawFees();

        assertEq(feeRecipient.balance, recipientBefore + LOCK_FEE * 2);
    }

    // =========================================================================
    // View Function Tests
    // =========================================================================

    function test_getLock_nonExistentReturnsZeroed() public view {
        LPLocker.LockInfo memory info = locker.getLock(9999);
        assertEq(info.token, address(0));
        assertEq(info.owner, address(0));
        assertEq(info.amount, 0);
        assertEq(info.unlockTimestamp, 0);
        assertFalse(info.locked);
    }

    function test_getLocksForToken_empty() public view {
        uint256[] memory locks = locker.getLocksForToken(address(token));
        assertEq(locks.length, 0);
    }

    function test_getLocksForOwner_empty() public view {
        uint256[] memory locks = locker.getLocksForOwner(alice);
        assertEq(locks.length, 0);
    }

    function test_getLocksForToken_multipleLocks() public {
        uint256 unlockTimestamp = block.timestamp + MIN_LOCK_DURATION;

        vm.prank(alice);
        locker.lock{value: LOCK_FEE}(address(token), 100e18, unlockTimestamp);

        vm.prank(bob);
        locker.lock{value: LOCK_FEE}(address(token), 200e18, unlockTimestamp);

        uint256[] memory locks = locker.getLocksForToken(address(token));
        assertEq(locks.length, 2);
        assertEq(locks[0], 1);
        assertEq(locks[1], 2);
    }

    function test_getLocksForOwner_multipleLocks() public {
        uint256 unlockTimestamp = block.timestamp + MIN_LOCK_DURATION;

        vm.prank(alice);
        locker.lock{value: LOCK_FEE}(address(token), 100e18, unlockTimestamp);

        vm.prank(alice);
        locker.lock{value: LOCK_FEE}(address(token), 200e18, unlockTimestamp);

        uint256[] memory locks = locker.getLocksForOwner(alice);
        assertEq(locks.length, 2);
        assertEq(locks[0], 1);
        assertEq(locks[1], 2);
    }

    // =========================================================================
    // Fuzz Tests
    // =========================================================================

    function testFuzz_lock_successWithValidParams(
        uint128 amount,
        uint128 extraDuration
    ) public {
        vm.assume(amount > 0);
        vm.assume(uint256(extraDuration) + MIN_LOCK_DURATION < type(uint256).max - block.timestamp);

        uint256 unlockTimestamp = block.timestamp + MIN_LOCK_DURATION + extraDuration;
        token.mint(alice, amount);

        vm.prank(alice);
        uint256 lockId = locker.lock{value: LOCK_FEE}(address(token), amount, unlockTimestamp);

        LPLocker.LockInfo memory info = locker.getLock(lockId);
        assertEq(info.amount, amount);
        assertEq(info.unlockTimestamp, unlockTimestamp);
        assertTrue(info.locked);
    }

    function testFuzz_unlock_onlyAfterTimestamp(uint32 warpTime) public {
        uint256 unlockTimestamp = block.timestamp + MIN_LOCK_DURATION;
        uint256 lockId = _createLock(alice, LOCK_AMOUNT, unlockTimestamp);

        uint256 warpTo = block.timestamp + warpTime;
        vm.warp(warpTo);

        if (warpTo >= unlockTimestamp) {
            vm.prank(alice);
            locker.unlock(lockId);
            assertFalse(locker.getLock(lockId).locked);
        } else {
            vm.prank(alice);
            vm.expectRevert(
                abi.encodeWithSelector(LPLocker.LockNotExpired.selector, lockId, unlockTimestamp)
            );
            locker.unlock(lockId);
        }
    }
}
