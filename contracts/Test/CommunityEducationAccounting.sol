// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
/// @notice Virtual accounting prototype only. No custody or token transfers.
contract CommunityEducationAccounting {
    address public immutable operator;
    uint256 public constant CREATOR_BPS = 50;
    uint256 public constant EDUCATION_BPS = 150;
    mapping(bytes32 => bool) public settled;
    mapping(address => uint256) public creatorCredits;
    uint256 public lifetimeEducationCredits;
    uint256 public lifetimeCreatorCredits;
    uint256 public lifetimeFees;
    event Recorded(bytes32 indexed market, address indexed creator, uint256 volume, uint256 creatorFee, uint256 educationFee);
    constructor() { operator = msg.sender; }
    function recordSettlement(bytes32 market, address creator, uint256 volume, uint256 availableFeeBudget) external {
        require(msg.sender == operator, "operator");
        require(market != bytes32(0) && creator != address(0) && volume > 0, "invalid");
        require(!settled[market], "duplicate");
        // Round down in smallest accounting units, without multiplication overflow.
        uint256 c = Math.mulDiv(volume, CREATOR_BPS, 10000);
        uint256 e = Math.mulDiv(volume, EDUCATION_BPS, 10000);
        require(c + e <= availableFeeBudget, "fee budget");
        settled[market] = true;
        creatorCredits[creator] += c;
        lifetimeCreatorCredits += c;
        lifetimeEducationCredits += e;
        lifetimeFees += c + e;
        emit Recorded(market, creator, volume, c, e);
    }
}
