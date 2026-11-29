// Illustrative binary even-money model, not production contract economics.
// All amounts are integer cents. Unmatched stakes are covered only within reserve cap.
export function replay(markets,{initial=10000,stake=100,feeBps=200,cap=1000}={}){
 for(const n of [initial,stake,feeBps,cap])if(!Number.isSafeInteger(n)||n<0)throw Error('Invalid configuration');
 if(!stake||feeBps>10000)throw Error('Invalid stake or fee');
 let balance=initial,peak=initial,drawdown=0,fees=0,requested=0,filled=0,payouts=0,firstRecovery=null;
 const history=[];
 for(const m of markets){
 if(!['YES','NO'].includes(m.outcome)||![m.yes,m.no].every(n=>Number.isSafeInteger(n)&&n>=0))throw Error('Invalid settled market');
 const paired=Math.min(m.yes,m.no),excess=Math.abs(m.yes-m.no);
 const covered=Math.min(excess,Math.floor(Math.min(cap,balance)/stake));
 const majority=m.yes>m.no?'YES':'NO';
 const turnover=(2*paired+covered)*stake;
 const gross=(paired+(m.outcome===majority?covered:0))*2*stake;
 const fee=Math.floor(gross*feeBps/10000);
 const payout=gross-fee;
 balance+=turnover-payout;
 if(balance<0)throw Error('Reserve invariant');
 fees+=fee;payouts+=payout;requested+=m.yes+m.no;filled+=2*paired+covered;
 peak=Math.max(peak,balance);drawdown=Math.max(drawdown,peak-balance);
 if(balance>=initial&&history.some(h=>h.balance<initial)&&firstRecovery===null)firstRecovery=m.id;
 history.push({id:m.id,balance,fee,payout,unfilled:excess-covered});
 }
 return {initial,balance,profit:balance-initial,fees,payouts,drawdown,requested,filled,fillRate:requested?filled/requested:null,firstRecovery,history};
}
