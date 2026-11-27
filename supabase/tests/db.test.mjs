// Prueba la migración y el seed de AgroSOL en PGlite simulando lo mínimo de Supabase.
// Uso: npm run test:db  (PGlite: Postgres en memoria; NO reemplaza probar RLS en Supabase real)
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../..");
const migration = fs.readFileSync(path.join(root, "supabase/migrations/0001_init.sql"), "utf8");
const seed = fs.readFileSync(path.join(root, "supabase/seed.sql"), "utf8");

const db = new PGlite({ extensions: { pgcrypto } });
let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) { pass++; console.log("  ✓", name); } else { fail++; console.log("  ✗", name, extra); }
};
const q = async (sql, params) => (await db.query(sql, params)).rows;
const expectError = async (name, fn, match) => {
  try { await fn(); ok(name, false, "(no lanzó error)"); }
  catch (e) { ok(name, !match || match.test(e.message), `→ ${e.message}`); console.log("      ↳", e.message); }
};

// --- Simulación de Supabase -------------------------------------------------
await db.exec(`
  create schema extensions;
  create schema auth;
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema public, auth, extensions to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  -- Igual que Supabase: privilegios amplios por defecto en public (la migración debe recortarlos)
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`);

const as = async (role, uid) => {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [uid ?? ""]);
  if (role) await db.exec(`set role ${role}`);
};

console.log("1. Migración");
await db.exec(migration);
ok("0001_init.sql se aplica sin errores", true);

console.log("2. Seed");
await expectError("seed falla claro si faltan usuarios", () => db.exec(seed), /Faltan usuarios demo/);
const emails = ["demo.productor1", "demo.productor2", "demo.productor3", "demo.productor4", "demo.comprador"];
for (const e of emails) await db.query("insert into auth.users (email) values ($1)", [`${e}@example.com`]);
ok("trigger creó 5 perfiles", (await q("select count(*)::int n from public.profiles"))[0].n === 5);
await db.exec(seed);
await db.exec(seed); // idempotente
ok("seed idempotente: 11 publicaciones", (await q("select count(*)::int n from public.listings"))[0].n === 11);
const uid = Object.fromEntries(
  (await q("select split_part(email,'@',1) k, id from auth.users")).map((r) => [r.k, r.id]),
);
const B = uid["demo.comprador"], P1 = uid["demo.productor1"], P2 = uid["demo.productor2"],
  P3 = uid["demo.productor3"], P4 = uid["demo.productor4"];
const L = (n) => `00000000-0000-4000-b000-0000000000${String(n).padStart(2, "0")}`;

console.log("3. Anónimo");
await as("anon");
await expectError("anon no puede leer products", () => q("select * from public.products"), /permission denied/);

console.log("4. Comprador");
await as("authenticated", B);
ok("ve 11 publicaciones activas", (await q("select count(*)::int n from public.listings"))[0].n === 11);
await expectError("no puede leer wallet_nonces", () => q("select * from public.wallet_nonces"), /permission denied/);
await expectError("no puede publicar cosecha (no es productor)", () =>
  q(`insert into public.listings (producer_id, product_id, price_per_unit, qty_available, harvest_date)
     values ($1, '00000000-0000-4000-a000-000000000001', 1, 10, current_date)`, [B]), /row-level security/);
await expectError("no puede cambiarse el rol", () => q("update public.profiles set role='producer' where id=$1", [B]), /permission denied/);

const items = JSON.stringify([
  { listing_id: L(1), quantity: 70 }, { listing_id: L(2), quantity: 80 }, { listing_id: L(3), quantity: 50 },
]);
const key = "11111111-1111-4111-8111-111111111111";
const orderId = (await q("select public.create_order($1::jsonb, $2::uuid) id", [items, key]))[0].id;
ok("create_order devuelve id", !!orderId);
const again = (await q("select public.create_order($1::jsonb, $2::uuid) id", [items, key]))[0].id;
ok("idempotencia: misma clave ⇒ mismo pedido", again === orderId);
ok("solo 1 pedido creado", (await q("select count(*)::int n from public.orders"))[0].n === 1);
const o = (await q("select total::text, status from public.orders where id=$1", [orderId]))[0];
ok("total = 119.00 y estado pending_suppliers", o.total === "119.00" && o.status === "pending_suppliers", JSON.stringify(o));
ok("3 subpedidos (uno por productor)", (await q("select count(*)::int n from public.supplier_orders"))[0].n === 3);
await expectError("stock insuficiente al pedir 1 kg más de L1", () =>
  q("select public.create_order($1::jsonb, gen_random_uuid())", [JSON.stringify([{ listing_id: L(1), quantity: 1 }])]),
  /Stock insuficiente/);
await expectError("rechaza ítems repetidos", () =>
  q("select public.create_order($1::jsonb, gen_random_uuid())",
    [JSON.stringify([{ listing_id: L(4), quantity: 1 }, { listing_id: L(4), quantity: 1 }])]), /repetidas/);
await expectError("rechaza cantidad 0", () =>
  q("select public.create_order($1::jsonb, gen_random_uuid())", [JSON.stringify([{ listing_id: L(4), quantity: 0 }])]), /cantidad > 0/);
