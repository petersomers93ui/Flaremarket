import {PaperReserves} from './shadow-reserves.mjs';
// In-memory research prototype. Feed accepted, deduplicated events in server order.
export class ShadowLive {
 #vault; #markets=new Map(); #seen=new Set();
 constructor(balanceCents=10000,capCents=1000){this.#vault=new PaperReserves(balanceCents,capCents);}
 ingest({eventId,marketId,choice}){
  if(typeof eventId!=='string'||!eventId||typeof marketId!=='string'||!marketId||!['YES','NO'].includes(choice))throw Error('Invalid event');
  if(this.#seen.has(eventId))return null;
  const old=this.#markets.get(marketId)??{yes:0,no:0,peak:0};
  const yes=old.yes+Number(choice==='YES'),no=old.no+Number(choice==='NO');
  const unmatched=Math.abs(yes-no),total=yes+no;
  const reservedCents=this.#vault.reserve(marketId,unmatched*25);
  const result={yes,no,total,matched:total-unmatched,unmatched,unmatchedPct:100*unmatched/total,peak:Math.max(old.peak,unmatched),reservedCents,availableCents:this.#vault.available};
  this.#markets.set(marketId,result);this.#seen.add(eventId);
  return {...result};
 }
}
// Settlement, persistent atomic ingestion and consent filtering remain pending.
