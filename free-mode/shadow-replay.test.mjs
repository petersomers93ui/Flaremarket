import test from 'node:test';
import assert from 'node:assert/strict';
import {replay} from './shadow-replay.mjs';
test('balanced market conserves funds',()=>{
 const r=replay([{id:1,yes:5,no:5,outcome:'YES'}]);
 assert.equal(r.balance,10020);assert.equal(r.fees,20);assert.equal(r.filled,10);
});
test('unmatched exposure respects cap',()=>{
 const r=replay([{id:1,yes:100,no:0,outcome:'YES'}]);
 assert.equal(r.filled,10);assert.equal(r.history[0].unfilled,90);assert.equal(r.balance,9040);
});
test('empty reserves cannot fund unmatched exposure',()=>{
 const r=replay([{id:1,yes:100,no:0,outcome:'YES'}],{initial:0});
 assert.equal(r.balance,0);assert.equal(r.filled,0);
});
test('repeated adverse outcomes never exhaust beyond zero',()=>{
 const r=replay(Array.from({length:1000},(_,id)=>({id,yes:100,no:0,outcome:'YES'})));
 assert.ok(r.history.every(h=>h.balance>=0));
});
test('invalid outcomes rejected',()=>assert.throws(()=>replay([{yes:1,no:1,outcome:'UNKNOWN'}])));
