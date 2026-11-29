// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;
import "../../contracts/Test/WeatherChallengeGuard.sol";
contract WeatherChallengeGuardTest {
    function testFuzzIdentityBypass(address a, address b, bytes32 id, bytes32 station) public {
        if(a == address(0) || b == address(0) || a == b || id == bytes32(0) || station == bytes32(0)) return;
        WeatherChallengeGuard g = new WeatherChallengeGuard();
        g.register(a,id); g.register(b,id); g.approveStation(station,true);
        g.acceptChallenge(a,station,bytes32(uint256(1)));
        try g.acceptChallenge(b,station,bytes32(uint256(2))) { revert("identity bypass"); } catch {}
        try g.acceptChallenge(a,station,bytes32(uint256(3))) { revert("wallet bypass"); } catch {}
        g.approveStation(station,false); g.approveStation(station,true);
        try g.acceptChallenge(a,station,bytes32(uint256(4))) { revert("reset bypass"); } catch {}
        bytes32 other = bytes32(uint256(station)^1);
        if(other != bytes32(0)) { g.approveStation(other,true); g.acceptChallenge(b,other,bytes32(uint256(1))); }
    }
    function testMissingEvidence() public {
        WeatherChallengeGuard g = new WeatherChallengeGuard();
        g.register(address(1),bytes32(uint256(1))); g.approveStation(bytes32(uint256(1)),true);
        try g.acceptChallenge(address(1),bytes32(uint256(1)),bytes32(0)) { revert("missing evidence"); } catch {}
    }
}
