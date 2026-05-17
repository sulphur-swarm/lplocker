// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

interface ILPLocker {
    function unlock(uint256 lockId) external;
}

/// @dev A malicious contract that attempts to re-enter unlock() during the ETH receive callback.
contract MaliciousReentrant {
    ILPLocker public locker;
    uint256 public targetLockId;
    uint256 public attackCount;
    bool public attackEnabled;

    constructor(address _locker) {
        locker = ILPLocker(_locker);
    }

    function setTarget(uint256 lockId) external {
        targetLockId = lockId;
    }

    function enableAttack() external {
        attackEnabled = true;
    }

    function initiateUnlock(uint256 lockId) external {
        locker.unlock(lockId);
    }

    receive() external payable {
        if (attackEnabled && attackCount < 3) {
            attackCount++;
            locker.unlock(targetLockId); // attempt reentry
        }
    }
}
