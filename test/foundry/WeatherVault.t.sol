// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;
import "../../contracts/Test/WeatherVaultAccounting.sol";
contract WeatherVaultTest {
    function testFuzzVault(uint128 seed, uint128 raw, uint128 payoutRaw) public {
        uint256 s = uint256(seed)+1;
        if (s > type(uint128).max) s = type(uint128).max;
        WeatherVaultAccounting v = new WeatherVaultAccounting(s);
        WeatherVaultAccounting other = new WeatherVaultAccounting(s);
        uint256 a = v.available();
        if (a == 0) return;
        uint256 liability = 1 + uint256(raw)%a;
        bytes32 id = keccak256("position");
        v.accept(id,liability);
        try v.withdraw(v.available()+1) { revert("reserve bypass"); } catch {}
        try v.accept(id,1) { revert("duplicate accepted"); } catch {}
        uint256 payout = uint256(payoutRaw)%(liability+1);
        v.settle(id,payout);
        try v.settle(id,payout) { revert("duplicate settlement"); } catch {}
        require(v.invariantHolds() && other.capital()==s && other.locked()==0,"accounting");
    }
    function testUnauthorized() public {
        WeatherVaultAccounting v = new WeatherVaultAccounting(10000);
        VaultOutsider o = new VaultOutsider();
        require(!o.attack(v),"unauthorized withdrawal");
    }
}
contract VaultOutsider {
    function attack(WeatherVaultAccounting v) external returns(bool) {
        (bool ok,) = address(v).call(abi.encodeCall(v.withdraw,(1)));
        return ok;
    }
}
