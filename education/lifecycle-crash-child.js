const ethers=require("ethers");
const {Pool}=require("pg");
const {createMintStore}=require("./mint-store");
const {mintNext}=require("./mint-worker");
(async()=>{
 const provider=new ethers.JsonRpcProvider("http://127.0.0.1:8545");
 const signer=new ethers.Wallet(process.env.TEST_SIGNER_KEY,provider);
 const contract=new ethers.Contract(process.env.TEST_CONTRACT,["function MINTER_ROLE() view returns(bytes32)","function hasRole(bytes32,address) view returns(bool)","function paused() view returns(bool)","function usedOperation(bytes32) view returns(bool)","function mint(address,uint256,uint8,bytes32)"],signer);
 const pool=new Pool();
 const store=createMintStore(pool);
 const wrapped={withSignerLease:(chain,address,work)=>store.withSignerLease(chain,address,s=>work({...s,markSubmitted:async(id,hash)=>{process.send({hash});await new Promise(()=>{});}}))};
 await mintNext({store:wrapped,signer,contract,provider,chainId:16,ethers});
})().catch(e=>{console.error(e);process.exit(1);});
