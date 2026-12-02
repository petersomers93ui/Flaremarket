const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("Market initialization address validation", function () {
  async function fixture() {
    const [owner, treasury, eoa] = await ethers.getSigners();
    const zero = ethers.constants.AddressZero;
    const ct = await (await ethers.getContractFactory("ConditionalTokens")).deploy(zero);
    const token = await (await ethers.getContractFactory("AdversarialCollateral")).deploy();
    const market = await (await ethers.getContractFactory("FixedProductMarketMaker")).deploy();
    await ct.setOracle(owner.address, true);
    const q = ethers.utils.id("address validation");
    await ct.prepareCondition(owner.address, q, 2);
    const condition = await ct.getConditionId(owner.address, q, 2);
    const end = (await ethers.provider.getBlock("latest")).timestamp + 86400;
    const args = [ct.address, token.address, [condition], ethers.utils.parseEther("0.01"), 100, treasury.address, 100, end, 10, owner.address];
    return { owner, treasury, eoa, zero, ct, market, args };
  }
  for (const [label, index, replacement, error] of [
    ["zero creator", 9, "zero", "InvalidCreator"],
    ["zero treasury with fees enabled", 5, "zero", "InvalidTreasury"],
    ["zero collateral", 1, "zero", "InvalidCollateralContract"],
    ["EOA collateral", 1, "eoa", "InvalidCollateralContract"],
    ["zero conditional tokens", 0, "zero", "InvalidConditionalTokensContract"],
    ["EOA conditional tokens", 0, "eoa", "InvalidConditionalTokensContract"]
  ]) {
    it("rejects " + label + " and permits a valid retry", async function () {
      const f = await fixture();
      const invalid = [...f.args];
      invalid[index] = replacement === "zero" ? f.zero : f.eoa.address;
      await expect(f.market.initializeBase(...invalid)).to.be.revertedWithCustomError(f.market, error);
      await f.market.initializeBase(...f.args);
      expect(await f.market.creator()).to.equal(f.owner.address);
    });
  }
  it("allows zero treasury when treasury share is disabled", async function () {
    const f = await fixture();
    f.args[4] = 0;
    f.args[5] = f.zero;
    await f.market.initializeBase(...f.args);
    expect(await f.market.treasury()).to.equal(f.zero);
    expect(await f.market.treasuryPercent()).to.equal(0);
  });
  it("preserves zero factory bootstrap and owner-controlled disable", async function () {
    const f = await fixture();
    expect(await f.ct.factory()).to.equal(f.zero);
    await f.ct.setFactory(f.owner.address);
    expect(await f.ct.factory()).to.equal(f.owner.address);
    await f.ct.setFactory(f.zero);
    expect(await f.ct.factory()).to.equal(f.zero);
  });
});
