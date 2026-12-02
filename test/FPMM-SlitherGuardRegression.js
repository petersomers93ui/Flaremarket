const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("Slither reentrancy guard regression", function () {
  it("rejects an otherwise callable fee withdrawal during collateral transfer", async function () {
    const [owner, oracle, lp, trader, treasury] = await ethers.getSigners();
    const factory = await (await ethers.getContractFactory("FlareWeatherMarketFactory")).deploy();
    const ct = await (await ethers.getContractFactory("ConditionalTokens")).deploy(factory.address);
    const token = await (await ethers.getContractFactory("AdversarialCollateral")).deploy();
    const amount = ethers.utils.parseEther("100");
    const stake = ethers.utils.parseEther("5");
    await ct.setOracle(oracle.address, true);
    const q = ethers.utils.id("guard regression");
    await ct.connect(oracle).prepareCondition(oracle.address, q, 2);
    const condition = await ct.getConditionId(oracle.address, q, 2);
    const salt = ethers.utils.id("guard regression market");
    const addr = await factory.predictFixedProductMarketMakerAddress(salt);
    const end = (await ethers.provider.getBlock("latest")).timestamp + 86400;
    await factory.createFixedProductMarketMaker(ct.address, token.address, [condition], ethers.utils.parseEther("0.01"), 100, treasury.address, amount, end, 10, salt);
    const m = await ethers.getContractAt("FixedProductMarketMaker", addr);
    await m.finalizeSetup();
    await token.mint(lp.address, amount);
    await token.connect(lp).approve(addr, amount);
    await m.connect(lp).addFunding(amount, []);
    await token.mint(trader.address, stake.mul(2));
    await token.connect(trader).approve(addr, stake.mul(2));
    await m.connect(trader).buy(stake, 0, 0);
    expect(await m.feesWithdrawableBy(lp.address)).to.be.gt(0);
    // Permissionless withdrawal is valid even when called by the collateral contract.
    await m.callStatic.withdrawFees(lp.address);
    await ethers.provider.call({from: token.address, to: addr, data: m.interface.encodeFunctionData('withdrawFees', [lp.address])}).then(result => expect(result).to.equal('0x'));
    const payload = m.interface.encodeFunctionData("withdrawFees", [lp.address]);
    await token.arm(trader.address, addr, payload);
    const before = await token.balanceOf(lp.address);
    await m.connect(trader).buy(stake, 0, 0);
    expect(await token.attempted()).to.equal(true);
    expect(await token.succeeded()).to.equal(false);
    expect(await token.callbackResult()).to.equal(ethers.utils.id('ReentrancyGuardReentrantCall()').slice(0, 10));
    expect(await token.balanceOf(lp.address)).to.equal(before);
    await m.withdrawFees(lp.address);
    expect(await token.balanceOf(lp.address)).to.be.gt(before);
  });
});
