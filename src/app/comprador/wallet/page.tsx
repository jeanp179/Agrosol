import { Wallet } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { requireRole } from "@/lib/auth";

export default async function Page() {
  // Verificación por página (no basta el layout: Next renderiza layout y página en paralelo).
  await requireRole("buyer");
  return (
    <>
      <PageHeader
        title="Mi wallet"
        description="Conecta y vincula tu wallet de Solana para pagar en USDC."
      />
      <EmptyState icon={Wallet} title="Nada por aquí todavía" description="La vinculación de wallet se construye en la tarea 15." />
    </>
  );
}
