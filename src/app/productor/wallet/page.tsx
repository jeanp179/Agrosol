import { WalletSettings } from "@/components/solana/wallet-settings";
import { requireRole } from "@/lib/auth";
import { getMyWallet } from "@/lib/data/wallets";

export const metadata = { title: "Mi wallet" };

export default async function Page() {
  await requireRole("producer");
  return <WalletSettings role="producer" linked={await getMyWallet()} />;
}
