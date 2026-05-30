import { useReadContract } from "wagmi";
import { CONTRACT_ADDRESS } from "../lib/config";
import { SOLVENCY_ABI } from "../lib/abi";

function fmtTime(ts: bigint) {
  if (!ts) return "—";
  return new Date(Number(ts) * 1000).toLocaleString();
}

export default function Dashboard() {
  const { data: hasAttestation } = useReadContract({
    address: CONTRACT_ADDRESS,
    abi: SOLVENCY_ABI,
    functionName: "hasAttestation",
  });

  const { data: count } = useReadContract({
    address: CONTRACT_ADDRESS,
    abi: SOLVENCY_ABI,
    functionName: "attestationsCount",
  });

  const { data: latest } = useReadContract({
    address: CONTRACT_ADDRESS,
    abi: SOLVENCY_ABI,
    functionName: "latestAttestation",
    query: { enabled: Boolean(hasAttestation) },
  });

  const { data: issuer } = useReadContract({
    address: CONTRACT_ADDRESS,
    abi: SOLVENCY_ABI,
    functionName: "issuer",
  });

  const revealed = latest ? (latest as any)[2] : false;
  const solvent = latest ? (latest as any)[3] : false;
  const timestamp = latest ? (latest as any)[1] : 0n;

  let state: "none" | "pending" | "solvent" | "insolvent" = "none";
  if (hasAttestation) {
    if (!revealed) state = "pending";
    else state = solvent ? "solvent" : "insolvent";
  }

  return (
    <div className="page">
      <h1 className="page-title">Solvency Status</h1>
      <p className="muted">
        Live, verifiable proof that this entity holds assets ≥ liabilities —
        computed on encrypted data. No balances are ever exposed.
      </p>

      <div className={`badge-card ${state}`}>
        {state === "none" && <div className="badge-big">No attestation yet</div>}
        {state === "pending" && (
          <div className="badge-big">Attested · reveal pending…</div>
        )}
        {state === "solvent" && <div className="badge-big">SOLVENT ✓</div>}
        {state === "insolvent" && <div className="badge-big">INSOLVENT ✗</div>}
        <div className="badge-meta">
          Last attestation: {fmtTime(timestamp as bigint)}
        </div>
      </div>

      <div className="grid">
        <div className="card">
          <div className="card-label">Total attestations</div>
          <div className="card-value">{count ? count.toString() : "0"}</div>
        </div>
        <div className="card">
          <div className="card-label">Issuer</div>
          <div className="card-value mono">
            {issuer
              ? `${(issuer as string).slice(0, 8)}…${(issuer as string).slice(-6)}`
              : "—"}
          </div>
        </div>
        <div className="card">
          <div className="card-label">Contract</div>
          <div className="card-value mono">
            <a
              href={`https://sepolia.arbiscan.io/address/${CONTRACT_ADDRESS}`}
              target="_blank"
              rel="noreferrer"
            >
              {CONTRACT_ADDRESS.slice(0, 8)}…{CONTRACT_ADDRESS.slice(-6)}
            </a>
          </div>
        </div>
      </div>

      <div className="explain">
        <h3>How it works</h3>
        <ol>
          <li>The issuer submits each asset & liability as an encrypted value.</li>
          <li>
            The contract sums them and computes <code>assets ≥ liabilities</code>{" "}
            entirely on ciphertext.
          </li>
          <li>
            Only the resulting <strong>1 bit</strong> (solvent yes/no) is revealed.
            Amounts stay private; auditors may be granted selective access.
          </li>
        </ol>
      </div>
    </div>
  );
}
