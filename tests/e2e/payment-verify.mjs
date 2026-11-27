// /api/payments/verify contra Solana DEVNET REAL, sin claves privadas:
// envía la firma de una transacción USDC real de otra persona ⇒ debe RECHAZARSE (pago inválido),
// guardar failure_reason, impedir reutilizar la firma y nunca marcar el pedido como pagado.
// Usa usuarios TEMPORALES no demo (comprador + 2 productores) y los borra al final.
// Requiere npm run dev. Uso: npm run test:payment   (BASE_URL opcional)
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createSolanaRpc, address, getBase58Decoder } from "@solana/kit";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import pg from "pg";

const root = path.resolve(import.meta.dirname, "../..");
const base = process.env.BASE_URL ?? "http://localhost:3000";
const env = Object.fromEntries(
  fs.readFileSync(path.join(root, ".env.local"), "utf8").split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
);
const URL_ = env.NEXT_PUBLIC_SUPABASE_URL, PUB = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const admin = createClient(URL_, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const db = new pg.Client({ connectionString: env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
await db.connect();

const tag = Date.now();
const randomAddress = () => getBase58Decoder().decode(crypto.randomBytes(32)); // solo una dirección, sin clave
const PRODUCT = "00000000-0000-4000-a000-0000000e2ef1";
const users = {};
let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) pass++; else fail++; console.log(`  ${cond ? "✓" : "✗"} ${name}${cond ? "" : " → " + extra}`); };

async function createUser(key, role) {
  const email = `tmp.pay.${key}.${tag}@example.com`, password = crypto.randomBytes(12).toString("base64url");
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { role, display_name: `Temporal ${key}` } });
  if (error) throw error;
  users[key] = { id: data.user.id, email, password };
  await db.query("insert into public.wallets (user_id, address, verified_at) values ($1, $2, now())", [data.user.id, randomAddress()]);
}
async function apiAs(key) {
  const c = createClient(URL_, PUB, { auth: { persistSession: false } });
  await c.auth.signInWithPassword({ email: users[key].email, password: users[key].password });
  return c;
}
async function cookieAs(key) {
  const jar = new Map();
  const sb = createServerClient(URL_, PUB, { cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (cs) => cs.forEach((c) => jar.set(c.name, c.value)) } });
  await sb.auth.signInWithPassword({ email: users[key].email, password: users[key].password });
  return [...jar].map(([n, v]) => `${n}=${v}`).join("; ");
}
const verify = async (cookie, body) => {
  const r = await fetch(`${base}/api/payments/verify`, { method: "POST", headers: { "Content-Type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};

async function readyOrder(buyer, p1, p2) {
  const { data: orderId, error } = await buyer.rpc("create_order", {
    p_items: [{ listing_id: `00000000-0000-4000-b000-0000000e2ef1`, quantity: "2" }, { listing_id: `00000000-0000-4000-b000-0000000e2ef2`, quantity: "3" }],
    p_idempotency_key: crypto.randomUUID(),
  });
  if (error) throw error;
  for (const [api, key] of [[p1, "p1"], [p2, "p2"]]) {
    const { data: so } = await api.from("supplier_orders").select("id").eq("order_id", orderId).eq("producer_id", users[key].id).single();
    const { error: e } = await api.rpc("respond_supplier_order", { p_supplier_order_id: so.id, p_accept: true });
    if (e) throw e;
  }
  return orderId;
}

try {
  console.log("Preparación (usuarios temporales no demo + pedido «Listo para pagar»)");
  await createUser("buyer", "buyer");
  await createUser("p1", "producer");
  await createUser("p2", "producer");
  await db.query("insert into public.products (id, name, default_unit, category) values ($1, 'Producto E2E pago', 'kg', 'Hortalizas') on conflict (id) do nothing", [PRODUCT]);
  for (const [n, key, price] of [[1, "p1", "0.50"], [2, "p2", "0.70"]]) {
    await db.query(`insert into public.listings (id, producer_id, product_id, price_per_unit, qty_available, harvest_date)
      values ($1, $2, $3, $4, 10, current_date)`, [`00000000-0000-4000-b000-0000000e2ef${n}`, users[key].id, PRODUCT, price]);
  }
  const [buyerApi, p1Api, p2Api] = await Promise.all([apiAs("buyer"), apiAs("p1"), apiAs("p2")]);
  const orderA = await readyOrder(buyerApi, p1Api, p2Api);
  const orderB = await readyOrder(buyerApi, p1Api, p2Api);
  ok("dos pedidos en «awaiting_payment»", (await db.query("select count(*)::int n from public.orders where id = any($1) and status='awaiting_payment'", [[orderA, orderB]])).rows[0].n === 2);

  // Una transacción USDC REAL de Devnet que NO es de este pedido
  const rpc = createSolanaRpc("https://api.devnet.solana.com");
  const sigs = await rpc.getSignaturesForAddress(address("4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU"), { limit: 10 }).send();
  const foreign = sigs.find((s) => !s.err)?.signature;
  if (!foreign) throw new Error("No se encontró una transacción USDC reciente en Devnet");
  console.log(`  (transacción ajena real: ${foreign.slice(0, 16)}…)`);

  const buyerCookie = await cookieAs("buyer");
  console.log("Acceso");
  ok("sin sesión ⇒ 401", (await verify(null, { orderId: orderA, signature: foreign })).status === 401);
  ok("como productor ⇒ 401", (await verify(await cookieAs("p1"), { orderId: orderA, signature: foreign })).status === 401);
  ok("firma con formato inválido ⇒ 400", (await verify(buyerCookie, { orderId: orderA, signature: "no-es-firma" })).status === 400);

  console.log("Pago inválido: transacción real que no paga este pedido");
  const r1 = await verify(buyerCookie, { orderId: orderA, signature: foreign });
  ok("se rechaza (422) con motivo claro", r1.status === 422 && r1.body.status === "rejected" && !!r1.body.reason, JSON.stringify(r1));
  console.log(`      motivo: «${r1.body.reason}»`);
  const pay = (await db.query("select status, failure_reason from public.payments where tx_signature=$1", [foreign])).rows[0];
  ok("payments: status «failed» con failure_reason guardado", pay?.status === "failed" && pay.failure_reason === r1.body.reason, JSON.stringify(pay));
  const oA = (await db.query("select status, order_hash from public.orders where id=$1", [orderA])).rows[0];
  ok("el pedido NO se marca pagado (sigue «awaiting_payment»)", oA.status === "awaiting_payment");
  ok("order_hash quedó fijado (64 hex) para el memo", /^[0-9a-f]{64}$/.test(oA.order_hash ?? ""));
  ok("ningún subpedido pasó a «paid»", (await db.query("select count(*)::int n from public.supplier_orders where order_id=$1 and status='paid'", [orderA])).rows[0].n === 0);

  console.log("Firma reutilizada");
  const r2 = await verify(buyerCookie, { orderId: orderA, signature: foreign });
  ok("misma firma, mismo pedido ⇒ 409 «ya fue revisada y rechazada»", r2.status === 409 && /ya fue revisada/.test(r2.body.reason), JSON.stringify(r2));
  const r3 = await verify(buyerCookie, { orderId: orderB, signature: foreign });
  ok("misma firma, OTRO pedido ⇒ 409 «ya se usó para pagar otro pedido»", r3.status === 409 && /otro pedido/.test(r3.body.reason), JSON.stringify(r3));

  console.log("Transacción aún no visible");
  const ghost = getBase58Decoder().decode(crypto.randomBytes(64));
  const r4 = await verify(buyerCookie, { orderId: orderB, signature: ghost });
  ok("firma inexistente ⇒ 202 «pending» (reintentar), sin marcar nada", r4.status === 202 && r4.body.status === "pending", JSON.stringify(r4));

  console.log("El comprador ve el intento rechazado");
  const html = await (await fetch(`${base}/comprador/pedidos/${orderA}`, { headers: { cookie: buyerCookie } })).text();
  ok("el detalle muestra «Intentos de pago rechazados» y el botón de pago", html.includes("Intentos de pago rechazados") && html.includes("Pagar con USDC (Devnet)"));
} finally {
  const ids = Object.values(users).map((u) => u.id);
  await db.query("delete from public.payments where order_id in (select id from public.orders where buyer_id = any($1))", [ids]);
  await db.query("delete from public.orders where buyer_id = any($1)", [ids]);
  await db.query("delete from public.listings where product_id = $1", [PRODUCT]);
  await db.query("delete from public.products where id = $1", [PRODUCT]);
  for (const id of ids) await admin.auth.admin.deleteUser(id); // cascada: perfiles y wallets
  await db.end();
  console.log(`  limpieza: ${ids.length} usuarios temporales, sus pedidos, pagos, cosechas y el producto borrados`);
}
console.log(`\nResultado: ${pass} OK, ${fail} fallos`);
process.exit(fail ? 1 : 0);
