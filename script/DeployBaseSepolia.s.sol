// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Script, console} from "forge-std/Script.sol";
import {LPLocker} from "../src/LPLocker.sol";

contract DeployBaseSepolia is Script {
    function run() external returns (LPLocker locker) {
        address feeRecipient = vm.envAddress("FEE_RECIPIENT");
        uint256 deployerPrivateKey = vm.envUint("PRIVATE_KEY");

        vm.startBroadcast(deployerPrivateKey);

        locker = new LPLocker(feeRecipient);

        vm.stopBroadcast();

        console.log("LPLocker deployed to Base Sepolia at:", address(locker));
        console.log("Fee recipient:", feeRecipient);
        console.log("Lock fee (hardcoded): 0.005 ether");
        console.log("Extension fee (hardcoded): 0.0025 ether");
    }
}
