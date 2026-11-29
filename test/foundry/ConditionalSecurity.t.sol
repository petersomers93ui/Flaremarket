// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;
import "../echidna/EchidnaHarness.sol";
contract ConditionalSecurityTest {
    function testFuzzSettlement(uint256 amount, bool outcome) public {
        EchidnaHarness h = new EchidnaHarness();
        h.split(amount);
        h.settle(outcome);
        h.settle(!outcome);
        h.redeem();
        require(h.coin().balanceOf(address(h)) == h.initialSupply(), "incorrect payout");
        h.redeem();
        require(h.coin().balanceOf(address(h)) == h.initialSupply(), "duplicate payout");
        require(h.echidna_collateral_conserved() && h.echidna_no_double_settlement(), "invariant");
    }
}
