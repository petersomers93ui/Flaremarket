// Injected EIP-1193 wallet adapter; Bifrost compatibility requires device testing.
export async function signIn(provider=globalThis.ethereum){
 if(!provider?.request) throw new Error('Open in a supported wallet browser or connect via WalletConnect.');
 const [address]=await provider.request({method:'eth_requestAccounts'});
 if(!/^0x[0-9a-f]{40}$/i.test(address??'')) throw new Error('No valid wallet account');
 const post=async(path,body)=>{const r=await fetch(path,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});if(!r.ok)throw new Error('Sign-in failed');return r.json();};
 const {message}=await post('/api/auth/challenge',{address});
 const signature=await provider.request({method:'personal_sign',params:[message,address]});
 return post('/api/auth/verify',{message,signature});
}
// Requires same-origin authenticated API, secure sessions and explicit user click.
// No transaction or token approval requests. WalletConnect transport not yet integrated.
