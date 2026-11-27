// Deja la DEMO como recién sembrada, antes de cada ensayo o de grabar el video.
//   npm run demo:reset              → ejecuta
//   npm run demo:reset -- --dry-run → solo muestra qué haría
//
// Qué hace (en UNA transacción):
//   1. Borra pedidos de compradores DEMO (con sus subpedidos, ítems, eventos y pagos).
//   2. Borra TODAS las cosechas de productores DEMO (las de prueba y las del seed) y vuelve a crear
//      las del seed con sus valores originales (precio, kg, fechas, estado, sin reservas).
//   3. Restaura perfiles demo y catálogo desde supabase/seed.sql.
//   Después: borra las fotos subidas por productores DEMO en Storage (bucket listing-photos).
// Qué NO toca: usuarios (auth.users), wallets, ni nada de perfiles que no sean demo (is_demo = false).
// Seguridad: se detiene si la DB no es del mismo proyecto que la app, o si hay pedidos de usuarios
// NO demo que dependan de cosechas demo.
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import pg from "pg";

const DRY = process.argv.includes("--dry-run");
const root = path.resolve(import.meta.dirname, "..");
const env = Object.fromEntries(
  fs.readFileSync(path.join(root, ".env.local"), "utf8").split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
);
for (const k of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_DB_URL"]) {
  if (!env[k]) { console.error(`✗ Falta ${k} en .env.local`); process.exit(1); }
}

// Seguridad 1: la DB debe ser del MISMO proyecto que usa la app (ref en la URL y en el usuario del pooler)
const projectRef = new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0];
if (!env.SUPABASE_DB_URL.includes(projectRef)) {
  console.error(`✗ SUPABASE_DB_URL no parece ser del proyecto «${projectRef}». No se toca nada.`);
  process.exit(1);
}
console.log(`Proyecto Supabase: ${projectRef}${DRY ? "   (SIMULACIÓN: --dry-run, no se borra nada)" : ""}\n`);

const db = new pg.Client({ connectionString: env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
await db.connect();

const DEMO_BUYER_ORDERS = `select o.id from public.orders o join public.profiles p on p.id = o.buyer_id where p.is_demo`;
const DEMO_LISTINGS = `select l.id from public.listings l join public.profiles p on p.id = l.producer_id where p.is_demo`;

try {
  await db.query("begin");

  const demoProfiles = (await db.query("select id, role from public.profiles where is_demo")).rows;
  if (demoProfiles.length === 0) throw new Error("No hay perfiles demo (is_demo = true). ¿Corriste npm run db:setup?");
  const producerIds = demoProfiles.filter((p) => p.role === "producer").map((p) => p.id);

  // Seguridad 2: pedidos de usuarios NO demo que usan cosechas demo ⇒ no se puede reiniciar sin tocarlos
  const foreign = (await db.query(
    `select distinct o.id from public.orders o
       join public.profiles b on b.id = o.buyer_id and not b.is_demo
       join public.supplier_orders so on so.order_id = o.id
       join public.order_items oi on oi.supplier_order_id = so.id
     where oi.listing_id in (${DEMO_LISTINGS})`)).rows;
  if (foreign.length) {
    throw new Error(`Hay ${foreign.length} pedido(s) de usuarios NO demo sobre cosechas demo (${foreign.map((r) => r.id.slice(0, 8)).join(", ")}). ` +
      "Este script no toca datos reales: resuélvelo a mano.");
  }

  const counts = (await db.query(`select
      (select count(*) from (${DEMO_BUYER_ORDERS}) x)::int pedidos,
      (select count(*) from public.supplier_orders where order_id in (${DEMO_BUYER_ORDERS}))::int subpedidos,
      (select count(*) from public.payments where order_id in (${DEMO_BUYER_ORDERS}))::int pagos,
      (select count(*) from public.order_events where order_id in (${DEMO_BUYER_ORDERS}))::int eventos,
      (select count(*) from (${DEMO_LISTINGS}) x)::int cosechas`)).rows[0];

  // 1. Pedidos demo (payments no tiene ON DELETE CASCADE: se borra primero)
  await db.query(`delete from public.payments where order_id in (${DEMO_BUYER_ORDERS})`);
  await db.query(`delete from public.orders where id in (${DEMO_BUYER_ORDERS})`); // cascade: subpedidos, ítems, eventos
  // 2. Cosechas de productores demo (las del seed se recrean limpias a continuación)
  await db.query(`delete from public.listings where id in (${DEMO_LISTINGS})`);
  // 3. Seed: perfiles demo, catálogo y cosechas originales
  await db.query(fs.readFileSync(path.join(root, "supabase/seed.sql"), "utf8"));

  const after = (await db.query(`select
      (select count(*) from (${DEMO_BUYER_ORDERS}) x)::int pedidos,
      (select count(*) from (${DEMO_LISTINGS}) x)::int cosechas,
      (select coalesce(sum(qty_reserved), 0)::text from public.listings where id in (${DEMO_LISTINGS})) reservado`)).rows[0];

  if (DRY) {
    await db.query("rollback");
    console.log("Se borrarían:");
  } else {
    await db.query("commit");
    console.log("Borrado:");
  }
  console.log(`  ${counts.pedidos} pedido(s), ${counts.subpedidos} subpedido(s), ${counts.pagos} pago(s), ${counts.eventos} evento(s)`);
  console.log(`  ${counts.cosechas} cosecha(s) de productores demo → recreadas ${after.cosechas} del seed`);
  console.log(`Estado ${DRY ? "resultante" : "actual"}: ${after.pedidos} pedidos demo, ${after.cosechas} cosechas, reservado total ${Number(after.reservado)} kg`);

  // 4. Fotos subidas por productores demo (fuera de la transacción: Storage es otra API)
  const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  let photos = 0;
  for (const id of producerIds) {
    const { data: files, error } = await admin.storage.from("listing-photos").list(id, { limit: 1000 });
    if (error) throw new Error(`Storage: ${error.message}`);
    const paths = (files ?? []).filter((f) => f.id).map((f) => `${id}/${f.name}`);
    if (paths.length && !DRY) {
      const { error: rmErr } = await admin.storage.from("listing-photos").remove(paths);
      if (rmErr) throw new Error(`Storage: ${rmErr.message}`);
    }
    photos += paths.length;
  }
  console.log(`  ${photos} foto(s) de productores demo ${DRY ? "se borrarían" : "borradas"} de Storage`);
  console.log(DRY ? "\nNada cambió (simulación)." : "\n✓ Demo lista: como recién sembrada. Usuarios y wallets intactos.");
} catch (e) {
  await db.query("rollback").catch(() => {});
  console.error(`\n✗ ${e.message}\nNo se cambió nada en la base de datos.`);
  process.exitCode = 1;
} finally {
  await db.end();
}
