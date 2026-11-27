// Bloque C de punta a punta en Chrome real: catálogo → combinación → pedido → detalle.
// Simula que el inventario cambia y un doble clic. Al final BORRA los pedidos creados y recalcula reservas.
// Requiere la app corriendo (npm run dev) y Chrome. Uso: npm run test:buyer  (BASE_URL opcional)
import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { chromium } from "playwright-core";

const root = path.resolve(import.meta.dirname, "../..");
const base = process.env.BASE_URL ?? "http://localhost:3000";
const env = Object.fromEntries(
  fs.readFileSync(path.join(root, ".env.local"), "utf8").split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
);
const creds = JSON.parse(fs.readFileSync(path.join(root, ".demo-users.local.json"), "utf8"));
const EMAIL = "demo.comprador@example.com";

// Datos PROPIOS de la prueba (no toca la zanahoria de la demo ni pedidos reales del equipo):
// un producto "Zanahoria E2E" con las mismas 4 ofertas del seed (20/18/12/40 kg a 0.55/0.60/0.65/0.80).
const PRODUCT = "00000000-0000-4000-a000-0000000e2e01";
const PRODUCT_NAME = "Zanahoria E2E";
const LID = (n) => `00000000-0000-4000-b000-0000000e2e0${n}`;
const L3 = LID(3); // Granja Tres Ríos, 12 kg a $0.65
const FIXTURE = [
  [1, "demo.productor1@example.com", "0.55", "20"],
  [2, "demo.productor2@example.com", "0.60", "18"],
  [3, "demo.productor3@example.com", "0.65", "12"],
  [4, "demo.productor4@example.com", "0.80", "40"],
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
await removeFixture(); // por si una corrida anterior quedó a medias
await db.query("insert into public.products (id, name, default_unit, category) values ($1, $2, 'kg', 'Hortalizas')", [PRODUCT, PRODUCT_NAME]);
for (const [n, email, price, qty] of FIXTURE) {
  await db.query(`insert into public.listings (id, producer_id, product_id, unit, price_per_unit, qty_available, harvest_date, status)
    select $1, u.id, $2, 'kg', $3, $4, current_date - 1, 'active' from auth.users u where u.email = $5`, [LID(n), PRODUCT, price, qty, email]);
}
const startedAt = (await db.query("select now() as t")).rows[0].t;
const countTestOrders = async () => (await db.query(`select count(distinct o.id)::int n from public.orders o
  join public.supplier_orders so on so.order_id = o.id join public.order_items oi on oi.supplier_order_id = so.id
  join public.listings l on l.id = oi.listing_id where l.product_id = $1`, [PRODUCT])).rows[0].n;

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) pass++; else fail++; console.log(`  ${cond ? "✓" : "✗"} ${name}${cond ? "" : " → " + extra}`); };

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage();
const consoleErrors = [];
page.on("console", (m) => { if (m.type() === "error" || /hydrat/i.test(m.text())) consoleErrors.push(m.text().split("\n")[0].slice(0, 200)); });
page.on("pageerror", (e) => consoleErrors.push(e.message.split("\n")[0].slice(0, 200)));

const visibleCards = () => page.locator("[data-slot=card]:visible");
const row = (producer) => page.locator(`[data-testid=offer-row][data-producer="${producer}"]:visible`);
const total = async () => (await page.locator("[data-testid=total]:visible").innerText()).replace(/\s/g, "");

