const {ethers}=require("hardhat");
const assert=require("assert");
async function main(){
const [owner,oracle,lp,trader,treasury]=await ethers.getSigners();
const gas={};
async function record(name,tx){const r=await (await tx).wait();gas[name]=r.gasUsed.toString();return r;}
const factory=await (await ethers.getContractFactory("FlareWeatherMarketFactory")).deploy();await record("factoryDeployment",factory.deployTransaction);
const ct=await (await ethers.getContractFactory("ConditionalTokens")).deploy(factory.address);
const token=await (await ethers.getContractFactory("AdversarialCollateral")).deploy();
const amount=ethers.utils.parseEther("100"),stake=ethers.utils.parseEther("5");
await ct.setOracle(oracle.address,true);
const q=ethers.utils.id("gas benchmark");await ct.connect(oracle).prepareCondition(oracle.address,q,2);
const condition=await ct.getConditionId(oracle.address,q,2),salt=ethers.utils.id("gas benchmark market");
const addr=await factory.predictFixedProductMarketMakerAddress(salt);
const end=(await ethers.provider.getBlock("latest")).timestamp+86400;
await record("createMarket",factory.createFixedProductMarketMaker(ct.address,token.address,[condition],ethers.utils.parseEther("0.01"),100,treasury.address,amount,end,10,salt));
assert.notStrictEqual(await ethers.provider.getCode(addr),"0x");
const m=await ethers.getContractAt("FixedProductMarketMaker",addr);
await record("setup",m.finalizeSetup());
await token.mint(lp.address,amount);await token.connect(lp).approve(addr,amount);
await record("fund",m.connect(lp).addFunding(amount,[]));
await token.mint(trader.address,stake);await token.connect(trader).approve(addr,stake);
await record("buy",m.connect(trader).buy(stake,0,0));
await ct.connect(trader).setApprovalForAll(addr,true);
const ret=ethers.utils.parseEther("1"),max=await m.calcSellAmount(ret,0);
await record("sell",m.connect(trader).sell(ret,0,max));
await record("withdrawFees",m.withdrawFees(lp.address));
await ct.connect(oracle).reportPayouts(q,[1,0]);
await record("removeFunding",m.connect(lp).removeFunding(await m.balanceOf(lp.address)));
console.log("GAS_BENCHMARK="+JSON.stringify(gas));
console.log("FINANCIAL_SNAPSHOT="+JSON.stringify({liquidity:(await m.currentLiquidity()).toString(),lpBalance:(await token.balanceOf(lp.address)).toString(),traderBalance:(await token.balanceOf(trader.address)).toString(),treasuryBalance:(await token.balanceOf(treasury.address)).toString(),supply:(await m.totalSupply()).toString()}));
}
main().catch(e=>{console.error(e);process.exitCode=1;});
