// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Script, console} from "forge-std/Script.sol";
import {LPLocker} from "../src/LPLocker.sol";

contract DeployBaseMainnet is Script {
    error WrongChain(uint256 chainId);
    error InvalidDeployer();

    function run() external returns (LPLocker locker) {
        if (block.chainid != 8453) revert WrongChain(block.chainid);
        address feeRecipient = vm.envAddress("FEE_RECIPIENT");
        address deployer = vm.envAddress("DEPLOYER_ADDRESS");
        if (deployer == address(0)) revert InvalidDeployer();

        // Simulation needs only public addresses. For broadcast, the CLI must
        // supply an approved external signer that controls this exact address.
        vm.startBroadcast(deployer);

        locker = new LPLocker(feeRecipient);

        vm.stopBroadcast();

        console.log("LPLocker deployed to Base Mainnet at:", address(locker));
        console.log("Fee recipient:", feeRecipient);
        console.log("Lock fee (hardcoded): 0.005 ether");
        console.log("Extension fee (hardcoded): 0.0025 ether");
    }
}
