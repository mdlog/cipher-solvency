# Cipher Solvency — Private Proof-of-Solvency on Fhenix CoFHE

Prove that an entity holds **assets ≥ liabilities** ("solvent") on-chain, **without ever revealing the amounts**. Balances are submitted encrypted, summed and compared entirely on ciphertext using Fully Homomorphic Encryption (FHE), and only a single bit — **Solvent: YES / NO** — is published publicly. Auditors can be granted selective access to decrypt the aggregate totals.

Built for the **Private By Design dApp Buildathon (Fhenix)** using the CoFHE stack on **Arbitrum Sepolia**.

> Like a scale that only lights up green ("enough") or red ("short") — without ever showing the weights on either side.

## Why FHE (and not plain ZK PoR)

Post-FTX, proof-of-reserves became a baseline expectation, but there is a dilemma:
- **Full disclosure** (per-asset / per-wallet balances) leaks strategy and exposure, invites front-running, and tips off competitors.
- **No disclosure** forces customers to trust blindly.
- **ZK-based PoR** exists but needs bespoke circuits per change and usually still exposes the aggregate total.

With FHE, aggregation and comparison happen directly inside the smart contract on data that stays encrypted. The revealed output is limited to the solvency boolean — even the totals can stay private (auditor-only).

## How it works

```
[Issuer] --encrypt(euint64[])--> submitAssets / submitLiabilities
                                         |
                          attest(): FHE.add(...) -> FHE.gte(...) -> ebool solvent
                                         |  FHE.allowGlobal(solvent)
                                         v
        decryptForTx(solvent) -> { plaintext bit, ThresholdNetwork signature }
                                         |
                          publishSolvency(bit, sig) -> FHE.publishDecryptResult
                                         v
                 Public dashboard reads the verified Solvent: YES/NO bit
```

**FHE operations used:** `FHE.asEuint64`, `FHE.add`, `FHE.gte`, `FHE.allowThis`, `FHE.allow`, `FHE.allowGlobal`, `FHE.publishDecryptResult`. No `div`/`sqrt` — low technical risk.

**Privacy invariants:**
- Asset/liability amounts are never decrypted to the public.
- Only the 1-bit solvency result is revealed publicly.
- Aggregate totals are decryptable only by `FHE.allow`-ed auditors.

## Repository layout

```
contracts/SolvencyAttestor.sol   # core FHE contract
test/SolvencyAttestor.test.ts    # solvent / insolvent / auditor / publish / access tests
scripts/deploy.ts                # deploy to Arbitrum Sepolia
scripts/seedAndAttest.ts         # seed sample data, attest, reveal (keeper step)
frontend/                        # React + Vite + wagmi + @cofhe/sdk dApp
```

## Contracts: build & test

```bash
npm install
npm run compile
npm test          # runs against the CoFHE mock coprocessor (no testnet needed)
npm run lint      # solhint
```

The `@cofhe/hardhat-plugin` automatically deploys mock CoFHE contracts before tests, so the full encrypt → store → compute → decrypt flow runs locally.

## Deploy to Arbitrum Sepolia

```bash
cp .env.example .env
# set PRIVATE_KEY (a funded Arbitrum Sepolia account)

npm run deploy:arb     # deploys SolvencyAttestor, writes deployments/arb-sepolia.json
npm run seed:arb       # submits sample balances, attests, and reveals the bit
```

## Frontend

```bash
cd frontend
cp .env.example .env   # set VITE_CONTRACT_ADDRESS to the deployed address
npm install
npm run dev            # http://localhost:5173
```

Pages:
- **Dashboard** (`/`) — public, no wallet needed. Big SOLVENT ✓ / ✗ badge, last attestation time, history count, links to Arbiscan.
- **Issuer** (`/issuer`) — connect the issuer wallet, enter asset/liability components, and run the full encrypt → submit → attest → reveal flow in one click.
- **Auditor** (`/auditor`) — connect an authorized auditor wallet to decrypt the aggregate totals (others are denied by the ACL).

## Tech stack

- Solidity `0.8.28` (evmVersion `cancun`) + `@fhenixprotocol/cofhe-contracts`
- Hardhat + `@cofhe/hardhat-plugin` (mock coprocessor for tests)
- `@cofhe/sdk` for client-side encryption / decryption
- React 18 + Vite + wagmi + viem

## License

MIT
