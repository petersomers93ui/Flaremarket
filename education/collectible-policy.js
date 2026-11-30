"use strict";
// Server-side policy helpers; not a ledger or an authorization boundary.
const forbidden = new Set(["epic", "legendary"]);
function validateCollectible(item) {
  if (!item || item.economy !== "education" || item.kind !== "collectible")
    throw new Error("Only educational collectibles may trade");
  if (typeof item.tier !== "string" || !item.tier.trim() || forbidden.has(item.tier.trim().toLowerCase()))
    throw new Error("Invalid educational tier");
  return true;
}
function validateTrade({ item, currency, price, buyer, seller }) {
  validateCollectible(item);
  if (currency !== "XP" || !Number.isSafeInteger(price) || price < 0)
    throw new Error("Only nonnegative integer XP is accepted");
  if (!buyer || !seller || buyer.id === seller.id ||
      buyer.economy !== "education" || seller.economy !== "education" ||
      buyer.authorized !== true || seller.authorized !== true)
    throw new Error("Invalid participants");
  if (seller.id !== item.ownerId) throw new Error("Seller does not own collectible");
  if (!Number.isSafeInteger(buyer.xp) || buyer.xp < price)
    throw new Error("Insufficient XP");
  return true;
}
module.exports = { validateCollectible, validateTrade };
