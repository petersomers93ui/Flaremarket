// Research only. No funds or XP changes.
export function unmatchedStats(events, closesAt, stakeCents = 25) {
  if (!Number.isSafeInteger(closesAt) || !Number.isSafeInteger(stakeCents) || stakeCents <= 0) throw new Error('Invalid configuration');
  const sorted = events.map(e => {
    if (!Number.isSafeInteger(e.at) || !['YES','NO'].includes(e.choice) || e.at >= closesAt) throw new Error('Invalid prediction');
    return e;
  }).sort((a,b)=>a.at-b.at);
  let yes=0,no=0,i=0,peak=0;
  const snapshots=[60,30,15,5,0].map(minutes=>{
    const cutoff=closesAt-minutes*60000;
    while(i<sorted.length && sorted[i].at<=cutoff){
      if(sorted[i++].choice==='YES') yes++; else no++;
      peak=Math.max(peak,Math.abs(yes-no));
    }
    const total=yes+no, unmatched=Math.abs(yes-no);
    return {minutes,yes,no,total,matched:total-unmatched,unmatched,unmatchedPct:total?100*unmatched/total:null,uncappedExposureCents:unmatched*stakeCents};
  });
  return {snapshots,peakUnmatched:peak,peakUncappedExposureCents:peak*stakeCents};
}
