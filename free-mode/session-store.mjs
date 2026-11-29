import {randomBytes,randomUUID,createHash} from 'node:crypto';
const hash=t=>createHash('sha256').update(t).digest('hex');
// Call only after successful server-side signature verification.
export async function openSession(pool,verifiedAddress){
 const address=verifiedAddress.toLowerCase();
 if(!/^0x[0-9a-f]{40}$/.test(address)) throw new Error('Invalid address');
 const db=await pool.connect();
 try{
 await db.query('BEGIN');
 await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',[address]);
 let {rows:[identity]}=await db.query('SELECT user_id FROM wallet_identities WHERE address=$1',[address]);
 if(!identity){
 const id=randomUUID();
 await db.query('INSERT INTO profiles(id,display_name,referral_code) VALUES($1,$2,$3)',[id,'Forecaster-'+randomBytes(4).toString('hex'),randomBytes(16).toString('hex')]);
 await db.query('INSERT INTO wallet_identities(address,user_id) VALUES($1,$2)',[address,id]);
 identity={user_id:id};
 }
 const token=randomBytes(32).toString('hex');
 await db.query("INSERT INTO login_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '24 hours')",[hash(token),identity.user_id]);
 await db.query('COMMIT');
 return {userId:identity.user_id,cookie:'fw_session='+token+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=86400'};
 }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
}
export async function currentUser(pool,token){
 if(!/^[0-9a-f]{64}$/.test(token??''))return null;
 const {rows:[row]}=await pool.query('SELECT p.id,p.display_name,p.referral_code,l.xp FROM login_sessions s JOIN profiles p ON p.id=s.user_id JOIN xp_leaderboard l ON l.id=p.id WHERE s.token_hash=$1 AND s.expires_at>now()',[hash(token)]);
 return row??null;
}
