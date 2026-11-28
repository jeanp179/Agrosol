// Capturas de todas las pantallas de la demo a 390 px (móvil) y 1440 px (escritorio).
// Uso (con la app corriendo en BASE_URL, por defecto http://localhost:3000):
//   npx tsx scripts/screenshots.ts before                      → docs/screenshots/before/
//   CAPTURE_FIXTURE=1 npx tsx scripts/screenshots.ts after     → docs/screenshots/after/
// CAPTURE_FIXTURE=1 crea un pedido de prueba (40 kg de papa chola, por la UI real) para que las
// pantallas de pedido, pago y productor tengan contenido. Después: `npm run demo:reset` lo borra.
// Lee las credenciales demo de .demo-users.local.json SOLO para iniciar sesión; nunca las imprime
// ni las guarda. Usa el Chrome o Edge instalados (CHROME_PATH opcional) sin descargar navegadores.
import fs from "node:fs";
import path from "node:path";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright-core";

const PHASE = process.argv[2];
if (PHASE !== "before" && PHASE !== "after") {
  console.error("Uso: npx tsx scripts/screenshots.ts before|after");
  process.exit(1);
}

const ROOT = process.cwd();
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const OUT = path.join(ROOT, "docs", "screenshots", PHASE);
const USE_FIXTURE = process.env.CAPTURE_FIXTURE === "1";
const VIEWPORTS = [
  { name: "390", width: 390, height: 844 },
  { name: "1440", width: 1440, height: 900 },
];
const PRODUCER = "demo.productor1@example.com";
const BUYER = "demo.comprador@example.com";

const creds = JSON.parse(fs.readFileSync(path.join(ROOT, ".demo-users.local.json"), "utf8")) as Record<string, string>;

function findBrowserExecutable(): string {
  const candidates = [
    process.env.CHROME_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  ].filter((p): p is string => Boolean(p));
  const found = candidates.find((p) => fs.existsSync(p));
  if (!found) throw new Error("No encontré Chrome ni Edge. Define CHROME_PATH.");
  return found;
}

async function login(context: BrowserContext, email: string): Promise<Page> {
  const page = await context.newPage();
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.fill("#email", email);
  await page.fill("#password", creds[email]);
  await Promise.all([
    page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000 }),
    page.getByRole("button", { name: "Entrar" }).click(),
  ]);
  await page.waitForLoadState("networkidle");
  return page;
}

/** Primer enlace de la página cuyo href empieza por `prefix`; null si no hay ninguno (sin esperar). */
async function firstHref(page: Page, url: string, prefix: string, exclude?: string): Promise<string | null> {
  await page.goto(BASE + url, { waitUntil: "networkidle" });
  const not = exclude ? `:not([href="${exclude}"])` : "";
  const loc = page.locator(`a[href^="${prefix}"]${not}`);
  if ((await loc.count()) === 0) return null;
  return loc.first().getAttribute("href");
}

const failures: string[] = [];

/**
 * Fixture: crea un pedido de 40 kg de papa chola por la UI real y lo acepta el productor 1.
 * Papa chola no compite con la zanahoria de la pantalla 3. Devuelve el id del pedido.
 */
async function createFixtureOrder(browser: Browser): Promise<string> {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "es-EC" });
  try {
    const buyer = await login(ctx, BUYER);
    await buyer.goto(`${BASE}/comprador`, { waitUntil: "networkidle" });
    const papaHref = await buyer.locator('a[href^="/comprador/pedido/nuevo"]:has-text("papa chola")').first().getAttribute("href");
    if (!papaHref) throw new Error("no hay papa chola en el catálogo");
    await buyer.goto(`${BASE}${papaHref}&cantidad=40`, { waitUntil: "networkidle" });
    await buyer.getByRole("button", { name: /Confirmar pedido/ }).click();
    await buyer.waitForURL(/\/comprador\/pedidos\/[0-9a-f-]{36}/, { timeout: 30_000 });
    const orderId = new URL(buyer.url()).pathname.split("/").pop() as string;
    console.log(`  fixture: pedido ${orderId.slice(0, 8)} de 40 kg de papa chola creado`);

    const producerCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "es-EC" });
    try {
      const producer = await login(producerCtx, PRODUCER);
      await producer.goto(`${BASE}/productor/pedidos`, { waitUntil: "networkidle" });
      const card = producer.locator('[data-testid="producer-supplier-order"]:has-text("Papa chola")').first();
      await card.getByRole("button", { name: "Aceptar", exact: true }).click();
      await producer.waitForLoadState("networkidle");
      await producer.waitForTimeout(1000);
      console.log("  fixture: productor 1 aceptó el subpedido");
    } finally {
      await producerCtx.close();
    }
    return orderId;
  } finally {
    await ctx.close();
  }
}

