const { expect } = require("chai");
const { ethers } = require("hardhat");
describe("Cross-market collateral callback isolation", function () {
  it("allows independent fee settlement without duplicate payouts or changing the other market quote", async function () {
    const [owner, oracle, lp, trader, treasury] = await ethers.getSigners();
    const factory = await (await ethers.getContractFactory("FlareWeatherMarketFactory")).deploy();
    const ct = await (await ethers.getContractFactory("ConditionalTokens")).deploy(factory.address);
    const token = await (await ethers.getContractFactory("AdversarialCollateral")).deploy();
    const amount = ethers.utils.parseEther("100"), stake = ethers.utils.parseEther("5");
    await ct.setOracle(oracle.address, true);
    async function market(label) {
      const q = ethers.utils.id(label);
      await ct.connect(oracle).prepareCondition(oracle.address, q, 2);
      const condition = await ct.getConditionId(oracle.address, q, 2);
      const salt = ethers.utils.id(label + " salt");
      const addr = await factory.predictFixedProductMarketMakerAddress(salt);
      const end = (await ethers.provider.getBlock("latest")).timestamp + 86400;
      await factory.createFixedProductMarketMaker(ct.address, token.address, [condition], ethers.utils.parseEther("0.01"), 0, treasury.address, amount, end, 10, salt);
      const m = await ethers.getContractAt("FixedProductMarketMaker", addr);
      await m.finalizeSetup();
      await token.mint(lp.address, amount);
      await token.connect(lp).approve(addr, amount);
      await m.connect(lp).addFunding(amount, []);
      await token.mint(trader.address, stake);
      await token.connect(trader).approve(addr, stake);
      return m;
    }
    const a = await market("cross market A"), b = await market("cross market B");
    await b.connect(trader).buy(stake, 0, 0);
    const due = await b.feesWithdrawableBy(lp.address);
    expect(due).to.be.gt(0);
    const quote = await b.calcBuyAmount(stake, 0);
    const before = await token.balanceOf(lp.address);
    const supply = await token.totalSupply();
    const backing = await token.balanceOf(ct.address);
    await token.arm(trader.address, b.address, b.interface.encodeFunctionData("withdrawFees", [lp.address]));
    await a.connect(trader).buy(stake, 0, 0);
    expect(await token.attempted()).to.equal(true);
    expect(await token.succeeded()).to.equal(true);
    expect((await token.balanceOf(lp.address)).sub(before)).to.equal(due);
    expect(await b.feesWithdrawableBy(lp.address)).to.equal(0);
    await b.withdrawFees(lp.address);
    expect((await token.balanceOf(lp.address)).sub(before)).to.equal(due);
    expect(await b.calcBuyAmount(stake, 0)).to.equal(quote);
    expect(await token.totalSupply()).to.equal(supply);
    expect((await token.balanceOf(ct.address)).sub(backing)).to.equal(stake.sub(stake.div(100)));
  });
});
