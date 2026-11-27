import { Wallet } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";

export default function Page() {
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