await expectError("no puede modificar pedidos directo", () => q("update public.orders set status='paid'"), /permission denied/);
await expectError("no puede llamar confirm_order_payment", () =>
  q("select public.confirm_order_payment($1, 'x', 'y', 1, 1)", [orderId]), /permission denied/);

await as(null);
const res = Object.fromEntries((await q("select id::text, qty_reserved::text r from public.listings where id in ($1,$2,$3)", [L(1), L(2), L(3)])).map((r) => [r.id, r.r]));
ok("reservas 70/80/50", res[L(1)] === "70.000" && res[L(2)] === "80.000" && res[L(3)] === "50.000", JSON.stringify(res));
const so = Object.fromEntries((await q("select producer_id, id from public.supplier_orders")).map((r) => [r.producer_id, r.id]));

console.log("5. Productores (RLS)");
await as("authenticated", P1);
ok("P1 ve 1 pedido, 1 subpedido, 1 ítem",
  (await q("select count(*)::int n from public.orders"))[0].n === 1 &&
  (await q("select count(*)::int n from public.supplier_orders"))[0].n === 1 &&
  (await q("select count(*)::int n from public.order_items"))[0].n === 1);
await expectError("P1 no puede crear pedidos", () =>
  q("select public.create_order($1::jsonb, gen_random_uuid())", [items]), /Solo un comprador/);
await expectError("P1 no puede tocar qty_reserved", () => q("update public.listings set qty_reserved=0 where id=$1", [L(1)]), /permission denied/);
await expectError("P1 no puede bajar stock bajo lo reservado", () => q("update public.listings set qty_available=10 where id=$1", [L(1)]), /listings_reserved_le_available/);
await expectError("P1 no puede responder el subpedido de P2", () => q("select public.respond_supplier_order($1, true)", [so[P2]]), /no es tuyo/);
await as("authenticated", P4);
ok("P4 (sin subpedido) no ve el pedido", (await q("select count(*)::int n from public.orders"))[0].n === 0);

await as("authenticated", P1);
ok("P1 acepta ⇒ sigue pending_suppliers", (await q("select public.respond_supplier_order($1, true) s", [so[P1]]))[0].s === "pending_suppliers");
await expectError("P1 no puede responder dos veces", () => q("select public.respond_supplier_order($1, false)", [so[P1]]), /ya fue respondido/);
await as("authenticated", P2);
await q("select public.respond_supplier_order($1, true)", [so[P2]]);
await as("authenticated", P3);
ok("P3 rechaza ⇒ awaiting_payment", (await q("select public.respond_supplier_order($1, false) s", [so[P3]]))[0].s === "awaiting_payment");
await as(null);
ok("reserva de L3 liberada", (await q("select qty_reserved::text r from public.listings where id=$1", [L(3)]))[0].r === "0.000");
ok("total recalculado a 86.50 (solo aceptados)", (await q("select total::text t from public.orders where id=$1", [orderId]))[0].t === "86.50");

console.log("6. Servidor (service role): confirmar pago");
await as("service_role");
const sig = "5".repeat(87);
await expectError("sin order_hash no confirma", () =>
  q("select public.confirm_order_payment($1, $2, $3, 86500000, 123)", [orderId, sig, "1".repeat(43)]), /order_hash/);
await q("update public.orders set order_hash=$2, hash_payload='{}' where id=$1", [orderId, "a".repeat(64)]);
await expectError("monto incorrecto no confirma", () =>
  q("select public.confirm_order_payment($1, $2, $3, 119000000, 123)", [orderId, sig, "1".repeat(43)]), /Monto pagado/);
ok("confirma con monto exacto", !!(await q("select public.confirm_order_payment($1, $2, $3, 86500000, 123) id", [orderId, sig, "1".repeat(43)]))[0].id);
await expectError("la misma firma no se reutiliza", () =>
  q("select public.confirm_order_payment($1, $2, $3, 86500000, 123)", [orderId, sig, "1".repeat(43)]), /no está esperando pago|ya fue usada/);
await as(null);
const fin = await q("select id::text, qty_available::text a, qty_reserved::text r, status from public.listings where id in ($1,$2,$3) order by id", [L(1), L(2), L(3)]);
ok("L1 y L2 vendidas (0 disp., sold_out); L3 intacta (50)",
  fin[0].a === "0.000" && fin[0].status === "sold_out" && fin[1].a === "0.000" && fin[2].a === "50.000" && fin[2].r === "0.000",
  JSON.stringify(fin));
ok("pedido pagado y subpedidos aceptados → paid",
  (await q("select status from public.orders where id=$1", [orderId]))[0].status === "paid" &&
  (await q("select count(*)::int n from public.supplier_orders where status='paid'"))[0].n === 2);
ok("auditoría registrada (≥ 6 eventos)", (await q("select count(*)::int n from public.order_events"))[0].n >= 6);

await as("authenticated", B);
ok("comprador ve el pago verificado", (await q("select status from public.payments"))[0]?.status === "verified");
ok("comprador sigue viendo L1 aunque esté sold_out", (await q("select count(*)::int n from public.listings where id=$1", [L(1)]))[0].n === 1);

console.log(`\nResultado: ${pass} OK, ${fail} fallos`);
process.exit(fail ? 1 : 0);
