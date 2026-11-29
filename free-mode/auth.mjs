import {randomBytes} from 'node:crypto';
import {SiweMessage} from 'siwe';
// Configure domain, origin and chainId server-side. Never accept these from clients.
export function createChallenge({address,domain,origin,chainId}){
 const nonce=randomBytes(16).toString('hex');
 const issuedAt=new Date().toISOString();
 const expirationTime=new Date(Date.now()+300000).toISOString();
 const message=new SiweMessage({domain,address,statement:'Sign in to FlareWeather Free. No transaction or payment.',uri:origin,version:'1',chainId,nonce,issuedAt,expirationTime}).prepareMessage();
 return {nonce,message,expirationTime};
}
export async function verifyChallenge({message,signature,challenge,domain,origin,chainId,consumeNonce}){
 if(!challenge || message!==challenge.message || Date.parse(challenge.expirationTime)<=Date.now()) throw new Error('Invalid or expired challenge');
 const parsed=new SiweMessage(message);
 if(parsed.uri!==origin || parsed.chainId!==chainId) throw new Error('Invalid origin or chain');
 const result=await parsed.verify({signature,domain,nonce:challenge.nonce});
 if(!result.success || !(await consumeNonce(challenge.nonce))) throw new Error('Invalid or reused challenge');
 return result.data.address.toLowerCase();
}
// Store challenges server-side, consume atomically, rate limit requests.
// Map verified addresses to unique profiles and issue secure HttpOnly sessions.
// Requires siwe dependency, configured chain/origin, integration tests and session API.
