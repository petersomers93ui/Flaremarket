"use strict";
// Isolated educational configuration; no implicit signing or mainnet deployment.
const networks = {
  songbird: {url: "https://songbird-api.flare.network/ext/C/rpc", chainId: 19, accounts: []},
  coston: {url: "https://coston-api.flare.network/ext/C/rpc", chainId: 16, accounts: []}
};
module.exports = networks;
