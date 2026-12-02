const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("Market registration authorization regression", function () {
  it("rejects direct unauthorized registration and factory replacement", async function () {
    const [owner, outsider] = await ethers.getSigners();
    const token = await (await ethers.getContractFactory("CallbackCollateral")).deploy();
    const factory = await (await ethers.getContractFactory("FlareWeatherMarketFactory")).deploy(token.address);
    const ct = await (await ethers.getContractFactory("ConditionalTokens")).deploy(factory.address);
    await expect(ct.connect(outsider).setMarketMaker(outsider.address, true)).to.be.revertedWith("not the owner or factory");
    await expect(ct.connect(outsider).setFactory(outsider.address)).to.be.reverted;
    expect(await ct.factory()).to.equal(factory.address);
    expect(await ct.marketMakers(outsider.address)).to.equal(false);
  });

  it("rolls back clone creation when the factory is not authorized", async function () {
    const [owner, oracle, treasury] = await ethers.getSigners();
    const token = await (await ethers.getContractFactory("CallbackCollateral")).deploy();
    const factory = await (await ethers.getContractFactory("FlareWeatherMarketFactory")).deploy(token.address);
    const ct = await (await ethers.getContractFactory("ConditionalTokens")).deploy(owner.address);
    const q = ethers.utils.id("registration rollback");
    await ct.setOracle(oracle.address, true);
    await ct.connect(oracle).prepareCondition(oracle.address, q, 2);
    const condition = await ct.getConditionId(oracle.address, q, 2);
    const salt = ethers.utils.id("unauthorized factory");
    const predicted = await factory.predictFixedProductMarketMakerAddress(salt);
    const end = (await ethers.provider.getBlock("latest")).timestamp + 86400;
    await expect(factory.createFixedProductMarketMaker(ct.address, token.address, [condition], ethers.utils.parseEther("0.01"), 100, treasury.address, ethers.utils.parseEther("100"), end, 10, salt)).to.be.revertedWith("not the owner or factory");
    expect(await ethers.provider.getCode(predicted)).to.equal("0x");
    expect(await ct.marketMakers(predicted)).to.equal(false);
  });
});
