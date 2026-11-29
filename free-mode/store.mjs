import {acceptPrediction} from './predictions.mjs';
// pool is a configured PostgreSQL pool. userId must come from authenticated session.
export async function recordPrediction(pool,userId,marketId,choice){
 const db=await pool.connect();
 try{
  await db.query('BEGIN');
  const {rows:[m]}=await db.query('SELECT *, clock_timestamp() AS server_now FROM markets WHERE id=$1 FOR UPDATE',[marketId]);
  if(!m) throw new Error('Unknown market');
  const {prediction,reward}=acceptPrediction({userId,market:{id:m.id,status:m.status,closesAt:new Date(m.closes_at).getTime()},choice,now:new Date(m.server_now).getTime(),existing:false});
  await db.query('INSERT INTO predictions(user_id,market_id,choice) VALUES($1,$2,$3)',[userId,marketId,choice]);
  await db.query('INSERT INTO xp_events(event_key,user_id,xp) VALUES($1,$2,$3)',[reward.key,userId,reward.xp]);
  await db.query('COMMIT');
  return {prediction,xpEarned:reward.xp};
 }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
}
export async function leaderboard(pool){
 const {rows}=await pool.query('SELECT display_name,xp FROM xp_leaderboard ORDER BY xp DESC,id LIMIT 100');
 return rows;
}
