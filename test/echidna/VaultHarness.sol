// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;
import "../../contracts/Test/WeatherVaultAccounting.sol";
contract VaultHarness {
    WeatherVaultAccounting public immutable vault = new WeatherVaultAccounting(1000000);
    WeatherVaultAccounting public immutable isolated = new WeatherVaultAccounting(1000000);
    bool private bad;
    function accept(uint8 id,uint128 amount) external {
        try vault.accept(bytes32(uint256(id)),amount) {} catch {}
    }
    function settle(uint8 id,uint128 payout) external {
        bytes32 key=bytes32(uint256(id));
        (uint256 liability,bool settled)=vault.positions(key);
        try vault.settle(key,payout) {
            if(settled || liability==0 || payout>liability) bad=true;
        } catch {}
    }
    function withdraw(uint128 amount) external {
        uint256 available=vault.available();
        try vault.withdraw(amount) { if(amount>available) bad=true; } catch {}
    }
    function fund(uint128 amount) external { vault.fund(amount); }
    function echidna_accounting() external view returns(bool) { return vault.invariantHolds(); }
    function echidna_controls() external view returns(bool) { return !bad; }
    function echidna_isolation() external view returns(bool) { return isolated.capital()==1000000 && isolated.locked()==0; }
}