try {
  console.log("Login y catálogo");
  await page.goto(`${base}/login`);
  await page.fill("[name=email]:visible", EMAIL);
  await page.fill("[name=password]:visible", creds[EMAIL]);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL(`${base}/comprador`, { timeout: 20000 });
  await page.getByRole("heading", { name: "Buscar productos" }).waitFor();
  ok("badge «Datos de demostración» visible", await page.getByText("Datos de demostración").first().isVisible());
  ok("el catálogo muestra cosechas con foto o placeholder", (await visibleCards().count()) > 0);

  await page.fill("#q", "zanahoria e2e");
  await page.getByRole("button", { name: "Buscar" }).click();
  await page.waitForURL(/q=zanahoria/);
  await page.getByText("4 cosechas disponibles").waitFor();
  ok("búsqueda «zanahoria e2e» → 4 cosechas", true);

  await page.selectOption("#canton", "Paute");
  await page.getByRole("button", { name: "Buscar" }).click();
  await page.getByText("1 cosecha disponible").waitFor();
  ok("filtro cantón Paute → 1 (Huerta El Arrayán)", (await visibleCards().first().innerText()).includes("Huerta El Arrayán"));

  await page.goto(`${base}/comprador?q=${encodeURIComponent(PRODUCT_NAME)}&max=0,6`);
  await page.getByText("2 cosechas disponibles").waitFor();
  ok("filtro precio máx. «0,6» (con coma) → 2 ofertas", true);

  console.log("Combinación de ofertas");
  await page.goto(`${base}/comprador?q=${encodeURIComponent(PRODUCT_NAME)}`);
  await visibleCards().first().getByRole("link", { name: /Pedir zanahoria e2e/ }).click();
  await page.waitForURL(/\/comprador\/pedido\/nuevo/);
  await page.locator("[name=cantidad]:visible").fill("50");
  await page.getByRole("button", { name: "Proponer combinación" }).click();
  const qtyOf = (p) => row(p).locator("input").inputValue();
  ok("Huerta El Arrayán 20 kg", (await qtyOf("Huerta El Arrayán")) === "20");
  ok("Finca Los Capulíes 18 kg", (await qtyOf("Finca Los Capulíes")) === "18");
  ok("Granja Tres Ríos 12 kg", (await qtyOf("Granja Tres Ríos")) === "12");
  ok("Huerto San Pedro ($0.80, la más cara) queda fuera", (await qtyOf("Huerto San Pedro")) === "" && (await row("Huerto San Pedro").innerText()).includes("No incluida"));
  ok("total $29,60", (await total()).includes("29,60"), await total());

  console.log("Ajustes del comprador");
  await row("Granja Tres Ríos").getByRole("button", { name: "Quitar" }).click();
  ok("quitar Granja Tres Ríos → $21,80", (await total()).includes("21,80"), await total());
  await row("Huerto San Pedro").getByRole("button", { name: "Agregar" }).click();
  ok("agregar Huerto San Pedro completa lo que falta (12 kg) → $31,40", (await qtyOf("Huerto San Pedro")) === "12" && (await total()).includes("31,40"), `${await qtyOf("Huerto San Pedro")} ${await total()}`);
  await row("Huerto San Pedro").getByRole("button", { name: "Quitar" }).click();
  await row("Granja Tres Ríos").locator("input").fill("12,0");
  ok("cantidad con coma (12,0) aceptada → $29,60", (await total()).includes("29,60"), await total());
  await row("Granja Tres Ríos").locator("input").fill("13");
  ok("más de lo disponible → error y botón deshabilitado",
    (await row("Granja Tres Ríos").innerText()).includes("Máximo 12") &&
      (await page.getByRole("button", { name: /Confirmar pedido/ }).isDisabled()));
  await row("Granja Tres Ríos").locator("input").fill("12");

  console.log("El inventario cambia mientras el comprador decide");
  await db.query("update public.listings set qty_reserved = 5 where id = $1", [L3]); // otro comprador reservó 5 kg
  await page.getByRole("button", { name: /Confirmar pedido/ }).click();
  await page.getByText(/El inventario cambió/).waitFor({ timeout: 20000 });
  ok("mensaje claro: «El inventario cambió…»", true);
  await row("Granja Tres Ríos").getByText("Máximo 7").waitFor({ timeout: 15000 });
  ok("ofertas recargadas: Granja Tres Ríos ahora máximo 7 kg", true);
  const ordersNow = await countTestOrders();
  ok("no se creó ningún pedido con el inventario viejo", ordersNow === 0, String(ordersNow));
  await row("Granja Tres Ríos").locator("input").fill("7");

  console.log("Doble clic ⇒ un solo pedido");
  await page.getByRole("button", { name: /Confirmar pedido/ }).dblclick();
  await page.waitForURL(/\/comprador\/pedidos\/[0-9a-f-]+\?nuevo=1/, { timeout: 30000 });
  const ordersAfter = await countTestOrders();
  ok("doble clic creó exactamente 1 pedido", ordersAfter === 1, String(ordersAfter));

  console.log("Detalle del pedido");
  await page.getByText(/Pedido creado y enviado a 3 productores/).waitFor();
  ok("banner «Pedido creado y enviado a 3 productores»", true);
  const supplierCards = page.locator("[data-testid=supplier-order]:visible");
  ok("3 subpedidos, todos «Pendiente»", (await supplierCards.count()) === 3 && (await supplierCards.allInnerTexts()).every((t) => t.includes("Pendiente")));
  const totalText = await page.locator("[data-testid=order-total]:visible").innerText();
  ok("total = 20×0,55 + 18×0,60 + 7×0,65 = $26,35", totalText.replace(/\s/g, "").includes("26,35"), totalText);
  const reserved = (await db.query("select qty_reserved::text r from public.listings where id=$1", [L3])).rows[0].r;
  ok("inventario reservado en la DB (Granja: 5 + 7 = 12)", reserved === "12.000", reserved);

  await page.getByRole("link", { name: "Mis pedidos" }).click();
  await page.waitForURL(`${base}/comprador/pedidos`);
  await page.getByRole("heading", { name: "Mis pedidos" }).waitFor();
  const listItem = page.locator("li:visible", { hasText: PRODUCT_NAME }).first();
  await listItem.waitFor({ timeout: 15000 });
  ok("aparece en «Mis pedidos» como «Esperando productores»", (await listItem.innerText()).includes("Esperando productores"));

  ok("consola limpia en todo el recorrido", consoleErrors.length === 0, consoleErrors.join(" | "));
} finally {
  await browser.close();
  // Limpieza: solo lo creado por la prueba (pedidos de "Zanahoria E2E", sus cosechas y el producto)
  const n = await countTestOrders();
  await removeFixture();
  await db.end();
  console.log(`  limpieza: ${n} pedido(s) de prueba, 4 cosechas y el producto «${PRODUCT_NAME}» borrados (desde ${startedAt.toISOString()})`);
}
console.log(`\nResultado: ${pass} OK, ${fail} fallos`);
process.exit(fail ? 1 : 0);
