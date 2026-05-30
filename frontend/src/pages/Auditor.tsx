import { useState } from "react";
import {
  useAccount,
  usePublicClient,
  useWalletClient,
} from "wagmi";
import { FheTypes } from "@cofhe/sdk";
import { CONTRACT_ADDRESS } from "../lib/config";
import { SOLVENCY_ABI } from "../lib/abi";
import { getCofheClient } from "../lib/cofhe";

export default function Auditor() {
  const { isConnected } = useAccount();
  const publicClient = usePublicClient();
  const { data: walletClient } = useWalletClient();

  const [totals, setTotals] = useState<{ assets: bigint; liab: bigint } | null>(
    null
  );
  const [err, setErr] = useState<string>("");
  const [busy, setBusy] = useState(false);

  async function decryptTotals() {
    if (!publicClient || !walletClient) return;
    setBusy(true);
    setErr("");
    setTotals(null);
    try {
      const client = await getCofheClient(publicClient as never, walletClient as never);
      const [assetsHandle, liabHandle] = (await publicClient.readContract({
        address: CONTRACT_ADDRESS,
        abi: SOLVENCY_ABI,
        functionName: "getTotals",
      })) as [`0x${string}`, `0x${string}`];

      const assets = await client
        .decryptForView(BigInt(assetsHandle), FheTypes.Uint64)
        .execute();
      const liab = await client
        .decryptForView(BigInt(liabHandle), FheTypes.Uint64)
        .execute();
      setTotals({ assets: BigInt(assets as any), liab: BigInt(liab as any) });
    } catch (e: any) {
      setErr(
        "Could not decrypt — your account is likely not an authorized auditor. " +
          (e?.shortMessage ?? e?.message ?? "")
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <h1 className="page-title">Auditor View</h1>
      <p className="muted">
        Authorized auditors (granted via <code>grantAuditor</code>) can decrypt the
        aggregate totals for verification. Everyone else only sees the public
        solvency bit.
      </p>

      {!isConnected && (
        <div className="notice">Connect the auditor wallet to attempt decryption.</div>
      )}

      <button className="btn" disabled={busy || !isConnected} onClick={decryptTotals}>
        {busy ? "Decrypting…" : "Decrypt aggregate totals"}
      </button>

      {totals && (
        <div className="grid" style={{ marginTop: 20 }}>
          <div className="card">
            <div className="card-label">Total assets</div>
            <div className="card-value">{totals.assets.toString()}</div>
          </div>
          <div className="card">
            <div className="card-label">Total liabilities</div>
            <div className="card-value">{totals.liab.toString()}</div>
          </div>
          <div className="card">
            <div className="card-label">Margin</div>
            <div className="card-value">
              {(totals.assets - totals.liab).toString()}
            </div>
          </div>
        </div>
      )}

      {err && <div className="notice error">{err}</div>}
    </div>
  );
}
