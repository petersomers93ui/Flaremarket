// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;
import "../../contracts/ConditionalTokens/ConditionalTokens.sol";
import "../../contracts/Test/MockCoin.sol";
import "@openzeppelin/contracts/token/ERC1155/utils/ERC1155Holder.sol";

contract EchidnaHarness is ERC1155Holder {
    ConditionalTokens public immutable tokens;
    MockCoin public immutable coin;
    bytes32 public immutable condition;
    uint256 public immutable initialSupply;
    bool private resolved;
    bool private duplicateAccepted;
    uint256 private firstDenominator;
    bytes32 private constant QUESTION = keccak256("security-test");
    constructor() {
        tokens = new ConditionalTokens(address(this));
        coin = new MockCoin();
        initialSupply = coin.balanceOf(address(this));
        tokens.setOracle(address(this), true);
        tokens.setMarketMaker(address(this), true);
        tokens.prepareCondition(address(this), QUESTION, 2);
        condition = tokens.getConditionId(address(this), QUESTION, 2);
        coin.approve(address(tokens), type(uint256).max);
    }
    function partition() internal pure returns (uint256[] memory p) {
        p = new uint256[](2); p[0]=1; p[1]=2;
    }
    function split(uint256 raw) public {
        uint256 amount = raw % (coin.balanceOf(address(this))+1);
        tokens.splitPosition(coin, bytes32(0), condition, partition(), amount);
    }
    function settle(bool yes) public {
        uint256[] memory p = new uint256[](2); p[yes ? 0 : 1]=1;
        if (!resolved) {
            tokens.reportPayouts(QUESTION,p);
            resolved=true;
            firstDenominator=tokens.payoutDenominator(condition);
        } else {
            try tokens.reportPayouts(QUESTION,p) { duplicateAccepted=true; } catch {}
        }
    }
    function redeem() public {
        if (resolved) tokens.redeemPositions(coin,bytes32(0),condition,partition());
    }
    function echidna_collateral_conserved() public view returns (bool) {
        return coin.balanceOf(address(this))+coin.balanceOf(address(tokens)) == initialSupply;
    }
    function echidna_no_double_settlement() public view returns (bool) {
        return !duplicateAccepted && tokens.payoutDenominator(condition)==firstDenominator;
    }
    function echidna_no_excess_payout() public view returns (bool) {
        return coin.balanceOf(address(this)) <= initialSupply;
    }
}
