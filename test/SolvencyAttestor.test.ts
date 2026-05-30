import hre from "hardhat";
import { CofheClient, Encryptable, FheTypes } from "@cofhe/sdk";
import { expect } from "chai";

describe("SolvencyAttestor", () => {
  async function deploy() {
    const [issuer, auditor, outsider] = await hre.ethers.getSigners();
    const Factory = await hre.ethers.getContractFactory("SolvencyAttestor");
    const contract = await Factory.deploy();
    await contract.waitForDeployment();
    return { contract, issuer, auditor, outsider };
  }

  async function submit(
    contract: any,
    client: CofheClient,
    assets: bigint[],
    liabilities: bigint[]
  ) {
    const encAssets = await client
      .encryptInputs(assets.map((a) => Encryptable.uint64(a)))
      .execute();
    await (await contract.submitAssets(encAssets)).wait();

    const encLiabs = await client
      .encryptInputs(liabilities.map((l) => Encryptable.uint64(l)))
      .execute();
    await (await contract.submitLiabilities(encLiabs)).wait();
  }

  it("attests SOLVENT when assets >= liabilities", async () => {
    const { contract, issuer } = await deploy();
    const client = await hre.cofhe.createClientWithBatteries(issuer);

    await submit(contract, client, [100n, 50n, 30n], [120n, 40n]); // 180 >= 160
    await (await contract.attest()).wait();

    const handle = await contract.getSolvent();
    const solvent = await client
      .decryptForView(BigInt(handle), FheTypes.Bool)
      .execute();
    expect(solvent).to.equal(true);
    expect(await contract.attestationsCount()).to.equal(1n);
  });

  it("attests INSOLVENT when assets < liabilities", async () => {
    const { contract, issuer } = await deploy();
    const client = await hre.cofhe.createClientWithBatteries(issuer);

    await submit(contract, client, [10n, 5n], [100n]); // 15 < 100
    await (await contract.attest()).wait();

    const handle = await contract.getSolvent();
    const solvent = await client
      .decryptForView(BigInt(handle), FheTypes.Bool)
      .execute();
    expect(solvent).to.equal(false);
  });

  it("keeps aggregate totals private to non-auditors but readable by auditors", async () => {
    const { contract, issuer, auditor, outsider } = await deploy();
    const issuerClient = await hre.cofhe.createClientWithBatteries(issuer);
    await submit(contract, issuerClient, [100n, 50n], [120n]); // assets 150, liab 120

    await (await contract.grantAuditor(auditor.address)).wait();
    await (await contract.attest()).wait();

    const [assetsHandle, liabHandle] = await contract.getTotals();

    // Auditor can decrypt the aggregate totals.
    const auditorClient = await hre.cofhe.createClientWithBatteries(auditor);
    const totalAssets = await auditorClient
      .decryptForView(BigInt(assetsHandle), FheTypes.Uint64)
      .execute();
    const totalLiab = await auditorClient
      .decryptForView(BigInt(liabHandle), FheTypes.Uint64)
      .execute();
    expect(totalAssets).to.equal(150n);
    expect(totalLiab).to.equal(120n);

    // An outsider (no ACL permission) must NOT be able to decrypt totals.
    const outsiderClient = await hre.cofhe.createClientWithBatteries(outsider);
    let failed = false;
    try {
      await outsiderClient
        .decryptForView(BigInt(assetsHandle), FheTypes.Uint64)
        .execute();
    } catch {
      failed = true;
    }
    expect(failed).to.equal(true);
  });

  it("publishes the solvency bit on-chain via decryptForTx", async () => {
    const { contract, issuer } = await deploy();
    const client = await hre.cofhe.createClientWithBatteries(issuer);
    await submit(contract, client, [200n], [100n]); // solvent
    await (await contract.attest()).wait();

    const handle = await contract.getSolvent();
    const { decryptedValue, signature } = await client
      .decryptForTx(BigInt(handle))
      .withoutPermit()
      .execute();

    await (await contract.publishSolvency(decryptedValue === 1n || decryptedValue === true, signature)).wait();

    const latest = await contract.latestAttestation();
    expect(latest.revealed).to.equal(true);
    expect(latest.solventResult).to.equal(true);
  });

  it("restricts submit/attest to the issuer", async () => {
    const { contract, outsider } = await deploy();
    const outsiderClient = await hre.cofhe.createClientWithBatteries(outsider);
    const enc = await outsiderClient
      .encryptInputs([Encryptable.uint64(1n)])
      .execute();
    await expect(
      contract.connect(outsider).submitAssets(enc)
    ).to.be.revertedWith("Not issuer");
  });
});
