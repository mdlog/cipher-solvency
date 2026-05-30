import { createCofheConfig, createCofheClient } from "@cofhe/sdk/web";
import { chains } from "@cofhe/sdk/chains";
import type { CofheClient } from "@cofhe/sdk";
import type { PublicClient, WalletClient } from "viem";

let client: CofheClient | null = null;

// Lazily create + connect a single CoFHE client for the app.
export async function getCofheClient(
  publicClient: PublicClient,
  walletClient: WalletClient
): Promise<CofheClient> {
  if (!client) {
    const config = createCofheConfig({ supportedChains: [chains.arbSepolia] });
    client = createCofheClient(config);
  }
  if (!client.connected) {
    await client.connect(publicClient as never, walletClient as never);
    await client.permits.getOrCreateSelfPermit();
  }
  return client;
}

export function resetCofheClient() {
  client = null;
}
