import { NavLink, Route, Routes } from "react-router-dom";
import { useAccount, useConnect, useDisconnect } from "wagmi";
import { injected } from "wagmi/connectors";
import Dashboard from "./pages/Dashboard";
import Issuer from "./pages/Issuer";
import Auditor from "./pages/Auditor";

function ConnectButton() {
  const { address, isConnected } = useAccount();
  const { connect } = useConnect();
  const { disconnect } = useDisconnect();

  if (isConnected && address) {
    return (
      <button className="btn ghost" onClick={() => disconnect()}>
        {address.slice(0, 6)}…{address.slice(-4)}
      </button>
    );
  }
  return (
    <button className="btn" onClick={() => connect({ connector: injected() })}>
      Connect Wallet
    </button>
  );
}

export default function App() {
  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="logo">◈</span>
          <div>
            <div className="brand-name">Cipher Solvency</div>
            <div className="brand-sub">Private Proof-of-Solvency · Fhenix CoFHE</div>
          </div>
        </div>
        <nav className="nav">
          <NavLink to="/" end>
            Dashboard
          </NavLink>
          <NavLink to="/issuer">Issuer</NavLink>
          <NavLink to="/auditor">Auditor</NavLink>
        </nav>
        <ConnectButton />
      </header>

      <main className="main">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/issuer" element={<Issuer />} />
          <Route path="/auditor" element={<Auditor />} />
        </Routes>
      </main>

      <footer className="footer">
        <span>
          Prove assets ≥ liabilities without revealing amounts. Only a single
          encrypted bit (Solvent: yes/no) is published on-chain.
        </span>
      </footer>
    </div>
  );
}
