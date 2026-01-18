const hre = require("hardhat");

async function main() {
  console.log("🚀 Deploying SimpleToken contract...\n");

  const SimpleToken = await hre.ethers.getContractFactory("SimpleToken");
  
  const name = "MyToken";
  const symbol = "MTK";
  const decimals = 18;
  const initialSupply = hre.ethers.parseUnits("1000000", decimals); 
  
  console.log(`Deploying ${name} (${symbol})...`);
  console.log(`Initial Supply: 1,000,000 tokens\n`);
  
  const token = await SimpleToken.deploy(name, symbol, decimals, initialSupply);
  
  await token.waitForDeployment();
  
  const contractAddress = await token.getAddress();
  
  console.log("✅ SimpleToken deployed successfully!");
  console.log("📍 Contract Address:", contractAddress);
  console.log("\n🔧 Testing contract...");
  
  const [deployer] = await hre.ethers.getSigners();
  console.log("Deployer address:", deployer.address);
  
  const balance = await token.balanceOf(deployer.address);
  console.log("Deployer balance:", hre.ethers.formatUnits(balance, decimals), symbol);
  
  const tokenInfo = await token.getTokenInfo();
  console.log("\n📊 Token Information:");
  console.log("  Name:", tokenInfo[0]);
  console.log("  Symbol:", tokenInfo[1]);
  console.log("  Decimals:", tokenInfo[2]);
  console.log("  Total Supply:", hre.ethers.formatUnits(tokenInfo[3], decimals));
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("❌ Error:", error);
    process.exit(1);
  });
