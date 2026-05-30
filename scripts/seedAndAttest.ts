import hre from "hardhat";
import { ethers } from "hardhat";
import { Encryptable } from "@cofhe/sdk";
import * as fs from "fs";
import * as path from "path";

// Seeds the deployed SolvencyAttestor with sample encrypted balances,
// runs attest(), then reveals the solvency bit on-chain. Use as a keeper
// step or a one-off demo populator.
async function main() {
  const deploymentFile = path.join(__dirname, "..", "deployments", `${hre.network.name}.json`);
  if (!fs.existsSync(deploymentFile)) {
    throw new Error(`No deployment found for ${hre.network.name}. Run deploy first.`);
  }
  const { address } = JSON.parse(fs.readFileSync(deploymentFile, "utf8"));
  console.log("Using SolvencyAttestor at", address);

  const [issuer] = await ethers.getSigners();
  const contract = await ethers.getContractAt("SolvencyAttestor", address, issuer);

  const client = await hre.cofhe.createClientWithBatteries(issuer);

  // Sample data (scaled units, e.g. thousands of USD). Assets >= liabilities.
  const assets = [1_200_000n, 800_000n, 500_000n]; // total 2,500,000
  const liabilities = [1_500_000n, 700_000n]; // total 2,200,000

  console.log("Encrypting + submitting assets...");
  const encAssets = await client.encryptInputs(assets.map((a) => Encryptable.uint64(a))).execute();
  await (await contract.submitAssets(encAssets)).wait();

  console.log("Encrypting + submitting liabilities...");
  const encLiabs = await client.encryptInputs(liabilities.map((l) => Encryptable.uint64(l))).execute();
  await (await contract.submitLiabilities(encLiabs)).wait();

  console.log("Attesting...");
  await (await contract.attest()).wait();

  const handle = await contract.getSolvent();
  console.log("Solvency handle:", handle.toString());

  console.log("Revealing solvency bit (decryptForTx)...");
  const { decryptedValue, signature } = await client
    .decryptForTx(BigInt(handle))
    .withoutPermit()
    .execute();
  const solvent = decryptedValue === true || decryptedValue === 1n;
  await (await contract.publishSolvency(solvent, signature)).wait();

  const latest = await contract.latestAttestation();
  console.log("Attestation revealed:", latest.revealed, "| solvent:", latest.solventResult);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
