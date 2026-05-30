import { useState } from "react";
import {
  useAccount,
  usePublicClient,
  useWalletClient,
  useWriteContract,
} from "wagmi";
import { Encryptable } from "@cofhe/sdk";
import { CONTRACT_ADDRESS } from "../lib/config";
import { SOLVENCY_ABI } from "../lib/abi";
import { getCofheClient } from "../lib/cofhe";

function parseList(s: string): bigint[] {
  return s
    .split(",")
    .map((x) => x.trim())
    .filter((x) => x.length > 0)
    .map((x) => BigInt(x));
}

export default function Issuer() {
  const { isConnected } = useAccount();
  const publicClient = usePublicClient();
  const { data: walletClient } = useWalletClient();
  const { writeContractAsync } = useWriteContract();

  const [assets, setAssets] = useState("1200000, 800000, 500000");
  const [liabilities, setLiabilities] = useState("1500000, 700000");
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  function push(line: string) {
    setLog((l) => [...l, line]);
  }

  async function runAttestation() {
    if (!publicClient || !walletClient) {
      push("Connect your wallet first.");
      return;
    }
    setBusy(true);
    setLog([]);
    try {
      const client = await getCofheClient(publicClient as never, walletClient as never);

      push("Encrypting assets…");
      const encAssets = await client
        .encryptInputs(parseList(assets).map((a) => Encryptable.uint64(a)))
        .execute();
      push("Submitting encrypted assets…");
      const tx1 = await writeContractAsync({
        address: CONTRACT_ADDRESS,
        abi: SOLVENCY_ABI,
        functionName: "submitAssets",
        args: [encAssets as never],
      });
      await publicClient.waitForTransactionReceipt({ hash: tx1 });

      push("Encrypting liabilities…");
      const encLiabs = await client
        .encryptInputs(parseList(liabilities).map((l) => Encryptable.uint64(l)))
        .execute();
      push("Submitting encrypted liabilities…");
      const tx2 = await writeContractAsync({
        address: CONTRACT_ADDRESS,
        abi: SOLVENCY_ABI,
        functionName: "submitLiabilities",
        args: [encLiabs as never],
      });
      await publicClient.waitForTransactionReceipt({ hash: tx2 });

      push("Attesting (FHE.add → FHE.gte on ciphertext)…");
      const tx3 = await writeContractAsync({
        address: CONTRACT_ADDRESS,
        abi: SOLVENCY_ABI,
        functionName: "attest",
      });
      await publicClient.waitForTransactionReceipt({ hash: tx3 });

      push("Reading encrypted solvency handle…");
      const handle = (await publicClient.readContract({
        address: CONTRACT_ADDRESS,
        abi: SOLVENCY_ABI,
        functionName: "getSolvent",
      })) as `0x${string}`;

      push("Revealing solvency bit (Threshold Network signature)…");
      const { decryptedValue, signature } = await client
        .decryptForTx(BigInt(handle))
        .withoutPermit()
        .execute();
      const solvent = BigInt(decryptedValue as any) === 1n;

      const tx4 = await writeContractAsync({
        address: CONTRACT_ADDRESS,
        abi: SOLVENCY_ABI,
        functionName: "publishSolvency",
        args: [solvent, signature as `0x${string}`],
      });
      await publicClient.waitForTransactionReceipt({ hash: tx4 });

      push(`Done. Published Solvent = ${solvent ? "YES ✓" : "NO ✗"}`);
    } catch (e: any) {
      push(`Error: ${e?.shortMessage ?? e?.message ?? String(e)}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <h1 className="page-title">Issuer Console</h1>
      <p className="muted">
        Submit encrypted balances and publish a fresh solvency attestation. Values
        are encrypted in your browser before they ever touch the chain.
      </p>

      {!isConnected && (
        <div className="notice">Connect your wallet (issuer account) to continue.</div>
      )}

      <label className="field">
        <span>Asset components (comma-separated)</span>
        <input value={assets} onChange={(e) => setAssets(e.target.value)} />
      </label>
      <label className="field">
        <span>Liability components (comma-separated)</span>
        <input
          value={liabilities}
          onChange={(e) => setLiabilities(e.target.value)}
        />
      </label>

      <button className="btn" disabled={busy || !isConnected} onClick={runAttestation}>
        {busy ? "Working…" : "Generate Attestation"}
      </button>

      {log.length > 0 && (
        <div className="logbox">
          {log.map((l, i) => (
            <div key={i} className="logline">
              {l}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
