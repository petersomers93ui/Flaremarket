// Run after compiling with hardhat.coston2.config.js.
// Browser wallet signer required; no private keys accepted.
async function deployCoston2(ethers, provider, artifacts, onReceipt = console.log) {
 const network = await provider.getNetwork();
 if (network.chainId !== 114) throw new Error('Coston2 only');
 const signer = provider.getSigner();
 const admin = await signer.getAddress();
 const result = {};
 async function deploy(name,args) {
   if (Number(await provider.send('eth_chainId',[])) !== 114) throw new Error('Wrong network');
   if (!(await provider.getSigner().getAddress()).toLowerCase().startsWith(admin.toLowerCase()) ) throw new Error('Signer changed');
   const a = artifacts[name];
   if (!a || !a.abi || !a.bytecode || a.bytecode === '0x') throw new Error('Missing artifact '+name);
   const contract = await new ethers.ContractFactory(a.abi,a.bytecode,signer).deploy(...args);
   const receipt = await contract.deployTransaction.wait();
   if (receipt.status !== 1 || (await provider.getCode(contract.address)) === '0x') throw new Error('Deployment failed');
   result[name] = {address:contract.address,txHash:receipt.transactionHash};
   onReceipt(name,result[name]);
   return contract.address;
 }
 const factory = await deploy('FixedProductMarketMakerFactory',[]);
 const tokens = await deploy('ConditionalTokens',[factory]);
 await deploy('IgniteOracle',[admin,tokens,3,2]);
 await deploy('MockCoin',[]);
 return result;
}
if (typeof module !== 'undefined') module.exports = {deployCoston2};
