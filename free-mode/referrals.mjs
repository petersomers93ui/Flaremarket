// Pure referral scoring logic. Persist events with unique keys in a server-side transaction.
export function referralRewards({referrerId, referredId, validPredictionCount, eligible, awardedKeys = []}) {
  if (!eligible || !referrerId || !referredId || referrerId === referredId || !Number.isSafeInteger(validPredictionCount) || validPredictionCount < 1) return [];
  const milestones = [{count:1,xp:250},{count:10,xp:250}];
  return milestones.filter(m => validPredictionCount >= m.count).map(m => ({key:JSON.stringify(["referral",referredId,m.count]),userId:referrerId,xp:m.xp,milestone:m.count})).filter(e => !awardedKeys.includes(e.key));
}
// Eligibility and prediction counts must come from trusted server records.
// Bind one referrer per new account before first prediction; prohibit reassignment.
// XP is non-transferable and has no monetary value.
