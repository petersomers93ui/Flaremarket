const hre = require("hardhat");

async function main() {
  const collateral = process.env.FLAREWEATHER_COLLATERAL_ADDRESS;
  if (!collateral || !hre.ethers.utils.isAddress(collateral)) {
    throw new Error("Set FLAREWEATHER_COLLATERAL_ADDRESS to an approved token contract on the selected network.");
  }

  const ContractF = await hre.ethers.getContractFactory("FlareWeatherMarketFactory");
  const contr = await ContractF.deploy(collateral);
  await contr.deployed();

  console.log(
    "FlareWeatherMarketFactory deployed to: %saddress/%s",
    hre.network.config.explorer,
    contr.address
  );
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });


  