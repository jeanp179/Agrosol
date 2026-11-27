"use client";

import Link from "next/link";
import { useActionState, useId, useLayoutEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  createListingSchema,
  fieldErrors,
  photoError,
  updateListingSchema,
  type FieldErrors,
} from "@/lib/validation/listing";
import { createListing, updateListing, type ListingFormState } from "./actions";

type Product = { id: string; name: string; default_unit: string };

type Props = { today: string } & (
  | { mode: "create"; products: Product[] }
  | {
      mode: "edit";
      listing: {
        id: string;
        productName: string;
        unit: string;
        price_per_unit: number;
        qty_available: number;
        qty_reserved: number;
        harvest_date: string;
        available_until: string | null;
        status: "active" | "paused" | "sold_out";
      };
    }
);

const selectClass =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive";

function Field({ id, label, error, hint, children }: { id: string; label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

/**
 * Next 16 oculta (no desmonta) la página anterior con <Activity>, conservando el estado del formulario.
 * Al ocultarse, cambiamos la `key` ⇒ al volver, el formulario se monta de cero: en blanco al publicar
 * y con los valores actuales de la DB al editar (no los de un intento anterior).
 */
export function ListingForm(props: Props) {
  const [key, setKey] = useState(0);
  useLayoutEffect(() => () => setKey((k) => k + 1), []);
  return <ListingFormInner key={key} {...props} />;
}

function ListingFormInner(props: Props) {
  const action = props.mode === "create" ? createListing : updateListing.bind(null, props.listing.id);
  const [state, formAction, pending] = useActionState<ListingFormState, FormData>(action, {});
  const [clientErrors, setClientErrors] = useState<FieldErrors>({});
  // IDs únicos por instancia: Next mantiene páginas ocultas en el DOM (Activity) y un id repetido
  // haría que una etiqueta enfoque el campo de la página oculta.
  const uid = useId();
  const fid = (name: string) => `${uid}-${name}`;
  const [unit, setUnit] = useState(props.mode === "edit" ? props.listing.unit : "kg");

  const today = props.today;
  const v = state.values ?? {};
  const initial: Record<string, string> =
    props.mode === "edit"
      ? {
          price_per_unit: String(props.listing.price_per_unit),
          qty_available: String(props.listing.qty_available),
          harvest_date: props.listing.harvest_date,
          available_until: props.listing.available_until ?? "",
          status: props.listing.status === "sold_out" ? "paused" : props.listing.status,
        }
      : { product_id: "", price_per_unit: "", qty_available: "", harvest_date: today, available_until: "" };
  const val = (k: string) => v[k] ?? initial[k] ?? "";
  const errors: FieldErrors = { ...state.fieldErrors, ...clientErrors };

  // Validación inmediata en el cliente con el mismo esquema Zod; el servidor vuelve a validar.
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    const fd = new FormData(e.currentTarget);
    const data = Object.fromEntries([...fd.entries()].filter(([, x]) => typeof x === "string")) as Record<string, string>;
    const parsed = (props.mode === "create" ? createListingSchema : updateListingSchema).safeParse(data);
    const photo = fd.get("photo");
    const pErr = photoError(photo instanceof File ? photo : null);
    const next: FieldErrors = parsed.success ? {} : fieldErrors(parsed.error);
    if (pErr) next.photo = pErr;
    setClientErrors(next);
    if (Object.keys(next).length) e.preventDefault();
  }

  return (
    <form action={formAction} onSubmit={onSubmit} noValidate className="max-w-xl space-y-5">
      {props.mode === "create" ? (
        <Field id={fid("product_id")} label="Producto" error={errors.product_id}>
          <select
            id={fid("product_id")}
            name="product_id"
            defaultValue={val("product_id")}
            className={selectClass}
            aria-invalid={!!errors.product_id}
            onChange={(e) => setUnit(props.products.find((p) => p.id === e.target.value)?.default_unit ?? "kg")}
          >
            <option value="">Elige un producto…</option>
            {props.products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
      ) : (
        <p className="text-sm">
          Producto: <strong>{props.listing.productName}</strong>
        </p>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <Field id={fid("price_per_unit")} label={`Precio por ${unit} (USD)`} error={errors.price_per_unit} hint="Ej. 0,55 o 0.55">
          <Input id={fid("price_per_unit")} name="price_per_unit" inputMode="decimal" defaultValue={val("price_per_unit")} aria-invalid={!!errors.price_per_unit} />
        </Field>
        <Field
          id={fid("qty_available")}
          label={`Cantidad total (${unit})`}
          error={errors.qty_available}
          hint={props.mode === "edit" && props.listing.qty_reserved > 0 ? `Hay ${props.listing.qty_reserved} ${unit} reservados en pedidos.` : "Ej. 20 o 12,5"}
        >
          <Input id={fid("qty_available")} name="qty_available" inputMode="decimal" defaultValue={val("qty_available")} aria-invalid={!!errors.qty_available} />
        </Field>
        <Field id={fid("harvest_date")} label="Fecha de cosecha" error={errors.harvest_date}>
          <Input id={fid("harvest_date")} name="harvest_date" type="date" max={today} defaultValue={val("harvest_date")} aria-invalid={!!errors.harvest_date} />
        </Field>
        <Field id={fid("available_until")} label="Disponible hasta (opcional)" error={errors.available_until}>
          <Input id={fid("available_until")} name="available_until" type="date" defaultValue={val("available_until")} aria-invalid={!!errors.available_until} />
        </Field>
      </div>

      {props.mode === "edit" ? (
        <Field id={fid("status")} label="Estado" error={errors.status} hint="Pausada: no aparece en el catálogo de compradores.">
          <select id={fid("status")} name="status" defaultValue={val("status")} className={selectClass}>
            <option value="active">Publicada</option>
            <option value="paused">Pausada</option>
          </select>
        </Field>
      ) : null}

      <Field
        id={fid("photo")}
        label={props.mode === "edit" ? "Cambiar foto (opcional)" : "Foto (opcional)"}
        error={errors.photo}
        hint="JPG, PNG o WebP, máximo 4 MB. Usa fotos propias o con licencia libre."
      >
        <Input id={fid("photo")} name="photo" type="file" accept="image/jpeg,image/png,image/webp" aria-invalid={!!errors.photo} />
      </Field>

      {state.error ? (
        <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
          {state.error}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Guardando…" : props.mode === "create" ? "Publicar cosecha" : "Guardar cambios"}
        </Button>
        <Button asChild variant="outline" size="lg">
          <Link href="/productor/cosechas">Cancelar</Link>
        </Button>
      </div>
    </form>
  );
}
