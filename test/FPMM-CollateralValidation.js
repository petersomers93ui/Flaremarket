const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("Official FlareWeather collateral validation", function () {
  it("requires a configured collateral contract", async function () {
    const [signer] = await ethers.getSigners();
    const factory = await ethers.getContractFactory("FlareWeatherMarketFactory");
    for (const address of [ethers.constants.AddressZero, signer.address]) {
      await expect(factory.deploy(address))
        .to.be.revertedWithCustomError(factory, "InvalidCollateralConfiguration");
    }
  });

  it("accepts only the configured collateral before creating or registering a market", async function () {
    const [owner, oracle, treasury] = await ethers.getSigners();
    const mock = await ethers.getContractFactory("MockCoin");
    const approved = await mock.deploy();
    const other = await mock.deploy();
    const factory = await (await ethers.getContractFactory("FlareWeatherMarketFactory"))
      .deploy(approved.address);
    const ct = await (await ethers.getContractFactory("ConditionalTokens")).deploy(factory.address);
    const question = ethers.utils.id("official collateral configuration");
    await ct.setOracle(oracle.address, true);
    await ct.connect(oracle).prepareCondition(oracle.address, question, 2);
    const condition = await ct.getConditionId(oracle.address, question, 2);
    const salt = ethers.utils.id("collateral validation");
    const predicted = await factory.predictFixedProductMarketMakerAddress(salt);
    const end = (await ethers.provider.getBlock("latest")).timestamp + 86400;
    const create = (token) => factory.connect(owner).createFixedProductMarketMaker(
      ct.address, token, [condition], ethers.utils.parseEther("0.01"), 100,
      treasury.address, ethers.utils.parseEther("100"), end, 10, salt
    );

    expect(await factory.approvedCollateral()).to.equal(approved.address);
    await expect(create(other.address))
      .to.be.revertedWithCustomError(factory, "UnapprovedCollateral").withArgs(other.address);
    expect(await ethers.provider.getCode(predicted)).to.equal("0x");
    expect(await ct.marketMakers(predicted)).to.equal(false);

    await create(approved.address);
    const market = await ethers.getContractAt("FixedProductMarketMaker", predicted);
    expect(await market.collateralToken()).to.equal(approved.address);
    expect(await ct.marketMakers(predicted)).to.equal(true);
  });
});
