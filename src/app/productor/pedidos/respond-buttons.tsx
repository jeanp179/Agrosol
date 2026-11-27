"use client";

import { useState, useTransition } from "react";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { respondToSupplierOrder } from "./actions";

/** Aceptar / Rechazar. Rechazar pide confirmación explícita antes de enviar. */
export function RespondButtons({ supplierOrderId, releaseText }: { supplierOrderId: string; releaseText: string }) {
  const [pending, startTransition] = useTransition();
  const [confirmingReject, setConfirmingReject] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function respond(accept: boolean) {
    setError(null);
    startTransition(async () => {
      const r = await respondToSupplierOrder({ supplierOrderId, accept });
      if (!r.ok) setError(r.error);
      setConfirmingReject(false);
    });
  }

  if (confirmingReject) {
    return (
      <div role="alertdialog" aria-label="Confirmar rechazo" className="w-full space-y-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
        <p className="text-sm">
          <strong>¿Rechazar este pedido?</strong> Se liberarán {releaseText} de tu inventario y el comprador verá que esta
          parte quedó fuera. No se puede deshacer.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="destructive" onClick={() => respond(false)} disabled={pending}>
            {pending ? "Rechazando…" : "Sí, rechazar"}
          </Button>
          <Button variant="outline" onClick={() => setConfirmingReject(false)} disabled={pending}>
            Cancelar
          </Button>
        </div>
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      </div>
    );
  }

  return (
    <div className="w-full space-y-2">
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => respond(true)} disabled={pending} className="flex-1">
          <Check aria-hidden />
          {pending ? "Guardando…" : "Aceptar"}
        </Button>
        <Button variant="outline" onClick={() => setConfirmingReject(true)} disabled={pending} className="flex-1">
          <X aria-hidden />
          Rechazar
        </Button>
      </div>
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}
