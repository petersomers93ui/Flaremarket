const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("ConditionalTokens collateral callback security", function () {
  async function fixture() {
    const [owner, alice, bob] = await ethers.getSigners();
    const ct = await (await ethers.getContractFactory("ConditionalTokens")).deploy(owner.address);
    const token = await (await ethers.getContractFactory("CallbackCollateral")).deploy();
    const q = ethers.utils.id("conditional callback regression");
    const zero = ethers.constants.HashZero;
    const amount = ethers.utils.parseEther("100");
    await ct.setOracle(owner.address, true);
    await ct.prepareCondition(owner.address, q, 2);
    const condition = await ct.getConditionId(owner.address, q, 2);
    const ids = await Promise.all([1,2].map(async i => ct.getPositionId(token.address, await ct.getCollectionId(zero, condition, i))));
    for (const user of [alice,bob]) {
      await ct.setMarketMaker(user.address, true);
      await token.mint(user.address, amount);
      await token.connect(user).approve(ct.address, amount);
      await ct.connect(user).splitPosition(token.address, zero, condition, [1,2], amount);
    }
    const args = [token.address, zero, condition];
    return {ct,token,alice,bob,q,amount,ids,args};
  }

  it("does not duplicate redemption payouts during a collateral callback", async function () {
    const {ct,token,alice,bob,q,amount,ids,args} = await fixture();
    await ct.reportPayouts(q,[1,0]);
    await token.arm(ct.address, ct.interface.encodeFunctionData("redeemPositions",[...args,[1]]));
    await ct.connect(alice).redeemPositions(...args,[1]);
    expect(await token.attempted()).to.equal(true);
    expect(await token.balanceOf(alice.address)).to.equal(amount);
    expect(await ct.balanceOf(alice.address,ids[0])).to.equal(0);
    await ct.connect(alice).redeemPositions(...args,[1]);
    expect(await token.balanceOf(alice.address)).to.equal(amount);
    expect(await ct.balanceOf(bob.address,ids[0])).to.equal(amount);
    expect(await token.balanceOf(ct.address)).to.equal(amount);
  });

  it("does not mint unbacked positions through a merge callback", async function () {
    const {ct,token,alice,bob,amount,ids,args} = await fixture();
    await token.arm(ct.address, ct.interface.encodeFunctionData("splitPosition",[...args,[1,2],amount]));
    await ct.connect(alice).mergePositions(...args,[1,2],amount);
    expect(await token.attempted()).to.equal(true);
    expect(await token.callbackSucceeded()).to.equal(false);
    for (const id of ids) {
      expect(await ct.balanceOf(token.address,id)).to.equal(0);
      expect(await ct.balanceOf(alice.address,id)).to.equal(0);
      expect(await ct.balanceOf(bob.address,id)).to.equal(amount);
    }
    expect(await token.balanceOf(ct.address)).to.equal(amount);
  });

  it("does not allow an unauthorized callback to merge another holder's positions", async function () {
    const {ct,token,alice,bob,amount,ids,args} = await fixture();
    await token.arm(ct.address, ct.interface.encodeFunctionData("mergePositions",[...args,[1,2],amount]));
    await ct.connect(alice).mergePositions(...args,[1,2],amount);
    expect(await token.attempted()).to.equal(true);
    expect(await token.callbackSucceeded()).to.equal(false);
    expect(await token.balanceOf(token.address)).to.equal(0);
    expect(await token.balanceOf(bob.address)).to.equal(0);
    for (const id of ids) expect(await ct.balanceOf(bob.address,id)).to.equal(amount);
  });

  it("conserves collateral across merge and redemption with callbacks", async function () {
    const {ct,token,alice,bob,q,amount,args} = await fixture();
    await ct.reportPayouts(q,[1,0]);
    for (const user of [alice,bob]) {
      await token.arm(ct.address, ct.interface.encodeFunctionData("redeemPositions",[...args,[1]]));
      if (user === alice) await ct.connect(user).mergePositions(...args,[1,2],amount);
      else await ct.connect(user).redeemPositions(...args,[1,2]);
      expect(await token.attempted()).to.equal(true);
      expect(await token.balanceOf(user.address)).to.equal(amount);
    }
    expect(await token.balanceOf(ct.address)).to.equal(0);
    expect(await token.balanceOf(token.address)).to.equal(0);
    expect((await token.balanceOf(alice.address)).add(await token.balanceOf(bob.address))).to.equal(amount.mul(2));
    expect(await token.totalSupply()).to.equal(amount.mul(2));
  });
});
