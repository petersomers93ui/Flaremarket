// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;
import "../../contracts/Test/CommunityEducationAccounting.sol";
contract CommunityEducationTest {
    function testAllocation() public {
        CommunityEducationAccounting a = new CommunityEducationAccounting();
        a.recordSettlement(bytes32(uint256(1)), address(this), 10000, 200);
        require(a.creatorCredits(address(this)) == 50);
        require(a.lifetimeEducationCredits() == 150);
        require(a.lifetimeFees() == 200);
        try a.recordSettlement(bytes32(uint256(1)), address(this), 10000, 200) { revert("duplicate accepted"); } catch {}
    }
    function testInsufficientBudget() public {
        CommunityEducationAccounting a = new CommunityEducationAccounting();
        try a.recordSettlement(bytes32(uint256(1)), address(this), 10000, 199) { revert("budget accepted"); } catch {}
        require(!a.settled(bytes32(uint256(1))));
        require(a.lifetimeFees() == 0);
    }
    function testFuzzAllocation(uint128 volume) public {
        if (volume == 0) return;
        CommunityEducationAccounting a = new CommunityEducationAccounting();
        a.recordSettlement(bytes32(uint256(1)), address(this), volume, volume);
        require(a.lifetimeEducationCredits() == uint256(volume)*150/10000);
        require(a.lifetimeCreatorCredits() == uint256(volume)*50/10000);
        require(a.lifetimeFees() == a.lifetimeEducationCredits()+a.lifetimeCreatorCredits());
    }
}
