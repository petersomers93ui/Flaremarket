// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
contract CallbackCollateral is ERC20 {
    address public target;
    bytes public payload;
    bool public armed;
    bool public attempted;
    bool public callbackSucceeded;
    constructor() ERC20("Test callback collateral", "TEST") {}
    function mint(address to, uint256 amount) external { _mint(to, amount); }
    function arm(address t, bytes calldata p) external {
        target = t; payload = p; armed = true; attempted = false; callbackSucceeded = false;
    }
    function _update(address from, address to, uint256 amount) internal override {
        super._update(from, to, amount);
        if (armed && from == target) {
            armed = false;
            attempted = true;
            (callbackSucceeded,) = target.call(payload);
        }
    }
}
