const { expect } = require("chai");
const { artifacts } = require("hardhat");
describe("EVM runtime bytecode size gate", function () {
  it("reports exact market maker runtime size and enforces EIP-170", async function () {
    const a = await artifacts.readArtifact("FixedProductMarketMaker");
    const bytes = (a.deployedBytecode.length - 2) / 2;
    const limit = 24576;
    console.log("FPMM_RUNTIME_BYTES=" + bytes + " LIMIT_BYTES=" + limit + " SPARE_BYTES=" + (limit - bytes));
    expect(bytes).to.be.greaterThan(0);
    expect(bytes).to.be.at.most(limit);
  });
});
