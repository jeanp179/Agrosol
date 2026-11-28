import { test } from "node:test";
import assert from "node:assert/strict";
import { AZUAY_CANTONS, profileSchema, signupSchema } from "@/lib/validation/profile";

test("perfil: recorta espacios y convierte vacíos opcionales en null", () => {
  const r = profileSchema.parse({ display_name: "  Huerta Sol  ", org_name: "  ", canton: "" });
  assert.deepEqual(r, { display_name: "Huerta Sol", org_name: null, canton: null });
});

test("perfil: nombre obligatorio y límites de la tabla", () => {
  assert.equal(profileSchema.safeParse({ display_name: "   ", org_name: "", canton: "" }).success, false);
  assert.equal(profileSchema.safeParse({ display_name: "x".repeat(81), org_name: "", canton: "" }).success, false);
  assert.equal(profileSchema.safeParse({ display_name: "A", org_name: "x".repeat(121), canton: "" }).success, false);
});

test("perfil: solo cantones del Azuay", () => {
  assert.equal(AZUAY_CANTONS.length, 15);
  assert.ok(profileSchema.safeParse({ display_name: "A", org_name: "", canton: "Paute" }).success);
  assert.equal(profileSchema.safeParse({ display_name: "A", org_name: "", canton: "Quito" }).success, false);
});

test("registro: exige rol válido, correo y contraseña de 8+", () => {
  const base = { display_name: "Café Demo", org_name: "", canton: "Cuenca", email: "a@b.ec", password: "12345678" };
  assert.ok(signupSchema.safeParse({ ...base, role: "buyer" }).success);
  assert.ok(signupSchema.safeParse({ ...base, role: "producer" }).success);
  assert.equal(signupSchema.safeParse({ ...base, role: "admin" }).success, false, "el rol admin no existe");
  assert.equal(signupSchema.safeParse({ ...base, role: "" }).success, false);
  assert.equal(signupSchema.safeParse({ ...base, role: "buyer", password: "1234567" }).success, false);
  assert.equal(signupSchema.safeParse({ ...base, role: "buyer", email: "no-es-correo" }).success, false);
});
