"use client";
/**
 * Optional wallet connect (issue 21). On Android Chrome it registers Mobile Wallet
 * Adapter, so Phantom or Solflare open with the Reddi-REDD name and icon; on desktop
 * any Wallet Standard extension appears. Connecting only shows which devnet address
 * is here: runs on this site are still paid by the demo wallet, and nothing is signed.
 */
import { useEffect, useState } from "react";
import { getWallets } from "@wallet-standard/app";
import type { Wallet, WalletAccount } from "@wallet-standard/base";
import { StandardConnect, StandardDisconnect, type StandardConnectFeature, type StandardDisconnectFeature } from "@wallet-standard/features";

const DEVNET = "solana:devnet";

type Platform = "android" | "ios" | "other";

function platform(): Platform {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "other";
}

const canConnect = (w: Wallet) => StandardConnect in w.features && w.chains.some((c) => c.startsWith("solana:"));
const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

/** onAddress hears the connected address (or null), so the page can offer "Check my wallet" (issue #61). */
export function WalletConnect({ onAddress }: { onAddress?: (address: string | null) => void } = {}) {
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [os, setOs] = useState<Platform>("other");
  const [picking, setPicking] = useState(false);
  const [connected, setConnected] = useState<{ wallet: Wallet; account: WalletAccount } | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    const p = platform();
    setOs(p);
    let off = () => {};
    (async () => {
      if (p === "android") {
        // Loaded only where it can work: MWA for web is supported on Android Chrome.
        const mwa = await import("@solana-mobile/wallet-standard-mobile");
        mwa.registerMwa({
          appIdentity: { name: "Reddi-REDD", uri: window.location.origin, icon: "/icon.svg" },
          authorizationCache: mwa.createDefaultAuthorizationCache(),
          chains: [DEVNET],
          chainSelector: mwa.createDefaultChainSelector(),
          onWalletNotFound: mwa.createDefaultWalletNotFoundHandler(),
        });
      }
      const api = getWallets();
      const sync = () => setWallets(api.get().filter(canConnect));
      sync();
      const a = api.on("register", sync);
      const b = api.on("unregister", sync);
      off = () => (a(), b());
    })();
    return () => off();
  }, []);

  async function connect(wallet: Wallet) {
    setPicking(false);
    setNote(null);
    try {
      const { accounts } = await (wallet.features as StandardConnectFeature)[StandardConnect].connect();
      const account = accounts[0];
      if (!account) return setNote("The wallet returned no account. Nothing was hired or paid.");
      if (!account.chains.includes(DEVNET)) {
        return setNote(`${wallet.name} did not offer a Solana devnet account. This site settles on devnet only; switch the wallet to devnet and try again.`);
      }
      setConnected({ wallet, account });
      onAddress?.(account.address);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setNote(/reject|declin|cancel|denied/i.test(msg) ? "You declined the connection in your wallet. That's fine: nothing was hired or paid." : `The wallet did not connect (${msg.slice(0, 120)}). Nothing was hired or paid.`);
    }
  }

  async function disconnect() {
    const w = connected?.wallet;
    setConnected(null);
    onAddress?.(null);
    if (w && StandardDisconnect in w.features) await (w.features as StandardDisconnectFeature)[StandardDisconnect].disconnect().catch(() => {});
  }

  if (connected) {
    return (
      <div className="wallet">
        <span className="wallet-addr mono">{short(connected.account.address)}</span>
        <span className="wallet-net">Solana devnet · test settlement</span>
        <button className="wallet-btn" onClick={disconnect}>Disconnect</button>
      </div>
    );
  }

  return (
    <div className="wallet">
      {wallets.length > 0 && (
        <button className="wallet-btn" onClick={() => (wallets.length === 1 ? connect(wallets[0]!) : setPicking((v) => !v))}>
          Connect wallet
        </button>
      )}
      {picking && (
        <div className="wallet-list">
          {wallets.map((w) => (
            <button key={w.name} onClick={() => connect(w)}>
              <img src={w.icon} alt="" width={18} height={18} /> {w.name}
            </button>
          ))}
        </div>
      )}
      {os === "ios" && (
        <p className="hint">Mobile Wallet Adapter isn&apos;t available on iPhone or iPad. You can still run every brief here, since our demo wallet pays. To connect a wallet, open this page in Phantom or Solflare&apos;s in-app browser, or on a desktop.</p>
      )}
      {os !== "ios" && wallets.length === 0 && os === "other" && (
        <p className="hint">No Solana wallet found in this browser. You don&apos;t need one: our demo wallet pays for every run.</p>
      )}
      {note && <p className="error">{note}</p>}
      {wallets.length > 0 && !note && <p className="hint">Optional. Runs here are paid by our devnet demo wallet; connecting shows your devnet address and signs nothing.</p>}
    </div>
  );
}