async function shot(page: Page, vp: string, name: string, url: string) {
  try {
    const res = await page.goto(BASE + url, { waitUntil: "networkidle" });
    if (res && res.status() >= 400) throw new Error(`HTTP ${res.status()}`);
    await page.waitForTimeout(300);
    // Solo para la captura de página completa: las barras sticky no deben tapar el contenido.
    await page.addStyleTag({ content: ".sticky { position: static !important; }" });
    const file = path.join(OUT, vp, `${name}.png`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await page.screenshot({ path: file, fullPage: true, animations: "disabled" });
    console.log(`  ✓ ${vp}/${name}.png  (${url})`);
  } catch (err) {
    failures.push(`${vp}/${name} (${url}): ${(err as Error).message}`);
    console.log(`  ✗ ${vp}/${name}: ${(err as Error).message}`);
  }
}

async function main() {
  const browser: Browser = await chromium.launch({ executablePath: findBrowserExecutable(), headless: true });
  try {
    let fixtureOrderId: string | null = null;
    let fixtureSubOrderId: string | null = null;
    if (USE_FIXTURE) {
      fixtureOrderId = await createFixtureOrder(browser);
      // Id del subpedido del productor 1 (para la pantalla de detalle del productor).
      const pctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "es-EC" });
      const producer = await login(pctx, PRODUCER);
      await producer.goto(`${BASE}/productor/pedidos`, { waitUntil: "networkidle" });
      fixtureSubOrderId = await producer
        .locator('[data-testid="producer-supplier-order"]:has-text("Papa chola")')
        .first()
        .getAttribute("data-id");
      await pctx.close();
    }

    for (const vp of VIEWPORTS) {
      console.log(`\n== ${vp.name} px ==`);
      const viewport = { width: vp.width, height: vp.height };

      // Pública
      const anon = await browser.newContext({ viewport, locale: "es-EC" });
      const anonPage = await anon.newPage();
      await shot(anonPage, vp.name, "01-landing", "/");
      await shot(anonPage, vp.name, "02-login", "/login");
      await anon.close();

      // Comprador
      const buyerCtx = await browser.newContext({ viewport, locale: "es-EC" });
      const buyer = await login(buyerCtx, BUYER);
      const productHref = await firstHref(buyer, "/comprador", "/comprador/pedido/nuevo");
      await shot(buyer, vp.name, "03-comprador-catalogo", "/comprador");
      if (productHref) {
        const productUrl = productHref.split("?")[0] + "?" + productHref.split("?")[1];
        await shot(buyer, vp.name, "04-comprador-pedido-vacio", productUrl);
        await shot(buyer, vp.name, "05-comprador-combinacion-50kg", `${productUrl}&cantidad=50`);
      } else {
        failures.push(`${vp.name}/04-05: no hay productos en el catálogo`);
      }
      // Escenario de la demo: 50 kg de zanahoria = 20 + 18 + 12 kg de tres productores.
      await buyer.goto(`${BASE}/comprador`, { waitUntil: "networkidle" });
      const zanaHref = await buyer.locator('a[href^="/comprador/pedido/nuevo"]:has-text("zanahoria")').first().getAttribute("href");
      if (zanaHref) await shot(buyer, vp.name, "05b-comprador-combinacion-zanahoria-50kg", `${zanaHref}&cantidad=50`);
      else failures.push(`${vp.name}/05b: no hay zanahoria en el catálogo`);
      await shot(buyer, vp.name, "06-comprador-pedidos", "/comprador/pedidos");
      const orderHref = fixtureOrderId
        ? `/comprador/pedidos/${fixtureOrderId}`
        : await firstHref(buyer, "/comprador/pedidos", "/comprador/pedidos/");
      if (orderHref) await shot(buyer, vp.name, "07-comprador-pedido-detalle", orderHref);
      else failures.push(`${vp.name}/07: el comprador no tiene pedidos`);
      await shot(buyer, vp.name, "08-comprador-wallet", "/comprador/wallet");
      await buyerCtx.close();

      // Productor
      const producerCtx = await browser.newContext({ viewport, locale: "es-EC" });
      const producer = await login(producerCtx, PRODUCER);
      // El enlace "Ver comprobante" solo existe con hash fijado; si no hay, se usa el id de la tarjeta.
      const cardId = await producer
        .goto(`${BASE}/productor/pedidos`, { waitUntil: "networkidle" })
        .then(() => producer.locator('[data-testid="producer-supplier-order"]').first())
        .then(async (card) => ((await card.count()) > 0 ? card.getAttribute("data-id") : null));
      const subHref = fixtureSubOrderId
        ? `/productor/pedidos/${fixtureSubOrderId}`
        : ((await firstHref(producer, "/productor/pedidos", "/productor/pedidos/")) ??
          (cardId ? `/productor/pedidos/${cardId}` : null));
      const editHref = await firstHref(producer, "/productor/cosechas", "/productor/cosechas/", "/productor/cosechas/nueva");
      await shot(producer, vp.name, "09-productor-resumen", "/productor");
      await shot(producer, vp.name, "10-productor-cosechas", "/productor/cosechas");
      await shot(producer, vp.name, "11-productor-cosecha-nueva", "/productor/cosechas/nueva");
      if (editHref) await shot(producer, vp.name, "12-productor-cosecha-editar", editHref);
      await shot(producer, vp.name, "13-productor-pedidos", "/productor/pedidos");
      if (subHref) await shot(producer, vp.name, "14-productor-pedido-detalle", subHref);
      else failures.push(`${vp.name}/14: el productor no tiene subpedidos`);
      await shot(producer, vp.name, "15-productor-wallet", "/productor/wallet");
      await producerCtx.close();
    }
  } finally {
    await browser.close();
  }

  console.log(`\nCapturas en ${OUT}`);
  if (failures.length) {
    console.log(`\n${failures.length} pantalla(s) sin captura:`);
    for (const f of failures) console.log(`  - ${f}`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
