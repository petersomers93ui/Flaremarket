require('@nomiclabs/hardhat-ethers');
module.exports = {
 solidity: {version:'0.8.26',settings:{evmVersion:'london',optimizer:{enabled:true,runs:200},viaIR:true}},
 networks:{hardhat:{},coston2:{url:'https://coston2-api.flare.network/ext/C/rpc',chainId:114,accounts:[]}}
};
