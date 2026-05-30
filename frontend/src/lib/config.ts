import { http, createConfig } from "wagmi";
import { arbitrumSepolia } from "wagmi/chains";
import { injected } from "wagmi/connectors";

export const wagmiConfig = createConfig({
  chains: [arbitrumSepolia],
  connectors: [injected()],
  transports: {
    [arbitrumSepolia.id]: http(
      import.meta.env.VITE_ARB_SEPOLIA_RPC ?? "https://sepolia-rollup.arbitrum.io/rpc"
    ),
  },
});

// Deployed SolvencyAttestor address. Set VITE_CONTRACT_ADDRESS in frontend/.env
// (filled in automatically after deployment).
export const CONTRACT_ADDRESS = (import.meta.env.VITE_CONTRACT_ADDRESS ??
  "0x0000000000000000000000000000000000000000") as `0x${string}`;

export const CHAIN = arbitrumSepolia;
