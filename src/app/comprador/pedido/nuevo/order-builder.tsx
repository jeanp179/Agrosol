"use client";

import { useRouter } from "next/navigation";
import { useId, useLayoutEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { CircleAlert, Minus, Plus, ShoppingBasket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDate, formatUSD } from "@/lib/format";
import { combineOffers, sortOffers } from "@/lib/orders/combine";
import { centsToText, lineTotalCents, milliToText, parseDecimal, PRICE_SCALE, QTY_SCALE } from "@/lib/orders/money";
import { cn } from "@/lib/utils";
import { quantitySchema } from "@/lib/validation/decimal";
import { createOrder } from "../actions";

export type BuilderOffer = {
  id: string;
  price: string; // "0.55"
  available: string; // "20.000"
  reserved: string;
  harvestDate: string;
  producerName: string;
  canton: string | null;
};

type Props = {
  product: { id: string; name: string; unit: string };
  offers: BuilderOffer[];
  initialQuantity: string;
};

/** Texto de cantidad → milésimas, o null si es inválido. "" y "0" = no incluida (0). */
function qtyToMilli(text: string): bigint | null {
  const t = text.trim();
  if (t === "" || /^0+([.,]0*)?$/.test(t)) return 0n;
  const r = quantitySchema.safeParse(t);
  return r.success ? parseDecimal(r.data, QTY_SCALE) : null;
}

/** Next 16 oculta (no desmonta) la página anterior: al ocultarse remontamos para empezar de cero. */
export function OrderBuilder(props: Props) {
  const [key, setKey] = useState(0);
  useLayoutEffect(() => () => setKey((k) => k + 1), []);
  return <OrderBuilderInner key={key} {...props} />;
}

function OrderBuilderInner({ product, offers, initialQuantity }: Props) {
  const router = useRouter();
  const uid = useId();
  const [pending, startTransition] = useTransition();
  const keyRef = useRef<string | null>(null); // idempotency key: se crea al primer clic y se reutiliza
  const [error, setError] = useState<string | null>(null);

  // Ofertas con números exactos (bigint), ordenadas como las ordena el algoritmo
  const parsed = sortOffers(
    offers.map((o) => ({
      ...o,
      listingId: o.id,
      priceCents: parseDecimal(o.price, PRICE_SCALE),
      freeMilli: parseDecimal(o.available, QTY_SCALE) - parseDecimal(o.reserved, QTY_SCALE),
    })),
  );

  const propose = (requestedText: string): Record<string, string> => {
    const req = qtyToMilli(requestedText);
    if (!req) return {};
    const { parts } = combineOffers(parsed, req);
    return Object.fromEntries(parts.map((p) => [p.listingId, milliToText(p.qtyMilli)]));
  };

  const [requested, setRequested] = useState(initialQuantity);
  const [proposedFor, setProposedFor] = useState(initialQuantity); // cantidad para la que se hizo la propuesta
  const [qty, setQty] = useState<Record<string, string>>(() => propose(initialQuantity));

  const requestedMilli = qtyToMilli(proposedFor) ?? 0n;
  const rows = parsed.map((o) => {
    const text = qty[o.id] ?? "";
    const milli = qtyToMilli(text);
    const rowError =
      milli === null ? "Cantidad inválida" : milli > o.freeMilli ? `Máximo ${milliToText(o.freeMilli)} ${product.unit}` : null;
    const subtotal = milli && !rowError ? lineTotalCents(o.priceCents, milli) : 0n;
    return { ...o, text, milli: milli ?? 0n, rowError, subtotal, included: !!milli && milli > 0n };
  });
  const included = rows.filter((r) => r.included);
  const totalMilli = included.reduce((s, r) => s + r.milli, 0n);
  const totalCents = included.reduce((s, r) => s + r.subtotal, 0n);
  const stockMilli = parsed.reduce((s, o) => s + o.freeMilli, 0n);
  const hasRowErrors = rows.some((r) => r.rowError);
  const producers = new Set(included.map((r) => r.producerName)).size;

  function onPropose(e: FormEvent) {
    e.preventDefault();
    if (qtyToMilli(requested) === null || qtyToMilli(requested) === 0n) {
      setError("Escribe una cantidad válida mayor que 0 (ej. 50 o 12,5).");
      return;
    }
    setError(null);
    setProposedFor(requested);
    setQty(propose(requested));
  }

  function setRow(id: string, text: string) {
    setQty((q) => ({ ...q, [id]: text }));
  }

  function addRow(id: string, freeMilli: bigint) {
    const missing = requestedMilli - totalMilli;
    const take = missing > 0n ? (missing < freeMilli ? missing : freeMilli) : freeMilli;
    setRow(id, milliToText(take));
  }

  function confirm() {
    if (pending || included.length === 0 || hasRowErrors) return;
    keyRef.current ??= crypto.randomUUID(); // mismo key en doble clic y reintentos ⇒ un solo pedido
    const idempotencyKey = keyRef.current;
    const items = included.map((r) => ({ listingId: r.id, quantity: milliToText(r.milli) }));
    setError(null);
    startTransition(async () => {
      const result = await createOrder({ idempotencyKey, items }); // si sale bien, redirige al detalle
      if (result?.error) {
        setError(result.error);
        if (result.kind === "stock") router.refresh(); // recargar ofertas con el inventario actual
      }
    });
  }

  return (
    <div className="space-y-6">
      <form onSubmit={onPropose} className="flex flex-wrap items-end gap-3 rounded-xl bg-card p-5 shadow-card md:p-6">
        <div className="space-y-1.5">
          <Label htmlFor={`${uid}-qty`}>¿Cuántos {product.unit} de {product.name.toLowerCase()} necesitas?</Label>
          <Input
            id={`${uid}-qty`}
            name="cantidad"
            inputMode="decimal"
            className="w-40"
            placeholder="Ej. 50"
            value={requested}
            onChange={(e) => setRequested(e.target.value)}
          />
        </div>
        <Button type="submit" variant="secondary" size="lg">
          Proponer combinación
        </Button>
        <p className="w-full text-xs text-muted-foreground">
          Tomamos primero las ofertas más baratas (y, a igual precio, la cosecha más fresca) hasta completar tu cantidad.
          Hay {milliToText(stockMilli)} {product.unit} disponibles en total.
        </p>
      </form>

      {requestedMilli > stockMilli && requestedMilli > 0n ? (
        <p role="alert" className="flex items-start gap-2 rounded-lg bg-accent p-3 text-sm text-accent-foreground">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          Solo hay {milliToText(stockMilli)} {product.unit} disponibles: la propuesta incluye todo lo que hay.
        </p>
      ) : null}

      <section aria-labelledby={`${uid}-title`} className="space-y-3">
        <h2 id={`${uid}-title`} className="text-lg font-medium tracking-[-0.01em]">
          Ofertas de {product.name.toLowerCase()} (de menor a mayor precio)
        </h2>
        <ul className="space-y-3">
          {rows.map((r) => (
            <li
              key={r.id}
              data-testid="offer-row"
              data-producer={r.producerName}
              className={cn(
                "grid gap-3 rounded-xl border p-4 transition-[background-color,border-color,opacity] duration-200 ease-out sm:grid-cols-[1fr_auto_auto] sm:items-center md:p-5",
                r.included ? "border-primary/45 bg-card" : "border-border bg-card/70 opacity-75",
              )}
            >
              <div>
                <p className="font-medium">
                  {r.producerName}
                  {r.canton ? <span className="font-normal text-muted-foreground"> · {r.canton}</span> : null}
                </p>
                <p className="text-sm text-muted-foreground">
                  {formatUSD(centsToText(r.priceCents))} / {product.unit} · {milliToText(r.freeMilli)} {product.unit} disponibles ·
                  cosecha {formatDate(r.harvestDate)}
                </p>
                {!r.included ? <p className="text-xs text-muted-foreground">No incluida en el pedido</p> : null}
                {r.included ? (
                  <div aria-hidden className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className="progress-fill h-full rounded-full bg-primary"
                      style={{ width: `${Math.min(100, requestedMilli > 0n ? Number((r.milli * 100n) / requestedMilli) : 0)}%` }}
                    />
                  </div>
                ) : null}
              </div>
              <div className="flex items-center gap-2">
                <Label htmlFor={`${uid}-${r.id}`} className="sr-only">
                  Cantidad de {r.producerName}
                </Label>
                <Input
                  id={`${uid}-${r.id}`}
                  inputMode="decimal"
                  className="w-24"
                  value={r.text}
                  placeholder="0"
                  aria-invalid={!!r.rowError}
                  onChange={(e) => setRow(r.id, e.target.value)}
                />
                <span className="text-sm text-muted-foreground">{product.unit}</span>
              </div>
              <div className="flex items-center justify-between gap-3 sm:justify-end">
                <span className="min-w-20 text-right font-medium tabular-nums" data-testid="row-subtotal">
                  {r.included && !r.rowError ? formatUSD(centsToText(r.subtotal)) : "—"}
                </span>
                {r.included ? (
                  <Button type="button" variant="outline" size="sm" onClick={() => setRow(r.id, "")}>
                    <Minus aria-hidden />
                    Quitar
                  </Button>
                ) : (
                  <Button type="button" variant="outline" size="sm" onClick={() => addRow(r.id, r.freeMilli)}>
                    <Plus aria-hidden />
                    Agregar
                  </Button>
                )}
              </div>
              {r.rowError ? <p className="text-sm text-destructive sm:col-span-3">{r.rowError}</p> : null}
            </li>
          ))}
        </ul>
      </section>

      <section className="sticky bottom-16 space-y-4 rounded-xl bg-card p-5 shadow-float md:bottom-4 md:p-6" aria-live="polite">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-sm text-muted-foreground" data-testid="summary">
            {milliToText(totalMilli)} {product.unit} de {producers} {producers === 1 ? "productor" : "productores"}
            {requestedMilli > 0n && totalMilli !== requestedMilli
              ? ` (pediste ${milliToText(requestedMilli)} ${product.unit})`
              : ""}
          </p>
          <p className="num text-3xl font-light tracking-[-0.03em] text-primary" data-testid="total">
            {formatUSD(centsToText(totalCents))}
          </p>
        </div>
        {requestedMilli > 0n ? (
          <div aria-hidden className="h-2.5 overflow-hidden rounded-full bg-muted">
            <div
              className="progress-fill h-full rounded-full bg-primary"
              style={{ width: `${Math.min(100, Number((totalMilli * 100n) / requestedMilli))}%` }}
            />
          </div>
        ) : null}
        {error ? (
          <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <Button size="lg" className="w-full" onClick={confirm} disabled={pending || included.length === 0 || hasRowErrors}>
          <ShoppingBasket aria-hidden />
          {pending
            ? "Creando pedido…"
            : included.length === 0
              ? "Agrega al menos un productor"
              : `Confirmar pedido · ${formatUSD(centsToText(totalCents))}`}
        </Button>
        <p className="text-xs text-muted-foreground">
          Se crea un solo pedido con un subpedido por productor. Cada productor lo acepta o rechaza; el pago en USDC
          (Devnet) va al final.
        </p>
      </section>
    </div>
  );
}
