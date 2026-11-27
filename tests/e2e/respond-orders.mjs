// Bloque D en Chrome real: productores aceptan/rechazan; el comprador ve el resumen actualizado.
// Usa un producto PROPIO («Zanahoria E2E-D») y lo borra al terminar. Requiere npm run dev y Chrome.
// Uso: npm run test:respond   (BASE_URL opcional)
import fs from "node:fs";
import path from "node:path";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import pg from "pg";
import { chromium } from "playwright-core";

const root = path.resolve(import.meta.dirname, "../..");
const base = process.env.BASE_URL ?? "http://localhost:3000";
const env = Object.fromEntries(
  fs.readFileSync(path.join(root, ".env.local"), "utf8").split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
);
const creds = JSON.parse(fs.readFileSync(path.join(root, ".demo-users.local.json"), "utf8"));

const PRODUCT = "00000000-0000-4000-a000-0000000e2ed1";
const PRODUCT_NAME = "Zanahoria E2E-D";
const LID = (n) => `00000000-0000-4000-b000-0000000e2ed${n}`;
const FIXTURE = [
  [1, "demo.productor1@example.com", "0.55", "20"],
  [2, "demo.productor2@example.com", "0.60", "18"],
  [3, "demo.productor3@example.com", "0.65", "12"],
];

const db = new pg.Client({ connectionString: env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
await db.connect();
async function removeFixture() {
  await db.query(`delete from public.orders o where exists (select 1 from public.supplier_orders so
    join public.order_items oi on oi.supplier_order_id = so.id join public.listings l on l.id = oi.listing_id
    where so.order_id = o.id and l.product_id = $1)`, [PRODUCT]);
  await db.query("delete from public.listings where product_id = $1", [PRODUCT]);
  await db.query("delete from public.products where id = $1", [PRODUCT]);
}
await removeFixture();
await db.query("insert into public.products (id, name, default_unit, category) values ($1, $2, 'kg', 'Hortalizas')", [PRODUCT, PRODUCT_NAME]);
for (const [n, email, price, qty] of FIXTURE) {
  await db.query(`insert into public.listings (id, producer_id, product_id, unit, price_per_unit, qty_available, harvest_date, status)
    select $1, u.id, $2, 'kg', $3, $4, current_date - 1, 'active' from auth.users u where u.email = $5`, [LID(n), PRODUCT, price, qty, email]);
}

// El comprador crea el pedido 20 + 18 + 12 por la API (el Bloque C ya se prueba en test:buyer)
const buyerApi = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
await buyerApi.auth.signInWithPassword({ email: "demo.comprador@example.com", password: creds["demo.comprador@example.com"] });
const { data: orderId, error: coErr } = await buyerApi.rpc("create_order", {
  p_items: FIXTURE.map(([n, , , qty]) => ({ listing_id: LID(n), quantity: qty })),
  p_idempotency_key: crypto.randomUUID(),
});
if (coErr) throw coErr;
const reservedOf = async (n) => (await db.query("select qty_reserved::text r from public.listings where id=$1", [LID(n)])).rows[0].r;

async function cookiesFor(email) {
  const jar = new Map();
  const sb = createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (cs) => cs.forEach((c) => jar.set(c.name, c.value)) },
  });
  await sb.auth.signInWithPassword({ email, password: creds[email] });
  return [...jar].map(([name, value]) => ({ name, value, url: base }));
}

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) pass++; else fail++; console.log(`  ${cond ? "✓" : "✗"} ${name}${cond ? "" : " → " + extra}`); };
const consoleErrors = [];
const browser = await chromium.launch({ channel: "chrome", headless: true });

async function asUser(email) {
  const ctx = await browser.newContext();
  await ctx.addCookies(await cookiesFor(email));
  const page = await ctx.newPage();
  page.on("console", (m) => { if (m.type() === "error" || /hydrat/i.test(m.text())) consoleErrors.push(`${email}: ${m.text().split("\n")[0].slice(0, 160)}`); });
  page.on("pageerror", (e) => consoleErrors.push(`${email}: ${e.message.split("\n")[0].slice(0, 160)}`));
  return { ctx, page };
}
/** Tarjeta del subpedido de la prueba (por el nombre del producto), solo visible. */
const cardOf = (page) => page.locator("[data-testid=producer-supplier-order]:visible", { hasText: PRODUCT_NAME }).first();

