import { notFound } from "next/navigation";
import { ClientOnly } from "@/components/common/client-only";
import { PageHeader } from "@/components/common/page-header";
import { SolanaProvider } from "@/components/solana/solana-provider";
import { WalletPlaceholder } from "@/components/solana/wallet-placeholder";
import { SmokeTest } from "./smoke-test";

export const metadata = { title: "Prueba de humo Solana", robots: { index: false } };

/** Página de desarrollo. Se oculta en el despliegue de producción de Vercel. */
export default function SmokePage() {
  if (process.env.VERCEL_ENV === "production") notFound();

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-8">
      <PageHeader
        title="Prueba de humo · Solana Devnet"
        description="Conectar wallet, ver saldo USDC y enviar una transacción real de 0.01 USDC con memo."
      />
      <SolanaProvider>
        {/* La wallet solo existe en el navegador: el servidor dibuja un placeholder estable */}
        <ClientOnly fallback={<WalletPlaceholder />}>
          <SmokeTest />
        </ClientOnly>
      </SolanaProvider>
    </main>
  );
}
