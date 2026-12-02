// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC1155/utils/ERC1155Holder.sol";
contract AdversarialCollateral is ERC20 {
    bool public shortTransfer;
    address public blockedSender;
    address public trigger;
    address public target;
    bytes public payload;
    bool public attempted;
    bool public succeeded;
    bytes public callbackResult;
    constructor() ERC20("Adversarial test", "AT") {}
    function mint(address to, uint256 amount) external { _mint(to, amount); }
    function configure(bool short_, address blocked_) external { shortTransfer = short_; blockedSender = blocked_; }
    function arm(address from, address to, bytes calldata data) external { trigger = from; target = to; payload = data; attempted = false; succeeded = false; delete callbackResult; }
    function _update(address from, address to, uint256 amount) internal override {
        require(from == address(0) || from != blockedSender, "blocked transfer");
        if (shortTransfer && from != address(0) && to != address(0) && amount > 0) {
            super._update(from, to, amount - 1);
            super._update(from, address(0), 1);
        } else { super._update(from, to, amount); }
        if (target != address(0) && from == trigger) {
            address t = target; target = address(0); attempted = true;
            (succeeded, callbackResult) = t.call(payload);
        }
    }
}
contract AdversarialReceiver is ERC1155Holder {
    address public target;
    bytes public payload;
    bool public reject;
    bool public attempted;
    bool public succeeded;
    function arm(address t, bytes calldata p, bool r) external { target = t; payload = p; reject = r; attempted = false; succeeded = false; }
    function execute(address t, bytes calldata p) external { (bool ok,) = t.call(p); require(ok, "execution failed"); }
    function onERC1155Received(address, address, uint256, uint256, bytes memory) public override returns (bytes4) {
        require(!reject, "receiver rejected");
        if (target != address(0)) { address t = target; target = address(0); attempted = true; (succeeded,) = t.call(payload); }
        return this.onERC1155Received.selector;
    }
}