try {
  console.log("Productor 1: contador = lista, y Aceptar");
  {
    const { ctx, page } = await asUser("demo.productor1@example.com");
    await page.goto(`${base}/productor`);
    await page.getByRole("heading", { name: /Hola,/ }).waitFor();
    const counter = Number((await page.locator("a[href='/productor/pedidos'] [data-slot=card-title]:visible").innerText()).trim());
    await page.goto(`${base}/productor/pedidos`);
    await page.getByRole("heading", { name: /Por responder \(\d+\)/ }).waitFor();
    const listed = Number(/\((\d+)\)/.exec(await page.getByRole("heading", { name: /Por responder/ }).innerText())[1]);
    ok(`contador de Inicio (${counter}) = «Por responder» de la lista (${listed})`, counter === listed && counter >= 1);
    const card = cardOf(page);
    const text = await card.innerText();
    ok("la tarjeta muestra comprador, producto, kg, precio y subtotal",
      ["Restaurante Demo El Fogón", PRODUCT_NAME, "20 kg", "0,55", "11,00"].every((t) => text.includes(t)), text.replace(/\s+/g, " "));
    await card.getByRole("button", { name: "Aceptar" }).click();
    await page.locator("[data-testid=producer-supplier-order]:visible", { hasText: PRODUCT_NAME }).getByText("Aceptado").waitFor({ timeout: 20000 });
    ok("tras aceptar aparece «Aceptado» (en Respondidos)", true);
    await ctx.close();
  }

  console.log("Productor 2: Rechazar con confirmación");
  {
    const { ctx, page } = await asUser("demo.productor2@example.com");
    await page.goto(`${base}/productor/pedidos`);
    const card = cardOf(page);
    await card.getByRole("button", { name: "Rechazar" }).click();
    ok("pide confirmación y dice cuánto se libera (18 kg)", await card.getByText(/¿Rechazar este pedido\?.*18 kg/).isVisible());
    await card.getByRole("button", { name: "Cancelar" }).click();
    ok("«Cancelar» no rechaza (sigue pendiente, reserva 18 kg)", (await reservedOf(2)) === "18.000" && (await card.getByRole("button", { name: "Aceptar" }).isVisible()));
    await card.getByRole("button", { name: "Rechazar" }).click();
    await card.getByRole("button", { name: "Sí, rechazar" }).click();
    await page.locator("[data-testid=producer-supplier-order]:visible", { hasText: PRODUCT_NAME }).getByText("Rechazado").waitFor({ timeout: 20000 });
    ok("tras confirmar aparece «Rechazado»", true);
    ok("inventario liberado: reserva de productor 2 = 0", (await reservedOf(2)) === "0.000", await reservedOf(2));
    await ctx.close();
  }

  console.log("Productor 3: Aceptar (todos respondieron)");
  {
    const { ctx, page } = await asUser("demo.productor3@example.com");
    await page.goto(`${base}/productor/pedidos`);
    await cardOf(page).getByRole("button", { name: "Aceptar" }).click();
    await page.locator("[data-testid=producer-supplier-order]:visible", { hasText: PRODUCT_NAME }).getByText("Aceptado").waitFor({ timeout: 20000 });
    const o = (await db.query("select status, total::text t from public.orders where id=$1", [orderId])).rows[0];
    ok("pedido pasa a «awaiting_payment» con total $18.80 (solo aceptado)", o.status === "awaiting_payment" && o.t === "18.80", JSON.stringify(o));
    await ctx.close();
  }

  console.log("Comprador: ve el resumen actualizado");
  {
    const { ctx, page } = await asUser("demo.comprador@example.com");
    await page.goto(`${base}/comprador/pedidos/${orderId}`);
    await page.locator("[data-testid=to-pay]:visible").waitFor();
    const num = async (id) => (await page.locator(`[data-testid=${id}]:visible`).innerText()).trim();
    ok("2 aceptados · 1 rechazado · 0 por responder",
      (await num("count-accepted")) === "2" && (await num("count-rejected")) === "1" && (await num("count-pending")) === "0");
    ok("total a pagar = $18,80 (11,00 + 7,80; sin lo rechazado)", (await num("to-pay")).replace(/\s/g, "").includes("18,80"), await num("to-pay"));
    ok("estado del pedido «Listo para pagar»", await page.getByText("Listo para pagar").first().isVisible());
    const rejected = page.locator("[data-testid=supplier-order][data-status=rejected]:visible");
    ok("la parte de Finca Los Capulíes aparece como «quedó fuera»",
      (await rejected.count()) === 1 && (await rejected.innerText()).includes("Finca Los Capulíes") && (await rejected.getByTestId("left-out").isVisible()));
    await ctx.close();
  }

  ok("consola limpia en todo el recorrido", consoleErrors.length === 0, consoleErrors.join(" | "));
} finally {
  await browser.close();
  await removeFixture();
  await db.end();
  console.log(`  limpieza: pedido de prueba, cosechas y producto «${PRODUCT_NAME}» borrados`);
}
console.log(`\nResultado: ${pass} OK, ${fail} fallos`);
process.exit(fail ? 1 : 0);
