// Configura el proyecto Supabase real de AgroSOL y prueba RLS con usuarios reales.
// Uso: npm run db:setup   (lee TODO de .env.local; este archivo no contiene claves ni contraseñas)
// Es seguro repetirlo: no reaplica la migración, no duplica usuarios ni datos del seed.
// No imprime secretos. Contraseñas demo → <proyecto>/.demo-users.local.json (ignorado por git).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import pg from "pg";

const root = path.resolve(import.meta.dirname, "..");


// --- .env.local ---------------------------------------------------------------
const env = Object.fromEntries(
  fs.readFileSync(path.join(root, ".env.local"), "utf8").split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
);
for (const k of ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_DB_URL"]) {
  if (!env[k]) { console.error(`Falta ${k} en .env.local`); process.exit(1); }
}
const URL = env.NEXT_PUBLIC_SUPABASE_URL, PUB = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const admin = createClient(URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const db = new pg.Client({ connectionString: env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { if (c) pass++; else fail++; console.log(`  ${c ? "✓" : "✗"} ${n}${c ? "" : " " + x}`); };

await db.connect();
console.log("Conectado a Postgres.");

// --- 1. Migraciones (en orden; registro compatible con la CLI de Supabase) -------
await db.query(`create schema if not exists supabase_migrations;
  create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text)`);
// Proyectos configurados antes de existir el registro: 0001 ya estaba aplicada.
if ((await db.query("select to_regclass('public.profiles') is not null as e")).rows[0].e) {
  await db.query(`insert into supabase_migrations.schema_migrations (version, name) values ('0001', 'init')
    on conflict (version) do nothing`);
}
const applied = new Set((await db.query("select version from supabase_migrations.schema_migrations")).rows.map((r) => r.version));
const migDir = path.join(root, "supabase/migrations");
const files = fs.readdirSync(migDir).filter((f) => /^\d+_.+\.sql$/.test(f)).sort();
console.log("1. Migraciones");
for (const file of files) {
  const [version, ...rest] = file.replace(/\.sql$/, "").split("_");
  if (applied.has(version)) { console.log(`   = ${file} (ya aplicada)`); continue; }
  await db.query("begin");
  try {
    await db.query(fs.readFileSync(path.join(migDir, file), "utf8"));
    await db.query("insert into supabase_migrations.schema_migrations (version, name) values ($1, $2)", [version, rest.join("_")]);
    await db.query("commit");
    console.log(`   ✓ ${file} aplicada`);
  } catch (e) { await db.query("rollback"); throw new Error(`${file}: ${e.message}`); }
}

// --- 2. Usuarios demo -----------------------------------------------------------
const DEMO = [
  ["demo.productor1@example.com", "producer"], ["demo.productor2@example.com", "producer"],
  ["demo.productor3@example.com", "producer"], ["demo.productor4@example.com", "producer"],
  ["demo.comprador@example.com", "buyer"],
];
const credFile = path.join(root, ".demo-users.local.json");
const creds = fs.existsSync(credFile) ? JSON.parse(fs.readFileSync(credFile, "utf8")) : {};
console.log("2. Usuarios demo");
for (const [email, role] of DEMO) {
  const found = (await db.query("select id from auth.users where email=$1", [email])).rows[0];
  if (found) { console.log(`   = ${email} ya existe${creds[email] ? "" : " (contraseña desconocida para este script)"}`); continue; }
  const password = crypto.randomBytes(12).toString("base64url");
  const { error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { role } });
  if (error) throw new Error(`No se pudo crear ${email}: ${error.message}`);
  creds[email] = password;
  console.log(`   + ${email} creado`);
}
fs.writeFileSync(credFile, JSON.stringify(creds, null, 2));

// --- 3. Seed --------------------------------------------------------------------
console.log("3. Aplicando seed.sql…");
await db.query(fs.readFileSync(path.join(root, "supabase/seed.sql"), "utf8"));
const counts = (await db.query(`select (select count(*) from public.profiles where is_demo)::int perfiles,
  (select count(*) from public.products)::int productos, (select count(*) from public.listings)::int cosechas`)).rows[0];
console.log(`   ✓ ${counts.perfiles} perfiles demo, ${counts.productos} productos, ${counts.cosechas} cosechas`);

// --- 4. RLS con usuarios reales (API pública + clave publishable) ---------------
console.log("4. RLS con usuarios reales");
const signIn = async (email) => {
  if (!creds[email]) return null;
  const c = createClient(URL, PUB, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await c.auth.signInWithPassword({ email, password: creds[email] });
  if (error) throw new Error(`login ${email}: ${error.message}`);
  return c;
};
const anon = createClient(URL, PUB, { auth: { persistSession: false } });
const r0 = await anon.from("products").select("id");
ok("anónimo NO puede leer products", !!r0.error, JSON.stringify(r0));

const B = await signIn("demo.comprador@example.com");
const P = await Promise.all([1, 2, 3, 4].map((n) => signIn(`demo.productor${n}@example.com`)));
if (!B || P.some((p) => !p)) {
  console.log("   (se omiten pruebas por rol: hay usuarios demo creados fuera de este script)");
} else {
  const L = (n) => `00000000-0000-4000-b000-0000000000${String(n).padStart(2, "0")}`;
  const lb = await B.from("listings").select("id");
  ok("comprador ve 11 cosechas activas", lb.data?.length === 11, JSON.stringify(lb.error));
  const wn = await B.from("wallet_nonces").select("id");
  ok("comprador NO puede leer wallet_nonces", !!wn.error);
  const rol = await B.from("profiles").update({ role: "producer" }).eq("org_name", "x");
  ok("comprador NO puede cambiar su rol", !!rol.error);

  const key = crypto.randomUUID();
  const items = [{ listing_id: L(1), quantity: 20 }, { listing_id: L(2), quantity: 18 }, { listing_id: L(3), quantity: 12 }];
  const co = await B.rpc("create_order", { p_items: items, p_idempotency_key: key });
  ok("comprador crea pedido 20+18+12 vía RPC", !co.error && !!co.data, JSON.stringify(co.error));
  const orderId = co.data;
  try {
    const co2 = await B.rpc("create_order", { p_items: items, p_idempotency_key: key });
    ok("idempotencia: misma clave ⇒ mismo pedido", co2.data === orderId);
    const ord = await B.from("orders").select("total,status").eq("id", orderId).single();
    ok("total $29.60, estado pending_suppliers", ord.data?.total === 29.6 && ord.data?.status === "pending_suppliers", JSON.stringify(ord.data));
    const dup = await B.from("orders").update({ status: "paid" }).eq("id", orderId);
    ok("comprador NO puede marcar pagado", !!dup.error);
    const cp = await B.rpc("confirm_order_payment", { p_order_id: orderId, p_tx_signature: "x", p_payer_wallet: "y", p_amount_base_units: 1, p_slot: 1 });
    ok("comprador NO puede llamar confirm_order_payment", !!cp.error);

    const so1 = await P[0].from("supplier_orders").select("id,producer_id");
    ok("productor 1 ve solo su subpedido", so1.data?.length === 1, JSON.stringify(so1.data?.length));
    const o4 = await P[3].from("orders").select("id");
    ok("productor 4 (sin subpedido) no ve el pedido", o4.data?.length === 0);
    const so2 = await P[1].from("supplier_orders").select("id").single();
    const wrong = await P[0].rpc("respond_supplier_order", { p_supplier_order_id: so2.data.id, p_accept: true });
    ok("productor 1 NO puede responder el subpedido del productor 2", !!wrong.error);
    const qr = await P[0].from("listings").update({ qty_reserved: 0 }).eq("id", L(1));
    ok("productor NO puede tocar qty_reserved", !!qr.error);
    const acc = await P[0].rpc("respond_supplier_order", { p_supplier_order_id: so1.data[0].id, p_accept: true });
    ok("productor 1 acepta su subpedido", acc.data === "pending_suppliers", JSON.stringify(acc.error));
  } finally {
    // Limpieza: borrar el pedido de prueba y devolver las reservas
    await db.query("begin");
    await db.query(`update public.listings l set qty_reserved = l.qty_reserved - oi.quantity
      from public.order_items oi join public.supplier_orders so on so.id = oi.supplier_order_id
      where so.order_id = $1 and so.status in ('pending','accepted') and l.id = oi.listing_id`, [orderId]);
    await db.query("delete from public.orders where id = $1", [orderId]);
    await db.query("commit");
    const left = (await db.query("select coalesce(sum(qty_reserved),0)::text r from public.listings")).rows[0].r;
    ok("limpieza: sin pedidos de prueba ni reservas", left === "0" || left === "0.000", left);
  }
}

await db.end();
console.log(`\nResultado RLS en Supabase real: ${pass} OK, ${fail} fallos`);
process.exit(fail ? 1 : 0);
