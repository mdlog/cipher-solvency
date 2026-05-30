import hre from "hardhat";
import { ethers } from "hardhat";
import * as fs from "fs";
import * as path from "path";

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying SolvencyAttestor with:", deployer.address);
  console.log("Network:", hre.network.name);

  const Factory = await ethers.getContractFactory("SolvencyAttestor");
  const contract = await Factory.deploy();
  await contract.waitForDeployment();
  const address = await contract.getAddress();
  console.log("SolvencyAttestor deployed at:", address);

  const outDir = path.join(__dirname, "..", "deployments");
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, `${hre.network.name}.json`);
  fs.writeFileSync(
    outFile,
    JSON.stringify(
      { network: hre.network.name, address, deployer: deployer.address, deployedAt: new Date().toISOString() },
      null,
      2
    )
  );
  console.log("Wrote deployment info to", outFile);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
