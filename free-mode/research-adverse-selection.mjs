// Research only: synthetic adverse selection, integer cents.
export function run(win,seed=123,years=20){
let s=seed;const r=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);
let out={requested:0,community:0,vault:0,returned:0,cancelled:0,recycled:0,end:0,min:Infinity,drawdown:0,shortDays:0};
for(let k=0;k<years;k++){let cash=10000,peak=cash;
for(let d=1;d<=365;d++){let u=d<=10?5:d<=28?15:d<=38?15+2*Math.floor((d-28)/5):d<=58?19+5*Math.floor((d-38)/2):69+3*(d-58);
let b=Array.from({length:110},()=>[0,0]),req=u*6,can=0,re=0,cm=0,vm=0,ret=0,net=0,available=cash,short=false;
for(let i=0;i<req;i++){let x=b[Math.floor(r()*b.length)];x[i>=u*5&&r()<.5?(x[0]>x[1]?1:0):(r()<(d<=90?.85:.55)?0:1)]++}
for(let x of b){let side=x[0]>x[1]?0:1,gap=Math.abs(x[0]-x[1]);for(let j=0;j<gap;j++)if(r()<.1){x[side]--;can++}}
for(let j=0;j<can;j++)if(r()<.5){let x=b[Math.floor(r()*b.length)];x[x[0]>x[1]?1:0]++;re++}
for(let [y,z] of b){let gap=Math.abs(y-z);cm+=2*Math.min(y,z);let target=y+z&&Math.max(y,z)/(y+z)<=.6?Math.min(gap,40):0;let count=Math.min(target,Math.floor(available/25));if(count<target)short=true;available-=count*25;vm+=count;ret+=gap-count;net+=count*25*(r()<win?1:-1)}
if(req+re!==cm+vm+ret+can)throw Error('queue conservation');if(available<0)throw Error('reserve');
 // One cent per community pair; no vault-pair fee credited (conservative).
cash+=net+cm/2;if(cash<0)throw Error('insolvency');peak=Math.max(peak,cash);out.min=Math.min(out.min,available,cash);out.drawdown=Math.max(out.drawdown,peak-available,peak-cash);out.shortDays+=Number(short)/years;
for(let [key,value] of Object.entries({requested:req+re,community:cm,vault:vm,returned:ret,cancelled:can,recycled:re}))out[key]+=value*25/years;
}out.end+=cash/years}return out;
}

// Executed results (all money in cents; synthetic, not historical replay):
// [{"win":0.5,"requested":24795330,"community":22114652.5,"vault":1225758.75,"returned":1178800,"cancelled":276118.75,"recycled":138180,"end":449204.3,"min":9998,"drawdown":12624,"shortDays":0},{"win":0.4,"requested":24795330,"community":22114652.5,"vault":1225758.75,"returned":1178800,"cancelled":276118.75,"recycled":138180,"end":207029.30000000002,"min":9998,"drawdown":11886,"shortDays":0},{"win":0.3,"requested":24795330,"community":22114652.5,"vault":1108058.75,"returned":1296500,"cancelled":276118.75,"recycled":138180,"end":9699.300000000001,"min":0,"drawdown":14213,"shortDays":133.049999999996},{"win":0.2,"requested":24795330,"community":22114652.5,"vault":746395,"returned":1658163.75,"cancelled":276118.75,"recycled":138180,"end":4918.05,"min":0,"drawdown":10902,"shortDays":258.9000000000246}]
// Fixed 110 markets; no sports fixtures or expansion. 10% cancellation and 50% cancellation recycling assumed.
// Historical replay requires issue-time forecasts and independent station observations.
// https://open-meteo.com/en/docs/previous-runs-api
// No real wagers or production integration.
