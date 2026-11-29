// RESEARCH ONLY: fictional cents, no financial transactions.
export class PaperReserves {
 #balance; #open=new Map(); #closed=new Set(); #cap;
 constructor(balance,cap){for(const n of [balance,cap])if(!Number.isSafeInteger(n)||n<0)throw Error('Invalid reserve');this.#balance=balance;this.#cap=cap;}
 get balance(){return this.#balance;}
 get reserved(){return [...this.#open.values()].reduce((a,b)=>a+b,0);}
 get available(){return this.#balance-this.reserved;}
 reserve(id,requested){
 if(typeof id!=='string'||!id||this.#closed.has(id)||!Number.isSafeInteger(requested)||requested<0)throw Error('Invalid reservation');
 const prior=this.#open.get(id)??0;
 const amount=Math.min(requested,this.#cap,this.available+prior);
 this.#open.set(id,amount);return amount;
 }
 settle(id,net){
 if(!this.#open.has(id)||!Number.isSafeInteger(net)||net< -this.#open.get(id)||!Number.isSafeInteger(this.#balance+net))throw Error('Invalid settlement');
 this.#balance+=net;this.#open.delete(id);this.#closed.add(id);
 }
}
// In-memory prototype only. Persistent atomic reservations and chronological replay integration pending.
