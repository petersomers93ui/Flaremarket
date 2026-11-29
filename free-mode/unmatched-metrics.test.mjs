import test from 'node:test';
import assert from 'node:assert/strict';
import {unmatchedStats} from './unmatched-metrics.mjs';
const close=36000000;
test('58 versus 42 produces 16 percent unmatched',()=>{
 const events=Array.from({length:100},(_,i)=>({at:close-1000+i,choice:i<58?'YES':'NO'}));
 const r=unmatchedStats(events,close);
 assert.equal(r.snapshots[4].unmatchedPct,16);
 assert.equal(r.snapshots[4].matched,84);
 assert.equal(r.snapshots[4].uncappedExposureCents,400);
 assert.equal(r.peakUnmatched,58);
});
test('opposing arrival releases exposure',()=>{
 const r=unmatchedStats([{at:close-31*60000,choice:'YES'},{at:close-10*60000,choice:'NO'}],close);
 assert.equal(r.snapshots[0].unmatchedPct,null);
 assert.equal(r.snapshots[1].unmatchedPct,100);
 assert.equal(r.snapshots[3].unmatchedPct,0);
 assert.equal(r.peakUncappedExposureCents,25);
});
test('late predictions rejected',()=>assert.throws(()=>unmatchedStats([{at:close,choice:'YES'}],close)));
