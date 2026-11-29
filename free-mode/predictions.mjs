// Server must authenticate user and supply trusted market and clock.
export function acceptPrediction({userId,market,choice,now,existing}) {
 if (!userId || !market?.id || !["YES","NO"].includes(choice) || existing || market.status !== "OPEN" || !Number.isFinite(now) || !Number.isFinite(market.closesAt) || now >= market.closesAt) throw new Error("Prediction not accepted");
 const key=JSON.stringify([userId,market.id]);
 return {prediction:{key,userId,marketId:market.id,choice},reward:{key:JSON.stringify(["play",key]),userId,xp:25}};
}
export function settlePrediction({prediction,market}) {
 if (!prediction || prediction.marketId !== market?.id || market.status !== "SETTLED" || market.verified !== true || !["YES","NO"].includes(market.outcome) || prediction.choice !== market.outcome) return null;
 return {key:JSON.stringify(["win",prediction.key]),userId:prediction.userId,xp:50};
}
// Persist predictions and rewards atomically with unique keys; never trust client-provided verification or timestamps.
