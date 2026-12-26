export type EvmChainKey = "ink" | "base" | "ethereum";

export interface EvmChainConfig {
  id: EvmChainKey;
  chainIdHex: string;
  name: string;
  rpcUrl: string;
  explorerTx: string;
  nativeSymbol: string;
  tokens: Record<"USDC" | "USDT", { address: string; decimals: number }>;
}

export const EVM_PAY_CHAINS: Record<EvmChainKey, EvmChainConfig> = {
  ink: {
    id: "ink",
    chainIdHex: "0xdef1",
    name: "Ink Mainnet",
    rpcUrl: "https://rpc-gel.inkonchain.com",
    explorerTx: "https://explorer.inkonchain.com/tx/",
    nativeSymbol: "ETH",
    tokens: {
      USDC: { address: "0x2d270e6886d130d724215a266106e6832161eaed", decimals: 6 },
      USDT: { address: "0x0200c29006150606b650577bbe7b6248f58470c1", decimals: 6 },
    },
  },
  base: {
    id: "base",
    chainIdHex: "0x2105",
    name: "Base Mainnet",
    rpcUrl: "https://mainnet.base.org",
    explorerTx: "https://basescan.org/tx/",
    nativeSymbol: "ETH",
    tokens: {
      USDC: { address: "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913", decimals: 6 },
      USDT: { address: "0xfde4c96c8593536e31f229ea8f37b2ada2699bb2", decimals: 6 },
    },
  },
  ethereum: {
    id: "ethereum",
    chainIdHex: "0x1",
    name: "Ethereum Mainnet",
    rpcUrl: "https://ethereum-rpc.publicnode.com",
    explorerTx: "https://etherscan.io/tx/",
    nativeSymbol: "ETH",
    tokens: {
      USDC: { address: "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48", decimals: 6 },
      USDT: { address: "0xdac17f958d2ee523a2206206994597c13d831ec7", decimals: 6 },
    },
  },
};

interface Eip1193Provider {
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
}

function getInjectedProvider(): Eip1193Provider | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { ethereum?: Eip1193Provider };
  return w.ethereum || null;
}

function toBaseUnits(amount: number, decimals: number): bigint {
  const factor = Math.pow(10, Math.min(decimals, 8));
  const scaled = BigInt(Math.ceil(amount * factor));
  const extra = decimals - Math.min(decimals, 8);
  return extra > 0 ? scaled * (BigInt(10) ** BigInt(extra)) : scaled;
}

function encodeErc20Transfer(to: string, amountUnits: bigint): string {
  const cleanTo = to.toLowerCase().replace(/^0x/, "").padStart(64, "0");
  const amtHex = amountUnits.toString(16).padStart(64, "0");
  return `0xa9059cbb${cleanTo}${amtHex}`;
}

export async function sendEvmPayment(params: {
  chain: EvmChainKey;
  currency: "ETH" | "USDC" | "USDT";
  to: string;
  amount: number;
}): Promise<{ txHash: string; from: string }> {
  const provider = getInjectedProvider();
  if (!provider) {
    throw new Error("No EVM wallet detected in browser. Install MetaMask / Rabby or paste a tx hash manually.");
  }

  const cfg = EVM_PAY_CHAINS[params.chain];
  const accounts = (await provider.request({ method: "eth_requestAccounts" })) as string[];
  const from = accounts?.[0];
  if (!from) throw new Error("Wallet account access was rejected.");

  try {
    await provider.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: cfg.chainIdHex }],
    });
  } catch (err: unknown) {
    const code = (err as { code?: number })?.code;
    if (code === 4902 && params.chain === "ink") {
      await provider.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: cfg.chainIdHex,
            chainName: cfg.name,
            nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
            rpcUrls: [cfg.rpcUrl],
            blockExplorerUrls: ["https://explorer.inkonchain.com"],
          },
        ],
      });
    } else if (code === 4902 && params.chain === "base") {
      await provider.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: cfg.chainIdHex,
            chainName: cfg.name,
            nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
            rpcUrls: [cfg.rpcUrl],
            blockExplorerUrls: ["https://basescan.org"],
          },
        ],
      });
    } else {
      throw err;
    }
  }

  let txHash: string;
  if (params.currency === "ETH") {
    const wei = toBaseUnits(params.amount, 18);
    txHash = (await provider.request({
      method: "eth_sendTransaction",
      params: [
        {
          from,
          to: params.to,
          value: `0x${wei.toString(16)}`,
        },
      ],
    })) as string;
  } else {
    const token = cfg.tokens[params.currency];
    const units = toBaseUnits(params.amount, token.decimals);
    const data = encodeErc20Transfer(params.to, units);
    txHash = (await provider.request({
      method: "eth_sendTransaction",
      params: [
        {
          from,
          to: token.address,
          data,
        },
      ],
    })) as string;
  }

  if (!txHash || !/^0x[a-fA-F0-9]{64}$/.test(txHash)) {
    throw new Error("Wallet did not return a valid transaction hash.");
  }

  return { txHash, from };
}
