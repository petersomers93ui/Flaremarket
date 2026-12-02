const { expect } = require("chai");
const { ethers } = require("hardhat");
const { getConditionId } = require("./helpers/id-helpers.js");

describe("ConditionalTokens callback balance security", function () {
  async function fixture() {
    const [owner, oracle, lp, victim] = await ethers.getSigners();
    const ct = await (await ethers.getContractFactory("ConditionalTokens")).deploy(owner.address);
    const token = await (await ethers.getContractFactory("CallbackCollateral")).deploy();
    const q = ethers.utils.id("conditional callback regression");
    await ct.setOracle(oracle.address, true);
    await ct.connect(oracle).prepareCondition(oracle.address, q, 2);
    const condition = getConditionId(oracle.address, q, 2);
    const root = ethers.constants.HashZero;
    const amount = ethers.utils.parseEther("100");
    const ids = await Promise.all([1,2].map(async i => ct.getPositionId(token.address, await ct.getCollectionId(root, condition, i))));
    for (const user of [lp, victim]) {
      await ct.setMarketMaker(user.address, true);
      await token.mint(user.address, amount);
      await token.connect(user).approve(ct.address, amount);
      await ct.connect(user).splitPosition(token.address, root, condition, [1,2], amount);
    }
    const redeem = user => ct.connect(user).redeemPositions(token.address, root, condition, [1]);
    const arm = (method,args) => token.arm(ct.address, ct.interface.encodeFunctionData(method,args));
    return {ct,token,oracle,lp,victim,q,condition,root,amount,ids,redeem,arm};
  }
  it("does not duplicate redemption payouts during a collateral callback", async function () {
    const f = await fixture();
    await f.ct.connect(f.oracle).reportPayouts(f.q,[1,0]);
    await f.arm("redeemPositions",[f.token.address,f.root,f.condition,[1]]);
    await f.redeem(f.lp);
    expect(await f.token.attempted()).to.equal(true);
    expect(await f.token.balanceOf(f.lp.address)).to.equal(f.amount);
    await f.redeem(f.lp);
    expect(await f.token.balanceOf(f.lp.address)).to.equal(f.amount);
    expect(await f.ct.balanceOf(f.lp.address,f.ids[0])).to.equal(0);
  });
  it("does not mint unbacked positions through an unauthorized split callback", async function () {
    const f = await fixture();
    await f.arm("splitPosition",[f.token.address,f.root,f.condition,[1,2],f.amount]);
    await f.ct.connect(f.lp).mergePositions(f.token.address,f.root,f.condition,[1,2],f.amount);
    expect(await f.token.attempted()).to.equal(true);
    expect(await f.token.callbackSucceeded()).to.equal(false);
    for (const id of f.ids) {
      expect(await f.ct.balanceOf(f.token.address,id)).to.equal(0);
      expect(await f.ct.balanceOf(f.lp.address,id)).to.equal(0);
      expect(await f.ct.balanceOf(f.victim.address,id)).to.equal(f.amount);
    }
    expect(await f.token.balanceOf(f.ct.address)).to.equal(f.amount);
  });
  it("does not allow a callback to transfer another holder's positions", async function () {
    const f = await fixture();
    await f.ct.connect(f.oracle).reportPayouts(f.q,[1,0]);
    await f.arm("safeTransferFrom",[f.victim.address,f.token.address,f.ids[0],f.amount,"0x"]);
    await f.redeem(f.lp);
    expect(await f.token.attempted()).to.equal(true);
    expect(await f.token.callbackSucceeded()).to.equal(false);
    expect(await f.ct.balanceOf(f.victim.address,f.ids[0])).to.equal(f.amount);
    expect(await f.token.balanceOf(f.victim.address)).to.equal(0);
    expect(await f.token.balanceOf(f.ct.address)).to.equal(f.amount);
  });
  it("conserves collateral across merge and redemption callbacks", async function () {
    const f = await fixture();
    await f.arm("mergePositions",[f.token.address,f.root,f.condition,[1,2],f.amount]);
    await f.ct.connect(f.lp).mergePositions(f.token.address,f.root,f.condition,[1,2],f.amount);
    expect(await f.token.attempted()).to.equal(true);
    expect(await f.token.callbackSucceeded()).to.equal(false);
    expect(await f.token.balanceOf(f.ct.address)).to.equal(f.amount);
    await f.ct.connect(f.oracle).reportPayouts(f.q,[1,0]);
    await f.arm("redeemPositions",[f.token.address,f.root,f.condition,[1]]);
    await f.redeem(f.victim);
    expect(await f.token.attempted()).to.equal(true);
    expect(await f.token.balanceOf(f.ct.address)).to.equal(0);
    expect(await f.token.balanceOf(f.lp.address)).to.equal(f.amount);
    expect(await f.token.balanceOf(f.victim.address)).to.equal(f.amount);
    expect(await f.token.balanceOf(f.token.address)).to.equal(0);
    expect(await f.ct.balanceOf(f.victim.address,f.ids[0])).to.equal(0);
  });
});
