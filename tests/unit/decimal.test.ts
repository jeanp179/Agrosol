import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeDecimal, priceSchema, quantitySchema } from "@/lib/validation/decimal";
import { createListingSchema, updateListingSchema } from "@/lib/validation/listing";

test("normalizeDecimal: coma → punto y sin espacios", () => {
  assert.equal(normalizeDecimal("0,75"), "0.75");
  assert.equal(normalizeDecimal(" 12,5 "), "12.5");
  assert.equal(normalizeDecimal("0.75"), "0.75");
});

test("precio: acepta coma y punto y devuelve con punto", () => {
  for (const [input, out] of [["0,75", "0.75"], ["0.75", "0.75"], ["1", "1"], ["12,5", "12.5"], [" 3,10 ", "3.10"]]) {
    const r = priceSchema.safeParse(input);
    assert.ok(r.success, `debería aceptar ${input}`);
    assert.equal(r.data, out);
  }
});

test("precio: rechaza ambiguos, más de 2 decimales, cero y texto", () => {
  for (const input of ["1.000,50", "1,000.50", "0,755", "0", "0,00", "abc", "", "-1", "1,2,3"]) {
    assert.equal(priceSchema.safeParse(input).success, false, `debería rechazar «${input}»`);
  }
});

test("cantidad: hasta 3 decimales con coma o punto", () => {
  assert.equal(quantitySchema.parse("12,5"), "12.5");
  assert.equal(quantitySchema.parse("20"), "20");
  assert.equal(quantitySchema.parse("0,125"), "0.125");
  assert.equal(quantitySchema.safeParse("0,1255").success, false);
  assert.equal(quantitySchema.safeParse("0").success, false);
});

test("formulario de cosecha: normaliza precio y cantidad con coma", () => {
  const r = createListingSchema.safeParse({
    product_id: "00000000-0000-4000-a000-000000000001",
    price_per_unit: "0,75",
    qty_available: "25,5",
    harvest_date: "2026-11-01",
    available_until: "",
  });
  assert.ok(r.success);
  assert.equal(r.data.price_per_unit, "0.75");
  assert.equal(r.data.qty_available, "25.5");

  const u = updateListingSchema.safeParse({
    price_per_unit: "1,2",
    qty_available: "3",
    harvest_date: "2026-11-01",
    available_until: "",
    status: "paused",
  });
  assert.ok(u.success);
  assert.equal(u.data.price_per_unit, "1.2");
});
