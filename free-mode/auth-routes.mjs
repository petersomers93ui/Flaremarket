import {createChallenge,verifyChallenge} from './auth.mjs';
import {openSession,currentUser} from './session-store.mjs';
// Mount behind HTTPS, JSON body limits and per-IP/account rate limiting.
export function mountAuth(app,pool,config){
 const sameOrigin=(req,res,next)=>req.get('origin')===config.origin?next():res.sendStatus(403);
 app.post('/api/auth/challenge',sameOrigin,async(req,res)=>{
 try{
 const address=req.body?.address;
 if(!/^0x[0-9a-f]{40}$/i.test(address??''))return res.sendStatus(400);
 const c=createChallenge({...config,address});
 await pool.query('INSERT INTO login_challenges(nonce,message,expires_at) VALUES($1,$2,$3)',[c.nonce,c.message,c.expirationTime]);
 res.json({message:c.message});
 }catch{res.sendStatus(400);}
 });
 app.post('/api/auth/verify',sameOrigin,async(req,res)=>{
 try{
 const {message,signature}=req.body??{};
 if(typeof message!=='string'||typeof signature!=='string'||message.length>4096||signature.length>2048)return res.sendStatus(400);
 const {rows:[c]}=await pool.query('SELECT nonce,message,expires_at FROM login_challenges WHERE message=$1 AND expires_at>now()',[message]);
 const address=await verifyChallenge({...config,message,signature,challenge:c&&{nonce:c.nonce,message:c.message,expirationTime:new Date(c.expires_at).toISOString()},consumeNonce:async nonce=>(await pool.query('DELETE FROM login_challenges WHERE nonce=$1 AND expires_at>now() RETURNING nonce',[nonce])).rowCount===1});
 const session=await openSession(pool,address);
 res.set('Set-Cookie',session.cookie).json({userId:session.userId});
 }catch{res.sendStatus(401);}
 });
 app.get('/api/me',async(req,res)=>{
 try{const token=req.cookies?.fw_session;const user=await currentUser(pool,token);if(!user)return res.sendStatus(401);res.set('Cache-Control','no-store').json(user);}catch{res.sendStatus(500);}
 });
}
// Requires Express, cookie parser, PostgreSQL, SIWE, rate limiting, migrations and integration tests.
