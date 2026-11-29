// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

/// @notice Research-only virtual accounting. No deposits, tokens or real funds.
contract WeatherVaultAccounting {
    address public immutable operator;
    uint256 public constant RESERVE_BPS = 5750;
    uint256 public immutable initialCapital;
    uint256 public capital;
    uint256 public locked;
    uint256 public paid;
    uint256 public withdrawn;
    uint256 public funded;
    struct Position { uint256 liability; bool settled; }
    mapping(bytes32 => Position) public positions;
    modifier onlyOperator() { require(msg.sender == operator, "operator"); _; }
    constructor(uint256 seed) {
        require(seed > 0 && seed <= type(uint128).max, "seed");
        operator = msg.sender; initialCapital = seed; capital = seed; funded = seed;
    }
    function reserve() public view returns (uint256) {
        return (initialCapital * RESERVE_BPS + 9999) / 10000;
    }
    function available() public view returns (uint256) {
        return capital - locked - reserve();
    }
    function fund(uint128 amount) external onlyOperator {
        capital += amount; funded += amount;
    }
    function accept(bytes32 id, uint256 liability) external onlyOperator {
        require(liability > 0 && positions[id].liability == 0, "position");
        require(liability <= available(), "reserve");
        positions[id] = Position(liability,false); locked += liability;
    }
    function settle(bytes32 id, uint256 payout) external onlyOperator {
        Position storage p = positions[id];
        require(p.liability > 0 && !p.settled && payout <= p.liability, "settlement");
        p.settled = true; locked -= p.liability; capital -= payout; paid += payout;
    }
    function withdraw(uint256 amount) external onlyOperator {
        require(amount <= available(), "reserve");
        capital -= amount; withdrawn += amount;
    }
    function invariantHolds() external view returns (bool) {
        return capital >= locked + reserve() && capital + paid + withdrawn == funded;
    }
}
