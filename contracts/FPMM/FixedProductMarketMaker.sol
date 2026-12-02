// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import { IERC20 } from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import { SafeERC20 } from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import { ConditionalTokens } from "./../ConditionalTokens/ConditionalTokens.sol";
import { CTHelpers } from "./../ConditionalTokens/CTHelpers.sol";
import { IERC1155Receiver } from "@openzeppelin/contracts/token/ERC1155/IERC1155Receiver.sol";
import "@openzeppelin/contracts-upgradeable/token/ERC20/ERC20Upgradeable.sol";
import "@openzeppelin/contracts/utils/introspection/IERC165.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

library CeilDiv {
    function ceildiv(uint x, uint y) internal pure returns (uint) {
        if(x > 0) return ((x - 1) / y) + 1;
        return x / y;
    }
}

contract FixedProductMarketMaker is ERC20Upgradeable, IERC1155Receiver, ReentrancyGuard {
    using CeilDiv for uint;
    using SafeERC20 for IERC20;

    error InvalidCreator();
    error InvalidTreasury();
    error InvalidCollateralContract();
    error InvalidConditionalTokensContract();

    error SetupIncomplete();
    error NotCreator();
    error AlreadyInitialized();
    error InvalidTreasuryPercent();
    error InvalidFee();
    error InvalidTradeCap();
    error AlreadyFinalized();
    error SetupAlreadyStarted();
    error NoConditions();
    error SetupNotStarted();
    error SetupAlreadyFinalized();
    error InvalidCollateralRecipient();
    error IncorrectCollateralSent();
    error IncorrectCollateralDelivered();
    error IncorrectCollateralReceived();
    error ZeroFunding();
    error DistributionHintNotAllowed();
    error InvalidHintLength();
    error InvalidDistribution();
    error ConditionUnresolved();
    error TradingNotAllowed();
    error BuyCapExceeded();
    error MinimumBuyNotReached();
    error SellCapExceeded();
    error MaximumSellExceeded();
    error InvalidOutcomeIndex();
    error ZeroOutcomeBalance();

    uint constant ONE = 10**18;

    ConditionalTokens public conditionalTokens;
    IERC20 public collateralToken;
    bytes32[] public conditionIds;
    uint public fee;
    uint internal feePoolWeight;

    address public treasury;
    uint public treasuryPercent;
    uint public fundingThreshold;
    uint public endTime;
    uint public buySellCapPercent;
    uint public constant percentUL = 10000;

    uint[] public outcomeSlotCounts;
    bytes32[][] public collectionIds;
    uint[] public positionIds;
    mapping(address => uint256) public withdrawnFees;
    uint internal totalWithdrawnFees;

    uint public fundingAmountTotal;
    uint public currentLiquidity;

    bool public isSetupComplete;
    address public creator;

    event FPMMFundingAdded(address indexed funder, uint[] amountsAdded, uint sharesMinted);
    event FPMMFundingRemoved(address indexed funder, uint[] amountsRemoved, uint collateralRemovedFromFeePool, uint sharesBurnt);
    event FPMMBuy(address indexed buyer, uint investmentAmount, uint feeAmount, uint indexed outcomeIndex, uint outcomeTokensBought);
    event FPMMSell(address indexed seller, uint returnAmount, uint feeAmount, uint indexed outcomeIndex, uint outcomeTokensSold);

    struct SetupFrame {
        uint remainingConditions;
        bytes32 parentCollectionId;
    }

    SetupFrame[] private setupStack;
    bool public isSetupStarted;
    uint public setupStepsProcessed;

    string public constant NAME = "FPMM Shares";
    string public constant SYMBOL = "FPMM";

    modifier onlyWhenSetupComplete() {
        if (!(isSetupComplete)) revert SetupIncomplete();
        _;
    }

    modifier onlyCreator() {
        if (!(msg.sender == creator)) revert NotCreator();
        _;
    }

    function initializeBase(
        ConditionalTokens _conditionalTokens,
        IERC20 _collateralToken,
        bytes32[] memory conditions,
        uint _fee,
        uint _treasuryPercent,
        address _treasury,
        uint _fundingThreshold,
        uint _endTime,
        uint _buySellCapPercent,
        address _creator
    ) external initializer {
        if (!(address(conditionalTokens) == address(0))) revert AlreadyInitialized();
        if (_creator == address(0)) revert InvalidCreator();
        if (_treasuryPercent != 0 && _treasury == address(0)) revert InvalidTreasury();
        if (address(_collateralToken).code.length == 0) revert InvalidCollateralContract();
        if (address(_conditionalTokens).code.length == 0) revert InvalidConditionalTokensContract();
        if (!(_treasuryPercent <= 10000)) revert InvalidTreasuryPercent();
        if (!(_fee < ONE)) revert InvalidFee();
        if (!(_buySellCapPercent > 0)) revert InvalidTradeCap();
        __ERC20_init(NAME, SYMBOL); // initialize ERC20 properly
        conditionalTokens = _conditionalTokens;
        collateralToken = _collateralToken;
        fee = _fee;
        treasuryPercent = _treasuryPercent;
        treasury = _treasury;
        fundingThreshold = _fundingThreshold;
        endTime = _endTime;
        buySellCapPercent = _buySellCapPercent;
        creator = _creator;

        for (uint i = 0; i < conditions.length; i++) {
            uint count = conditionalTokens.getOutcomeSlotCount(conditions[i]);
            conditionIds.push(conditions[i]);
            outcomeSlotCounts.push(count);
        }
    }

    function finalizeSetup() external onlyCreator {
        if (!(!isSetupComplete)) revert AlreadyFinalized();
        if (!(!isSetupStarted)) revert SetupAlreadyStarted();
        if (!(conditionIds.length > 0)) revert NoConditions();

        collectionIds = new bytes32[][](conditionIds.length);

        // Start setup
        isSetupStarted = true;

        // Push initial frame
        setupStack.push(SetupFrame({
            remainingConditions: conditionIds.length,
            parentCollectionId: bytes32(0)
        }));

        // Run first batch of steps
        _processSetupSteps(40);
    }

    function stepFinalizeSetup(uint steps) external onlyCreator {
        if (!(isSetupStarted)) revert SetupNotStarted();
        if (!(!isSetupComplete)) revert SetupAlreadyFinalized();

        _processSetupSteps(steps);
    }

    function _processSetupSteps(uint maxSteps) internal {
        uint steps = 0;

        while (setupStack.length > 0 && steps < maxSteps) {
            SetupFrame memory frame = setupStack[setupStack.length - 1];
            setupStack.pop();

            if (frame.remainingConditions == 0) {
                uint positionId = CTHelpers.getPositionId(collateralToken, frame.parentCollectionId);
                positionIds.push(positionId);
            } else {
                uint idx = frame.remainingConditions - 1;
                uint outcomeSlotCount = outcomeSlotCounts[idx];

                // Only add the parent collection ID if it's not already in the array
                bool exists = false;
                for (uint j = 0; j < collectionIds[idx].length; j++) {
                    if (collectionIds[idx][j] == frame.parentCollectionId) {
                        exists = true;
                        break;
                    }
                }
                if (!exists) {
                    collectionIds[idx].push(frame.parentCollectionId);
                }

                for (uint i = outcomeSlotCount; i > 0; i--) {
                    uint index = i - 1;
                    bytes32 newCollectionId = CTHelpers.getCollectionId(
                        frame.parentCollectionId,
                        conditionIds[idx],
                        1 << index
                    );

                    setupStack.push(SetupFrame({
                        remainingConditions: idx,
                        parentCollectionId: newCollectionId
                    }));
                }
            }

            steps++;
        }

        setupStepsProcessed += steps;

        if (setupStack.length == 0) {
            isSetupComplete = true;
            isSetupStarted = false;
        }
    }

    function _recordCollectionIDsForAllConditions(uint conditionsLeft, bytes32 parentCollectionId) internal {
        if (conditionsLeft == 0) {
            uint positionId = CTHelpers.getPositionId(collateralToken, parentCollectionId);
            positionIds.push(positionId);
            return;
        }

        conditionsLeft--;

        uint outcomeSlotCount = outcomeSlotCounts[conditionsLeft];

        collectionIds[conditionsLeft].push(parentCollectionId);
        for (uint i = 0; i < outcomeSlotCount; i++) {
            bytes32 newCollectionId = CTHelpers.getCollectionId(
                parentCollectionId,
                conditionIds[conditionsLeft],
                1 << i
            );
            _recordCollectionIDsForAllConditions(
                conditionsLeft,
                newCollectionId
            );
        }
    }

    function getPoolBalances() private view returns (uint[] memory) {
        address[] memory thises = new address[](positionIds.length);
        for(uint i = 0; i < positionIds.length; i++) {
            thises[i] = address(this);
        }
        return conditionalTokens.balanceOfBatch(thises, positionIds);
    }

    function generateBasicPartition(uint outcomeSlotCount) private pure returns (uint[] memory partition) {
        partition = new uint[](outcomeSlotCount);
        for(uint i = 0; i < outcomeSlotCount; i++) {
            partition[i] = 1 << i;
        }
    }

    function splitPositionThroughAllConditions(uint amount) private {
        for(uint i = conditionIds.length; i > 0; i--) {
            uint[] memory partition = generateBasicPartition(outcomeSlotCounts[i - 1]);
            for(uint j = 0; j < collectionIds[i - 1].length; j++) {
                conditionalTokens.splitPosition(collateralToken, collectionIds[i - 1][j], conditionIds[i - 1], partition, amount);
            }
        }
    }

    function mergePositionsThroughAllConditions(uint amount) private {
        for(uint i = 0; i < conditionIds.length; i++) {
            uint[] memory partition = generateBasicPartition(outcomeSlotCounts[i]);
            for(uint j = 0; j < collectionIds[i].length; j++) {
                conditionalTokens.mergePositions(collateralToken, collectionIds[i][j], conditionIds[i], partition, amount);
            }
        }
    }

    function _sendExactCollateral(address recipient, uint256 amount) internal {
        if (amount == 0) return;
        if (!(recipient != address(this))) revert InvalidCollateralRecipient();
        uint256 senderBefore = collateralToken.balanceOf(address(this));
        uint256 recipientBefore = collateralToken.balanceOf(recipient);
        collateralToken.safeTransfer(recipient, amount);
        uint256 senderAfter = collateralToken.balanceOf(address(this));
        uint256 recipientAfter = collateralToken.balanceOf(recipient);
        if (!(senderBefore >= senderAfter && senderBefore - senderAfter == amount)) revert IncorrectCollateralSent();
        if (!(recipientAfter >= recipientBefore && recipientAfter - recipientBefore == amount)) revert IncorrectCollateralDelivered();
    }

    function _receiveExactCollateral(uint256 amount) internal {
        uint256 balanceBefore = collateralToken.balanceOf(address(this));
        collateralToken.safeTransferFrom(msg.sender, address(this), amount);
        uint256 balanceAfter = collateralToken.balanceOf(address(this));
        if (!(balanceAfter >= balanceBefore && balanceAfter - balanceBefore == amount)) revert IncorrectCollateralReceived();
    }

    function addFunding(uint addedFunds, uint[] calldata distributionHint) external nonReentrant onlyWhenSetupComplete {
        if (!(addedFunds > 0)) revert ZeroFunding();

        uint[] memory sendBackAmounts = new uint[](positionIds.length);
        uint poolShareSupply = totalSupply();
        uint mintAmount;

        if(poolShareSupply > 0) {
            if (!(distributionHint.length == 0)) revert DistributionHintNotAllowed();
            uint[] memory poolBalances = getPoolBalances();
            uint poolWeight = 0;

            for(uint i = 0; i < poolBalances.length; i++) {
                if(poolWeight < poolBalances[i]) poolWeight = poolBalances[i];
            }

            for(uint i = 0; i < poolBalances.length; i++) {
                uint remaining = (addedFunds * poolBalances[i]) / poolWeight;
                sendBackAmounts[i] = addedFunds - remaining;
            }

            mintAmount = (addedFunds * poolShareSupply) / poolWeight;
        } else {
            if(distributionHint.length > 0) {
                if (!(distributionHint.length == positionIds.length)) revert InvalidHintLength();
                uint maxHint = 0;
                for(uint i = 0; i < distributionHint.length; i++) {
                    if(maxHint < distributionHint[i]) maxHint = distributionHint[i];
                }

                for(uint i = 0; i < distributionHint.length; i++) {
                    uint remaining = (addedFunds * distributionHint[i]) / maxHint;
                    if (!(remaining > 0)) revert InvalidDistribution();
                    sendBackAmounts[i] = addedFunds - remaining;
                }
            }

            mintAmount = addedFunds;
        }

        _receiveExactCollateral(addedFunds);
        collateralToken.forceApprove(address(conditionalTokens), addedFunds);
        splitPositionThroughAllConditions(addedFunds);

        _mint(msg.sender, mintAmount);

        fundingAmountTotal += addedFunds;
        currentLiquidity += addedFunds;
        conditionalTokens.safeBatchTransferFrom(address(this), msg.sender, positionIds, sendBackAmounts, "");

        for (uint i = 0; i < sendBackAmounts.length; i++) {
            sendBackAmounts[i] = addedFunds - sendBackAmounts[i];
        }

        emit FPMMFundingAdded(msg.sender, sendBackAmounts, mintAmount);
    }

    function removeFunding(uint sharesToBurn) external nonReentrant onlyWhenSetupComplete {
        for(uint i = 0; i < conditionIds.length; i++) {
            if (!(conditionalTokens.payoutDenominator(conditionIds[i]) > 0)) revert ConditionUnresolved();
        }

        uint[] memory poolBalances = getPoolBalances();
        uint[] memory sendAmounts = new uint[](poolBalances.length);
        uint poolShareSupply = totalSupply();

        for(uint i = 0; i < poolBalances.length; i++) {
            sendAmounts[i] = (poolBalances[i] * sharesToBurn) / poolShareSupply;
        }

        uint collateralRemovedFromFeePool = collateralToken.balanceOf(address(this));
        _burn(msg.sender, sharesToBurn);
        collateralRemovedFromFeePool = collateralRemovedFromFeePool - collateralToken.balanceOf(address(this));

        uint256 removedFunds = (currentLiquidity * sharesToBurn) / poolShareSupply;
        currentLiquidity -= removedFunds;

        conditionalTokens.safeBatchTransferFrom(address(this), msg.sender, positionIds, sendAmounts, "");

        emit FPMMFundingRemoved(msg.sender, sendAmounts, collateralRemovedFromFeePool, sharesToBurn);
    }

    function buy(uint investmentAmount, uint outcomeIndex, uint minOutcomeTokensToBuy) external nonReentrant onlyWhenSetupComplete {
        if (!(canTrade())) revert TradingNotAllowed();
        if (!((investmentAmount * 100) / currentLiquidity <= buySellCapPercent)) revert BuyCapExceeded();

        uint outcomeTokensToBuy = calcBuyAmount(investmentAmount, outcomeIndex);
        if (!(outcomeTokensToBuy >= minOutcomeTokensToBuy)) revert MinimumBuyNotReached();

        _receiveExactCollateral(investmentAmount);
        uint feeAmount = (investmentAmount * fee) / ONE;
        feePoolWeight += feeAmount;
        uint investmentAmountMinusFees = investmentAmount - feeAmount;

        collateralToken.forceApprove(address(conditionalTokens), investmentAmountMinusFees);
        splitPositionThroughAllConditions(investmentAmountMinusFees);

        currentLiquidity += investmentAmountMinusFees;
        conditionalTokens.safeTransferFrom(address(this), msg.sender, positionIds[outcomeIndex], outcomeTokensToBuy, "");
        emit FPMMBuy(msg.sender, investmentAmount, feeAmount, outcomeIndex, outcomeTokensToBuy);
    }

    function sell(uint returnAmount, uint outcomeIndex, uint maxOutcomeTokensToSell) external nonReentrant onlyWhenSetupComplete {
        if (!(canTrade())) revert TradingNotAllowed();
        if (!((returnAmount * 100) / currentLiquidity <= buySellCapPercent)) revert SellCapExceeded();

        uint outcomeTokensToSell = calcSellAmount(returnAmount, outcomeIndex);
        if (!(outcomeTokensToSell <= maxOutcomeTokensToSell)) revert MaximumSellExceeded();

        conditionalTokens.safeTransferFrom(msg.sender, address(this), positionIds[outcomeIndex], outcomeTokensToSell, "");
        uint feeAmount = (returnAmount * fee) / (ONE - fee);
        feePoolWeight += feeAmount;
        uint returnAmountPlusFees = returnAmount + feeAmount;

        mergePositionsThroughAllConditions(returnAmountPlusFees);
        currentLiquidity -= returnAmount;
        _sendExactCollateral(msg.sender, returnAmount);
        emit FPMMSell(msg.sender, returnAmount, feeAmount, outcomeIndex, outcomeTokensToSell);
    }

    function calcBuyAmount(uint investmentAmount, uint outcomeIndex) public view returns (uint) {
        if (!(outcomeIndex < positionIds.length)) revert InvalidOutcomeIndex();

        uint[] memory poolBalances = getPoolBalances();
        uint investmentAmountMinusFees = investmentAmount - (investmentAmount * fee) / ONE;
        uint buyTokenPoolBalance = poolBalances[outcomeIndex];
        uint endingOutcomeBalance = buyTokenPoolBalance * ONE;

        for(uint i = 0; i < poolBalances.length; i++) {
            if(i != outcomeIndex) {
                uint poolBalance = poolBalances[i];
                endingOutcomeBalance = endingOutcomeBalance * poolBalance / (poolBalance + investmentAmountMinusFees);
            }
        }

        if (!(endingOutcomeBalance > 0)) revert ZeroOutcomeBalance();
        return buyTokenPoolBalance + investmentAmountMinusFees - endingOutcomeBalance / ONE;
    }

    // Guard external share transfers as well as direct fee withdrawals.
    // Internal mint/burn operations already run under the funding guard.
    function transfer(address to, uint256 value) public override nonReentrant returns (bool) {
        return super.transfer(to, value);
    }

    function transferFrom(address from, address to, uint256 value) public override nonReentrant returns (bool) {
        return super.transferFrom(from, to, value);
    }

    function withdrawFees(address account) public nonReentrant onlyWhenSetupComplete {
        _withdrawFees(account);
    }

    function _withdrawFees(address account) internal onlyWhenSetupComplete {
        uint256 rawAmount = feePoolWeight * balanceOf(account) / totalSupply();
        uint256 pendingAmount = rawAmount - withdrawnFees[account];

        if (pendingAmount > 0) {
            withdrawnFees[account] = rawAmount;
            totalWithdrawnFees += pendingAmount;

            uint256 treasuryAmount = pendingAmount * treasuryPercent / percentUL;
            _sendExactCollateral(treasury, treasuryAmount);

            uint256 userAmount = pendingAmount - treasuryAmount;
            _sendExactCollateral(account, userAmount);
        }
    }

    function feesWithdrawableBy(address account) public view returns (uint256) {
        uint256 rawAmount = feePoolWeight * balanceOf(account) / totalSupply();

        // subtract already withdrawn fees (includes treasury fee)
        rawAmount = rawAmount - withdrawnFees[account];

        // subtract treasury fee
        uint256 treasuryAmount = rawAmount * treasuryPercent / percentUL;

        return rawAmount - treasuryAmount;
    }

    function calcSellAmount(uint returnAmount, uint outcomeIndex) public view returns (uint) {
        if (!(outcomeIndex < positionIds.length)) revert InvalidOutcomeIndex();

        uint[] memory poolBalances = getPoolBalances();
        uint returnAmountPlusFees = returnAmount * ONE / (ONE - fee);
        uint sellTokenPoolBalance = poolBalances[outcomeIndex];
        uint endingOutcomeBalance = sellTokenPoolBalance * ONE;

        for(uint i = 0; i < poolBalances.length; i++) {
            if(i != outcomeIndex) {
                uint poolBalance = poolBalances[i];
                endingOutcomeBalance = endingOutcomeBalance * poolBalance / (poolBalance - returnAmountPlusFees);
            }
        }

        if (!(endingOutcomeBalance > 0)) revert ZeroOutcomeBalance();
        return returnAmountPlusFees + endingOutcomeBalance / ONE - sellTokenPoolBalance;
    }

    function isFunded() public view returns (bool) {
        return fundingAmountTotal >= fundingThreshold;
    }

    function canTrade() public view returns (bool) {
        return isSetupComplete && fundingAmountTotal >= fundingThreshold && block.timestamp < endTime;
    }

    function _update(address from, address to, uint256 amount) internal virtual override {
        if (from != address(0)) {
            _withdrawFees(from);
        }

        uint totalSupply = totalSupply();
        uint withdrawnFeesTransfer = totalSupply == 0 ?
            amount :
            feePoolWeight * amount / totalSupply;

        if (from != address(0)) {
            withdrawnFees[from] = withdrawnFees[from] - withdrawnFeesTransfer;
            totalWithdrawnFees = totalWithdrawnFees - withdrawnFeesTransfer;
        } else {
            feePoolWeight = feePoolWeight + withdrawnFeesTransfer;
        }
        if (to != address(0)) {
            withdrawnFees[to] = withdrawnFees[to] + withdrawnFeesTransfer;
            totalWithdrawnFees = totalWithdrawnFees + withdrawnFeesTransfer;
        } else {
            feePoolWeight = feePoolWeight - withdrawnFeesTransfer;
        }
        super._update(from, to, amount);
    }

    function onERC1155Received(
        address operator,
        address from,
        uint256 id,
        uint256 value,
        bytes calldata data
    ) external override returns(bytes4) {
         if (operator == address(this)) {
            return this.onERC1155Received.selector;
        }
        return 0x0;
    }

    function onERC1155BatchReceived(
        address operator,
        address from,
        uint256[] calldata ids,
        uint256[] calldata values,
        bytes calldata data
    ) external override returns(bytes4) {
        if (operator == address(this) && from == address(0)) {
            return this.onERC1155BatchReceived.selector;
        }
        return 0x0;
    }

    function supportsInterface(bytes4 interfaceId) public view virtual override returns (bool) {
        return interfaceId == type(IERC1155Receiver).interfaceId || 
               interfaceId == type(IERC165).interfaceId;
    }

    function getFeePoolWeight() external view returns (uint256) {
        return feePoolWeight;
    }
}
