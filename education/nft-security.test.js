const { expect } = require("chai");
const { ethers } = require("hardhat");
describe("EducationalCollectible security", function () {
 let nft, admin, minter, market, alice, bob;
 const op=n=>ethers.zeroPadValue(ethers.toBeHex(n),32);
 beforeEach(async function(){
  [admin,minter,market,alice,bob]=await ethers.getSigners();
  nft=await ethers.deployContract("EducationalCollectible",[admin.address]);
  await nft.waitForDeployment();
  await nft.grantRole(await nft.MINTER_ROLE(),minter.address);
  await nft.grantRole(await nft.MARKET_ROLE(),market.address);
 });
 it("starts paused and blocks minting",async()=>{expect(await nft.paused()).to.equal(true);await expect(nft.connect(minter).mint(alice.address,1,1,op(1))).to.be.reverted;});
 it("rejects unauthorized mint and pause control",async()=>{await nft.unpause();await expect(nft.connect(alice).mint(alice.address,1,1,op(1))).to.be.reverted;await expect(nft.connect(alice).pause()).to.be.reverted;});
 it("rejects invalid tiers and zero operation",async()=>{await nft.unpause();for(const t of [0,4,255])await expect(nft.connect(minter).mint(alice.address,1,t,op(1))).to.be.reverted;await expect(nft.connect(minter).mint(alice.address,1,1,op(0))).to.be.reverted;});
 it("mints valid tiers and rejects duplicate token and operation",async()=>{await nft.unpause();for(let i=1;i<=3;i++){await nft.connect(minter).mint(alice.address,i,i,op(i));expect(await nft.tier(i)).to.equal(BigInt(i));}await expect(nft.connect(minter).mint(bob.address,4,1,op(1))).to.be.reverted;await expect(nft.connect(minter).mint(bob.address,1,1,op(4))).to.be.reverted;expect(await nft.usedOperation(op(4))).to.equal(false);});
 it("blocks direct transfers and approvals",async()=>{await nft.unpause();await nft.connect(minter).mint(alice.address,1,1,op(1));await expect(nft.connect(alice).transferFrom(alice.address,bob.address,1)).to.be.reverted;await expect(nft.connect(alice)["safeTransferFrom(address,address,uint256)"](alice.address,bob.address,1)).to.be.reverted;await expect(nft.connect(alice)["safeTransferFrom(address,address,uint256,bytes)"](alice.address,bob.address,1,"0x")).to.be.reverted;await expect(nft.connect(alice).approve(bob.address,1)).to.be.reverted;await expect(nft.connect(alice).setApprovalForAll(bob.address,true)).to.be.reverted;});
 it("restricts marketplace transfers and prevents replay",async()=>{await nft.unpause();await nft.connect(minter).mint(alice.address,1,1,op(1));await expect(nft.connect(alice).marketplaceTransfer(alice.address,bob.address,1,op(2))).to.be.reverted;await expect(nft.connect(market).marketplaceTransfer(bob.address,alice.address,1,op(2))).to.be.reverted;await nft.connect(market).marketplaceTransfer(alice.address,bob.address,1,op(2));expect(await nft.ownerOf(1)).to.equal(bob.address);await expect(nft.connect(market).marketplaceTransfer(bob.address,alice.address,1,op(2))).to.be.reverted;});
 it("emergency pause blocks market and mint",async()=>{await nft.unpause();await nft.connect(minter).mint(alice.address,1,1,op(1));await nft.pause();await expect(nft.connect(market).marketplaceTransfer(alice.address,bob.address,1,op(2))).to.be.reverted;await expect(nft.connect(minter).mint(bob.address,2,1,op(3))).to.be.reverted;});
 it("revoked roles cannot mint",async()=>{await nft.unpause();await nft.revokeRole(await nft.MINTER_ROLE(),minter.address);await expect(nft.connect(minter).mint(alice.address,1,1,op(1))).to.be.reverted;});
});
