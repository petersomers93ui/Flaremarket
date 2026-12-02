const fs=require("fs");
const p="contracts/FPMM/FixedProductMarketMaker.sol";
let s=fs.readFileSync(p,"utf8");
const mode=process.argv[2];
const errors={
  "Setup not complete": "SetupIncomplete",
  "not creator": "NotCreator",
  "already initialized": "AlreadyInitialized",
  "treasury percent must be <= 10000": "InvalidTreasuryPercent",
  "fee must be less than or equal to ONE": "InvalidFee",
  "buy/sell cap percent must be greater than 0": "InvalidTradeCap",
  "Already finalized": "AlreadyFinalized",
  "Setup already started": "SetupAlreadyStarted",
  "No conditions added": "NoConditions",
  "Setup not started": "SetupNotStarted",
  "Setup already finalized": "SetupAlreadyFinalized",
  "invalid collateral recipient": "InvalidCollateralRecipient",
  "incorrect collateral sent": "IncorrectCollateralSent",
  "incorrect collateral delivered": "IncorrectCollateralDelivered",
  "incorrect collateral received": "IncorrectCollateralReceived",
  "funding must be non-zero": "ZeroFunding",
  "cannot use distribution hint after initial funding": "DistributionHintNotAllowed",
  "hint length off": "InvalidHintLength",
  "must hint a valid distribution": "InvalidDistribution",
  "cannot remove funding before condition is resolved": "ConditionUnresolved",
  "trading not allowed": "TradingNotAllowed",
  "amount exceeds buy cap": "BuyCapExceeded",
  "minimum buy amount not reached": "MinimumBuyNotReached",
  "amount exceeds sell cap": "SellCapExceeded",
  "maximum sell amount exceeded": "MaximumSellExceeded",
  "invalid outcome index": "InvalidOutcomeIndex",
  "must have non-zero balances": "ZeroOutcomeBalance"
};
if(["errors","combined"].includes(mode)) {
 let count=0;
 s=s.replace(/require\((.*?),\s*"([^"]+)"\);/g,(_,condition,message)=>{if(!errors[message])throw Error(message);count++;return "if (!("+condition+")) revert "+errors[message]+"();";});
 if(count!==30)throw Error("unexpected check count "+count);
 s=s.replace("    uint constant ONE",Object.values(errors).map(n=>"    error "+n+"();").join("\n")+"\n\n    uint constant ONE");
 // Full-suite message compatibility is reviewed separately; targeted tests unchanged.
}
if(["redundant","combined"].includes(mode)) {
 const start=s.indexOf("    function _recordCollectionIDsForAllConditions(");
 const end=s.indexOf("    function getPoolBalances(",start);
 if(start<0||end<0)throw Error("legacy function not found");
 const refs=s.match(/_recordCollectionIDsForAllConditions/g)||[];if(refs.length!==2)throw Error("unexpected references");
 s=s.slice(0,start)+s.slice(end);
}
fs.writeFileSync(p,s);
