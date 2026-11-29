// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IERC1155Receiver} from "@openzeppelin/contracts/token/ERC1155/IERC1155Receiver.sol";
contract CallbackCollateral is ERC20 {
    address public target;
    bytes public payload;
    bool public armed;
    bool public attempted;
    bool public succeeded;
    constructor() ERC20("Test callback collateral","TEST") {}
    function mint(address to,uint256 amount) external { _mint(to,amount); }
    function arm(address t,bytes calldata p) external { target=t; payload=p; armed=true; attempted=false; succeeded=false; }
    function _update(address from,address to,uint256 amount) internal override {
        super._update(from,to,amount);
        if(armed && from==target) {
            armed=false; attempted=true;
            (succeeded,)=target.call(payload);
        }
    }
}
contract CallbackReceiver is IERC1155Receiver {
    address public target;
    bytes public payload;
    bool public attempted;
    bool public succeeded;
    function arm(address t,bytes calldata p) external { target=t; payload=p; attempted=false; succeeded=false; }
    function execute(address t,bytes calldata p) external { (bool ok,)=t.call(p); require(ok,"outer call failed"); }
    function callback() private {
        if(target!=address(0) && !attempted) { attempted=true; (succeeded,)=target.call(payload); }
    }
    function onERC1155Received(address,address,uint256,uint256,bytes calldata) external returns(bytes4) { callback(); return this.onERC1155Received.selector; }
    function onERC1155BatchReceived(address,address,uint256[] calldata,uint256[] calldata,bytes calldata) external returns(bytes4) { callback(); return this.onERC1155BatchReceived.selector; }
    function supportsInterface(bytes4 id) external pure returns(bool) { return id==type(IERC1155Receiver).interfaceId || id==0x01ffc9a7; }
}
