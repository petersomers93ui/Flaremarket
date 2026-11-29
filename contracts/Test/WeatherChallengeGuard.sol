// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

/// @notice Research prototype. Registrar must verify identities and evidence off-chain.
contract WeatherChallengeGuard {
    address public immutable registrar;
    mapping(address => bytes32) public identity;
    mapping(bytes32 => bool) public stationApproved;
    mapping(address => mapping(bytes32 => bool)) public walletUsed;
    mapping(bytes32 => mapping(bytes32 => bool)) public identityUsed;
    event ChallengeAccepted(address indexed wallet, bytes32 indexed station, bytes32 evidence);
    modifier onlyRegistrar() { require(msg.sender == registrar, "registrar"); _; }
    constructor() { registrar = msg.sender; }
    function register(address wallet, bytes32 account) external onlyRegistrar {
        require(wallet != address(0) && account != bytes32(0) && identity[wallet] == bytes32(0), "identity");
        identity[wallet] = account;
    }
    function approveStation(bytes32 station, bool approved) external onlyRegistrar {
        require(station != bytes32(0), "station");
        stationApproved[station] = approved;
    }
    // Registrar validates exact disputed reading, nearby collection point, time and provenance.
    // Evidence digest is a commitment, not proof of authenticity.
    function acceptChallenge(address wallet, bytes32 station, bytes32 evidence) external onlyRegistrar {
        bytes32 account = identity[wallet];
        require(account != bytes32(0) && stationApproved[station] && evidence != bytes32(0), "eligibility");
        require(!walletUsed[wallet][station] && !identityUsed[account][station], "duplicate");
        walletUsed[wallet][station] = true;
        identityUsed[account][station] = true;
        emit ChallengeAccepted(wallet, station, evidence);
    }
}
