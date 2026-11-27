"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  createListingSchema,
  fieldErrors,
  photoError,
  updateListingSchema,
  type FieldErrors,
} from "@/lib/validation/listing";

export type ListingFormState = { error?: string; fieldErrors?: FieldErrors; values?: Record<string, string> };

const BUCKET = "listing-photos";
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

function text(fd: FormData, key: string) {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
}

function photoFrom(fd: FormData): File | null {
  const v = fd.get("photo");
  return v instanceof File && v.size > 0 ? v : null;
}

/** Sube la foto a "<uid>/<uuid>.<ext>" con la sesión del productor (aplica la política del bucket). */
async function uploadPhoto(supabase: Supabase, userId: string, file: File) {
  const path = `${userId}/${randomUUID()}.${EXT[file.type] ?? "jpg"}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
  if (error) return { error: `No se pudo subir la foto: ${error.message}` } as const;
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return { path, url: data.publicUrl } as const;
}

/** Ruta dentro del bucket a partir de la URL pública (solo si es de este bucket). */
function pathFromPublicUrl(url: string | null) {
  const marker = `/storage/v1/object/public/${BUCKET}/`;
  const i = url?.indexOf(marker) ?? -1;
  return url && i >= 0 ? decodeURIComponent(url.slice(i + marker.length)) : null;
}

function friendlyDbError(message: string, code?: string) {
  if (code === "23514" && message.includes("listings_reserved_le_available")) {
    return "No puedes dejar menos cantidad que la ya reservada en pedidos.";
  }
  if (code === "23514" && message.includes("listings_dates_ok")) {
    return "«Disponible hasta» debe ser igual o posterior a la fecha de cosecha.";
  }
  return `No se pudo guardar: ${message}`;
}

export async function createListing(_prev: ListingFormState, formData: FormData): Promise<ListingFormState> {
  const me = await requireRole("producer");
  const values = {
    product_id: text(formData, "product_id"),
    price_per_unit: text(formData, "price_per_unit"),
    qty_available: text(formData, "qty_available"),
    harvest_date: text(formData, "harvest_date"),
    available_until: text(formData, "available_until"),
  };
  const parsed = createListingSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values };

  const photo = photoFrom(formData);
  const badPhoto = photoError(photo);
  if (badPhoto) return { fieldErrors: { photo: badPhoto }, values };

  const supabase = await createSupabaseServerClient();
  const { data: product } = await supabase
    .from("products")
    .select("default_unit")
    .eq("id", parsed.data.product_id)
    .maybeSingle();
  if (!product) return { fieldErrors: { product_id: "Producto no encontrado." }, values };

  let uploaded: { path: string; url: string } | null = null;
  if (photo) {
    const up = await uploadPhoto(supabase, me.id, photo);
    if ("error" in up) return { fieldErrors: { photo: up.error }, values };
    uploaded = up;
  }

  const { error } = await supabase.from("listings").insert({
    producer_id: me.id,
    product_id: parsed.data.product_id,
    unit: product.default_unit,
    price_per_unit: parsed.data.price_per_unit,
    qty_available: parsed.data.qty_available,
    harvest_date: parsed.data.harvest_date,
    available_until: parsed.data.available_until || null,
    photo_url: uploaded?.url ?? null,
    status: "active",
  });
  if (error) {
    if (uploaded) await supabase.storage.from(BUCKET).remove([uploaded.path]);
    return { error: friendlyDbError(error.message, error.code), values };
  }

  redirect("/productor/cosechas?ok=publicada");
}

export async function updateListing(
  listingId: string,
  _prev: ListingFormState,
  formData: FormData,
): Promise<ListingFormState> {
  const me = await requireRole("producer");
  const values = {
    price_per_unit: text(formData, "price_per_unit"),
    qty_available: text(formData, "qty_available"),
    harvest_date: text(formData, "harvest_date"),
    available_until: text(formData, "available_until"),
    status: text(formData, "status"),
  };
  const parsed = updateListingSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values };

  const photo = photoFrom(formData);
  const badPhoto = photoError(photo);
  if (badPhoto) return { fieldErrors: { photo: badPhoto }, values };

  const supabase = await createSupabaseServerClient();
  const { data: current } = await supabase
    .from("listings")
    .select("photo_url")
    .eq("id", listingId)
    .eq("producer_id", me.id)
    .maybeSingle();
  if (!current) return { error: "Esta cosecha no existe o no es tuya." };

  let uploaded: { path: string; url: string } | null = null;
  if (photo) {
    const up = await uploadPhoto(supabase, me.id, photo);
    if ("error" in up) return { fieldErrors: { photo: up.error }, values };
    uploaded = up;
  }

  const { data: updated, error } = await supabase
    .from("listings")
    .update({
      price_per_unit: parsed.data.price_per_unit,
      qty_available: parsed.data.qty_available,
      harvest_date: parsed.data.harvest_date,
      available_until: parsed.data.available_until || null,
      status: parsed.data.status,
      ...(uploaded ? { photo_url: uploaded.url } : {}),
    })
    .eq("id", listingId)
    .eq("producer_id", me.id)
    .select("id");
  if (error || !updated?.length) {
    if (uploaded) await supabase.storage.from(BUCKET).remove([uploaded.path]);
    return { error: error ? friendlyDbError(error.message, error.code) : "No se pudo guardar.", values };
  }

  // Foto reemplazada: borrar la anterior (solo si era de nuestro bucket; la política limita a su carpeta)
  const oldPath = uploaded ? pathFromPublicUrl(current.photo_url) : null;
  if (oldPath) await supabase.storage.from(BUCKET).remove([oldPath]);

  redirect("/productor/cosechas?ok=editada");
}
