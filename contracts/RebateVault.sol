// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract RebateVault {
    struct Rebate {
        address token;
        uint256 amount;
        bool claimed;
    }

    mapping(bytes32 => mapping(address => Rebate)) public rebates;

    event RebateRecorded(bytes32 indexed txHash, address indexed user, address token, uint256 amount);
    event RebateClaimed(bytes32 indexed txHash, address indexed user, address token, uint256 amount);

    function recordRebate(bytes32 txHash, address user, address token, uint256 amount) external payable {
        require(user != address(0), "invalid user");
        Rebate storage r = rebates[txHash][user];
        require(r.amount == 0 && !r.claimed, "already recorded");

        if (token == address(0)) {
            require(msg.value == amount, "eth mismatch");
            r.token = address(0);
            r.amount = amount;
        } else {
            r.token = token;
            r.amount = amount;
            // token transferFrom(msg.sender -> this)
            (bool ok, bytes memory data) = token.call(abi.encodeWithSignature("transferFrom(address,address,uint256)", msg.sender, address(this), amount));
            require(ok && (data.length == 0 || abi.decode(data, (bool))), "token transfer failed");
        }
        emit RebateRecorded(txHash, user, token, amount);
    }

    function claimRebate(bytes32 txHash) external {
        Rebate storage r = rebates[txHash][msg.sender];
        require(r.amount > 0 && !r.claimed, "nothing to claim");
        uint256 amt = r.amount;
        address token = r.token;
        r.claimed = true;

        if (token == address(0)) {
            (bool sent, ) = msg.sender.call{value: amt}("");
            require(sent, "eth send failed");
        } else {
            (bool ok, ) = token.call(abi.encodeWithSignature("transfer(address,uint256)", msg.sender, amt));
            require(ok, "token send failed");
        }
        emit RebateClaimed(txHash, msg.sender, token, amt);
    }

    receive() external payable {}
}
