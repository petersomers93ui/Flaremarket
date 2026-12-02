const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("FPMM treasury validation", function () {
  let factory, ct, token, condition, end, creator, treasury;
  const zero = ethers.constants.AddressZero;
  const fee = ethers.utils.parseEther("0.01");
  const funding = ethers.utils.parseEther("100");

  beforeEach(async function () {
    const [owner, oracle, recipient] = await ethers.getSigners();
    creator = owner;
    treasury = recipient;
    token = await (await ethers.getContractFactory("CallbackCollateral")).deploy();
    factory = await (await ethers.getContractFactory("FlareWeatherMarketFactory")).deploy(token.address);
    ct = await (await ethers.getContractFactory("ConditionalTokens")).deploy(factory.address);
    const question = ethers.utils.id("treasury validation");
    await ct.setOracle(oracle.address, true);
    await ct.connect(oracle).prepareCondition(oracle.address, question, 2);
    condition = await ct.getConditionId(oracle.address, question, 2);
    end = (await ethers.provider.getBlock("latest")).timestamp + 86400;
  });

  function baseArgs(percent, recipient) {
    return [ct.address, token.address, [condition], fee, percent, recipient, funding, end, 10];
  }

  it("rejects a zero address when a treasury share is configured", async function () {
    const market = await (await ethers.getContractFactory("FixedProductMarketMaker")).deploy();
    await expect(market.initializeBase(...baseArgs(100, zero), creator.address))
      .to.be.reverted;
  });

  it("rolls back factory creation and registration for an invalid treasury", async function () {
    const salt = ethers.utils.id("invalid treasury");
    const predicted = await factory.predictFixedProductMarketMakerAddress(salt);
    await expect(factory.createFixedProductMarketMaker(...baseArgs(100, zero), salt))
      .to.be.revertedWithCustomError(factory, "CreateError");
    expect(await ethers.provider.getCode(predicted)).to.equal("0x");
    expect(await ct.marketMakers(predicted)).to.equal(false);
  });

  for (const [label, percent] of [["zero treasury share", 0], ["configured treasury", 100]]) {
    it("accepts a market with " + label, async function () {
      const recipient = percent === 0 ? zero : treasury.address;
      const salt = ethers.utils.id(label);
      const predicted = await factory.predictFixedProductMarketMakerAddress(salt);
      await factory.createFixedProductMarketMaker(...baseArgs(percent, recipient), salt);
      const market = await ethers.getContractAt("FixedProductMarketMaker", predicted);
      expect(await market.treasury()).to.equal(recipient);
      expect(await market.treasuryPercent()).to.equal(percent);
      expect(await ct.marketMakers(predicted)).to.equal(true);
    });
  }
});
