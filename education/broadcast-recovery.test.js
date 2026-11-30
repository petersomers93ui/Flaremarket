const {expect}=require("chai");
const {ethers}=require("hardhat");
describe("Broadcast recovery on local EVM",function(){
 it("recovers accepted transaction by original hash without minting twice",async function(){
 const [admin,,alice]=await ethers.getSigners();
 const minter=ethers.Wallet.createRandom().connect(ethers.provider);
 await (await admin.sendTransaction({to:minter.address,value:ethers.parseEther('1')})).wait();
 const nft=await ethers.deployContract("EducationalCollectible",[admin.address]);await nft.waitForDeployment();
 await nft.grantRole(await nft.MINTER_ROLE(),minter.address);await nft.unpause();
 const op=ethers.zeroPadValue("0x01",32);
 const data=nft.interface.encodeFunctionData("mint",[alice.address,1,1,op]);
 const raw=await minter.signTransaction({to:await nft.getAddress(),data,chainId:(await ethers.provider.getNetwork()).chainId,nonce:await minter.getNonce(),gasLimit:500000,gasPrice:10000000000n,type:0,value:0});
 const hash=ethers.keccak256(raw);
 // Model lost acknowledgement: ignore returned response and recover by persisted hash.
 await ethers.provider.broadcastTransaction(raw);
 const receipt=await ethers.provider.getTransactionReceipt(hash);
 expect(receipt.status).to.equal(1);
 expect(await nft.usedOperation(op)).to.equal(true);
 expect(await nft.ownerOf(1)).to.equal(alice.address);
 try{await ethers.provider.broadcastTransaction(raw);}catch(e){expect(await ethers.provider.getTransactionReceipt(hash)).not.to.equal(null);}
 await expect(nft.connect(minter).mint(alice.address,2,1,op)).to.be.reverted;
 expect(await nft.balanceOf(alice.address)).to.equal(1n);
 });
});
