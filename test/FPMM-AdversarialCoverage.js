const { expect } = require("chai");
const { ethers } = require("hardhat");
describe("Adversarial market coverage", function () {
  async function fixture() {
    const [owner, oracle, lp, trader, treasury] = await ethers.getSigners();
    const token = await (await ethers.getContractFactory("AdversarialCollateral")).deploy();
    const factory = await (await ethers.getContractFactory("FlareWeatherMarketFactory")).deploy(token.address);
    const ct = await (await ethers.getContractFactory("ConditionalTokens")).deploy(factory.address);
    const amount = ethers.utils.parseEther("100"), stake = ethers.utils.parseEther("5"), zero = ethers.constants.AddressZero;
    await ct.setOracle(oracle.address, true);
    const markets = [], conditions = [];
    for (const label of ["A","B"]) {
      const q = ethers.utils.id("adversarial " + label);
      await ct.connect(oracle).prepareCondition(oracle.address,q,2);
      const condition = await ct.getConditionId(oracle.address,q,2);
      conditions.push(condition);
      const salt = ethers.utils.id("market " + label);
      const addr = await factory.predictFixedProductMarketMakerAddress(salt);
      const end = (await ethers.provider.getBlock("latest")).timestamp + 86400;
      await factory.createFixedProductMarketMaker(ct.address,token.address,[condition],ethers.utils.parseEther("0.01"),100,treasury.address,amount,end,10,salt);
      const m = await ethers.getContractAt("FixedProductMarketMaker",addr);
      await m.finalizeSetup();
      await token.mint(lp.address,amount);
      await token.connect(lp).approve(addr,amount);
      await m.connect(lp).addFunding(amount,[]);
      markets.push(m);
    }
    return {owner,lp,trader,ct,token,amount,stake,zero,markets,conditions};
  }
  async function snapshot(f,m,who) {
    const ids = await Promise.all([0,1].map(i=>m.positionIds(i)));
    const values = await Promise.all([m.currentLiquidity(),m.totalSupply(),m.balanceOf(f.lp.address),m.feesWithdrawableBy(f.lp.address),f.token.balanceOf(f.ct.address),f.token.balanceOf(m.address),f.token.balanceOf(who),...ids.map(id=>f.ct.balanceOf(m.address,id)),...ids.map(id=>f.ct.balanceOf(who,id))]);
    return values.map(v=>v.toString());
  }
  it("isolates a second market during a collateral callback", async function () {
    const f = await fixture(), [a,b] = f.markets;
    await f.token.mint(f.trader.address,f.stake);
    await f.token.connect(f.trader).approve(a.address,f.stake);
    const before = await snapshot(f,b,f.trader.address);
    await f.token.arm(f.trader.address,b.address,b.interface.encodeFunctionData("buy",[f.stake,0,0]));
    await a.connect(f.trader).buy(f.stake,0,0);
    expect(await f.token.attempted()).to.equal(true);
    expect(await f.token.succeeded()).to.equal(false);
    const after = await snapshot(f,b,f.trader.address);
    // Shared collateral and trader wallet legitimately change due to market A.
    for (const i of [0,1,2,3,5,7,8,9,10]) expect(after[i]).to.equal(before[i]);
  });
  it("blocks receiver callback reentry and rolls back a rejected delivery", async function () {
    const f = await fixture(), [a] = f.markets;
    const receiver = await (await ethers.getContractFactory("AdversarialReceiver")).deploy();
    await f.token.mint(receiver.address,f.stake.mul(2));
    await receiver.execute(f.token.address,f.token.interface.encodeFunctionData("approve",[a.address,f.stake.mul(2)]));
    const buy = a.interface.encodeFunctionData("buy",[f.stake,0,0]);
    await receiver.arm(a.address,buy,false);
    await receiver.execute(a.address,buy);
    expect(await receiver.attempted()).to.equal(true);
    expect(await receiver.succeeded()).to.equal(false);
    await receiver.arm(a.address,buy,true);
    const before = await snapshot(f,a,receiver.address);
    await expect(receiver.execute(a.address,buy)).to.be.revertedWith("execution failed");
    expect(await snapshot(f,a,receiver.address)).to.deep.equal(before);
  });
  it("rejects short collateral deposits without minting unbacked positions", async function () {
    const f = await fixture();
    await f.ct.setMarketMaker(f.owner.address,true);
    await f.token.mint(f.owner.address,f.stake);
    await f.token.approve(f.ct.address,f.stake);
    await f.token.configure(true,f.zero);
    const args = [f.token.address,ethers.constants.HashZero,f.conditions[0],[1,2],f.stake];
    const before = await f.token.balanceOf(f.ct.address);
    const ids = await Promise.all([0,1].map(i=>f.markets[0].positionIds(i)));
    const positionsBefore = await Promise.all(ids.map(id=>f.ct.balanceOf(f.owner.address,id)));
    const walletBefore = await f.token.balanceOf(f.owner.address);
    await expect(f.ct.splitPosition(...args)).to.be.revertedWith("incorrect collateral received");
    expect(await f.token.balanceOf(f.ct.address)).to.equal(before);
    expect(await f.token.balanceOf(f.owner.address)).to.equal(walletBefore);
    expect(await Promise.all(ids.map(id=>f.ct.balanceOf(f.owner.address,id)))).to.deep.equal(positionsBefore);
  });
  for (const operation of ["addFunding", "buy"]) {
    it("rejects short collateral during " + operation + " without consuming existing reserves", async function () {
      const f = await fixture(), [a] = f.markets;
      await f.token.mint(f.trader.address, f.stake.mul(2));
      await f.token.connect(f.trader).approve(a.address, f.stake.mul(2));
      await a.connect(f.trader).buy(f.stake, 0, 0);
      expect(await f.token.balanceOf(a.address)).to.be.gt(0);
      await f.token.configure(true, f.zero);
      const before = await snapshot(f, a, f.trader.address);
      const sharesBefore = await a.balanceOf(f.trader.address);
      const tx = operation === "buy"
        ? a.connect(f.trader).buy(f.stake, 0, 0)
        : a.connect(f.trader).addFunding(f.stake, []);
      await expect(tx).to.be.revertedWith("incorrect collateral received");
      expect(await snapshot(f, a, f.trader.address)).to.deep.equal(before);
      expect(await a.balanceOf(f.trader.address)).to.equal(sharesBefore);
    });
  }
  it("redeems winning positions once, including duplicate index sets", async function () {
    const f = await fixture();
    const [, oracle] = await ethers.getSigners();
    await f.ct.setMarketMaker(f.owner.address, true);
    await f.token.mint(f.owner.address, f.stake);
    await f.token.approve(f.ct.address, f.stake);
    await f.ct.splitPosition(f.token.address, ethers.constants.HashZero, f.conditions[0], [1,2], f.stake);
    await f.ct.connect(oracle).reportPayouts(ethers.utils.id("adversarial A"), [1,0]);
    const before = await f.token.balanceOf(f.owner.address);
    const reserve = await f.token.balanceOf(f.ct.address);
    const args = [f.token.address, ethers.constants.HashZero, f.conditions[0], [1,1,2]];
    await f.ct.redeemPositions(...args);
    expect(await f.token.balanceOf(f.owner.address)).to.equal(before.add(f.stake));
    expect(await f.token.balanceOf(f.ct.address)).to.equal(reserve.sub(f.stake));
    await f.ct.redeemPositions(...args);
    expect(await f.token.balanceOf(f.owner.address)).to.equal(before.add(f.stake));
    expect(await f.token.balanceOf(f.ct.address)).to.equal(reserve.sub(f.stake));
  });
  it("rolls back failed settlement and isolates a second market during retry", async function () {
    const f = await fixture(), [a,b] = f.markets;
    const [, oracle] = await ethers.getSigners();
    await f.ct.setMarketMaker(f.owner.address, true);
    await f.token.mint(f.owner.address, f.stake);
    await f.token.approve(f.ct.address, f.stake);
    await f.ct.splitPosition(f.token.address, ethers.constants.HashZero, f.conditions[0], [1,2], f.stake);
    await f.ct.connect(oracle).reportPayouts(ethers.utils.id("adversarial A"), [1,0]);
    const args = [f.token.address, ethers.constants.HashZero, f.conditions[0], [1,2]];
    const before = await snapshot(f,a,f.owner.address);
    const other = await snapshot(f,b,f.owner.address);
    await f.token.configure(false,f.ct.address);
    await expect(f.ct.redeemPositions(...args)).to.be.revertedWith("blocked transfer");
    expect(await snapshot(f,a,f.owner.address)).to.deep.equal(before);
    expect(await snapshot(f,b,f.owner.address)).to.deep.equal(other);
    await f.token.configure(true,f.zero);
    await expect(f.ct.redeemPositions(...args)).to.be.revertedWith("incorrect collateral delivered");
    expect(await snapshot(f,a,f.owner.address)).to.deep.equal(before);
    expect(await snapshot(f,b,f.owner.address)).to.deep.equal(other);
    await f.token.configure(false,f.zero);
    await f.token.arm(f.ct.address,f.ct.address,f.ct.interface.encodeFunctionData("redeemPositions",[f.token.address,ethers.constants.HashZero,f.conditions[1],[1,2]]));
    await f.ct.redeemPositions(...args);
    expect(await f.token.attempted()).to.equal(true);
    expect(await f.token.succeeded()).to.equal(false);
    expect(await f.token.balanceOf(f.owner.address)).to.equal(ethers.BigNumber.from(before[6]).add(f.stake));
    const after = await snapshot(f,b,f.owner.address);
    for (const i of [0,1,2,3,5,7,8,9,10]) expect(after[i]).to.equal(other[i]);
  });
  it("restores accounting after a failed outgoing collateral transfer", async function () {
    const f = await fixture(), [a] = f.markets;
    await f.token.mint(f.trader.address,f.stake);
    await f.token.connect(f.trader).approve(a.address,f.stake);
    await a.connect(f.trader).buy(f.stake,0,0);
    expect(await a.feesWithdrawableBy(f.lp.address)).to.be.gt(0);
    await f.token.configure(false,a.address);
    const before = await snapshot(f,a,f.lp.address);
    await expect(a.withdrawFees(f.lp.address)).to.be.reverted;
    expect(await snapshot(f,a,f.lp.address)).to.deep.equal(before);
  });
});
