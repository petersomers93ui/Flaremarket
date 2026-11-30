// SPDX-License-Identifier: LGPL-3.0
pragma solidity ^0.8.26;
import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";

/// @notice Prototype only. XP and consent authorization remain off-chain.
contract EducationalCollectible is ERC721, AccessControl, Pausable {
    bytes32 public constant MINTER_ROLE = keccak256("MINTER_ROLE");
    bytes32 public constant MARKET_ROLE = keccak256("MARKET_ROLE");
    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");
    mapping(uint256 => uint8) public tier;
    mapping(bytes32 => bool) public usedOperation;
    error InvalidOperation();
    error RestrictedTransfer();

    constructor(address admin) ERC721("FlareWeather Education", "FWED") {
        if (admin == address(0)) revert InvalidOperation();
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(PAUSER_ROLE, admin);
        _pause();
    }
    function pause() external onlyRole(PAUSER_ROLE) { _pause(); }
    function unpause() external onlyRole(PAUSER_ROLE) { _unpause(); }
    function mint(address to, uint256 id, uint8 level, bytes32 operation)
        external onlyRole(MINTER_ROLE) whenNotPaused {
        if (to == address(0) || level < 1 || level > 3) revert InvalidOperation();
        _consume(operation);
        tier[id] = level;
        _mint(to,id);
    }
    function marketplaceTransfer(address from, address to, uint256 id, bytes32 operation)
        external onlyRole(MARKET_ROLE) whenNotPaused {
        if (to == address(0) || from == to || ownerOf(id) != from) revert InvalidOperation();
        _consume(operation);
        _transfer(from,to,id);
    }
    function _consume(bytes32 operation) private {
        if (operation == bytes32(0) || usedOperation[operation]) revert InvalidOperation();
        usedOperation[operation] = true;
    }
    function transferFrom(address,address,uint256) public pure override { revert RestrictedTransfer(); }
    function approve(address,uint256) public pure override { revert RestrictedTransfer(); }
    function setApprovalForAll(address,bool) public pure override { revert RestrictedTransfer(); }
    function supportsInterface(bytes4 interfaceId) public view override(ERC721,AccessControl) returns(bool) {
        return super.supportsInterface(interfaceId);
    }
}
