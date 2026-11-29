// RESEARCH ONLY. Fictional units; no transfers, wallet addresses or individual identities.
import {replay} from './shadow-replay.mjs';
// Run separately from the public server, only after research disclosure/privacy controls.
// Full snapshot replay avoids missed events from concurrent transaction ordering.
export async function refreshShadow(pool,runId){
 const db=await pool.connect();
 try{
 await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
 const {rows:[run]}=await db.query('SELECT configuration FROM shadow_replay_runs WHERE run_id=$1 FOR UPDATE',[runId]);
 if(!run)throw Error('Unknown research run');
 const {rows}=await db.query(`SELECT m.id,m.outcome,
 count(p.user_id) FILTER(WHERE p.choice='YES') AS yes,
 count(p.user_id) FILTER(WHERE p.choice='NO') AS no
 FROM markets m LEFT JOIN predictions p ON p.market_id=m.id
 WHERE m.status='SETTLED' AND m.verification_ref IS NOT NULL
 GROUP BY m.id,m.outcome,m.closes_at ORDER BY m.closes_at,m.id`);
 const results=replay(rows.map(r=>({...r,yes:Number(r.yes),no:Number(r.no)})),run.configuration);
 await db.query('UPDATE shadow_replay_runs SET results=$2 WHERE run_id=$1',[runId,JSON.stringify(results)]);
 await db.query('COMMIT');
 return results;
 }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
}
// Snapshot research model: sequential settlement, not concurrent exposure reservation.
// Scheduling, database integration tests and consent-aware data selection remain pending.
