// Prueba de humo de un despliegue (Vercel u otro): landing, login y catálogo del comprador,
// sin errores en la consola del navegador ni excepciones de página.
// Uso:
//   npm run smoke:prod -- https://<tu-app>.vercel.app
//   (o BASE_URL=https://... npm run smoke:prod)
// Credenciales del comprador demo: SMOKE_EMAIL / SMOKE_PASSWORD; si faltan, se leen de
// .demo-users.local.json (nunca se imprimen). Solo LEE: inicia sesión y navega, no crea pedidos.
// Usa el Chrome o Edge instalados (CHROME_PATH opcional) sin descargar navegadores.
import fs from "node:fs";
import path from "node:path";
import { chromium, type ConsoleMessage, type Page } from "playwright-core";

const rawBase = process.argv[2] ?? process.env.BASE_URL;
if (!rawBase) {
  console.error("Uso: npm run smoke:prod -- https://<tu-app>.vercel.app");
  process.exit(1);
}
let BASE: string;
try {
  BASE = new URL(rawBase).origin;
} catch {
  console.error(`URL inválida: ${rawBase}`);
  process.exit(1);
}

const EMAIL = process.env.SMOKE_EMAIL ?? "demo.comprador@example.com";

function buyerPassword(): string {
  if (process.env.SMOKE_PASSWORD) return process.env.SMOKE_PASSWORD;
  const file = path.join(process.cwd(), ".demo-users.local.json");
  if (!fs.existsSync(file)) throw new Error("Define SMOKE_PASSWORD o crea .demo-users.local.json (npm run db:setup).");
  const creds = JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, string>;
  const pwd = creds[EMAIL];
  if (!pwd) throw new Error(`No hay contraseña para ${EMAIL} en .demo-users.local.json; define SMOKE_PASSWORD.`);
  return pwd;
}

function findBrowserExecutable(): string {
  const candidates = [
    process.env.CHROME_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ].filter((p): p is string => Boolean(p));
  const found = candidates.find((p) => fs.existsSync(p));
  if (!found) throw new Error("No encontré Chrome ni Edge. Define CHROME_PATH.");
  return found;
}

type Problem = { step: string; detail: string };
const problems: Problem[] = [];
let step = "inicio";
let passed = 0;

function watch(page: Page) {
  page.on("console", (msg: ConsoleMessage) => {
    if (msg.type() === "error") problems.push({ step, detail: `consola: ${msg.text()}` });
  });
  page.on("pageerror", (err) => problems.push({ step, detail: `excepción: ${err.message}` }));
  page.on("response", (res) => {
    // Errores del servidor en el propio sitio (los 4xx de recursos ya aparecen como error de consola)
    if (res.status() >= 500 && res.url().startsWith(BASE)) {
      problems.push({ step, detail: `HTTP ${res.status()} en ${res.url()}` });
    }
  });
}

async function check(name: string, fn: () => Promise<void>) {
  step = name;
  const before = problems.length;
  try {
    await fn();
  } catch (err) {
    problems.push({ step: name, detail: (err as Error).message.split("\n")[0] });
  }
  const fresh = problems.slice(before);
  if (fresh.length === 0) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    console.log(`  ✗ ${name}`);
    for (const p of fresh) console.log(`      ${p.detail}`);
  }
}

async function main() {
  console.log(`Prueba de humo contra ${BASE}\n`);
  const browser = await chromium.launch({ executablePath: findBrowserExecutable(), headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  watch(page);

  try {
    await check("Landing (/) carga", async () => {
      const res = await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
      if (!res?.ok()) throw new Error(`HTTP ${res?.status()} en /`);
      await page.getByRole("heading", { level: 1 }).first().waitFor({ timeout: 15_000 });
      await page.getByRole("heading", { name: "Soy comprador" }).waitFor({ timeout: 15_000 });
    });

    await check("Login (/login) carga", async () => {
      const res = await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
      if (!res?.ok()) throw new Error(`HTTP ${res?.status()} en /login`);
      await page.locator("#email").waitFor({ timeout: 15_000 });
      await page.locator("#password").waitFor();
    });

    await check("Ruta protegida sin sesión redirige a /login", async () => {
      await page.goto(`${BASE}/comprador`, { waitUntil: "networkidle" });
      if (new URL(page.url()).pathname !== "/login") throw new Error(`Terminó en ${page.url()}`);
    });

    await check("Inicio de sesión del comprador demo", async () => {
      const password = buyerPassword();
      await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
      await page.fill("#email", EMAIL);
      await page.fill("#password", password);
      await Promise.all([
        page.waitForURL((u) => u.pathname.startsWith("/comprador"), { timeout: 30_000 }),
        page.getByRole("button", { name: "Entrar" }).click(),
      ]);
    });

    await check("Catálogo (/comprador) carga", async () => {
      const res = await page.goto(`${BASE}/comprador`, { waitUntil: "networkidle" });
      if (!res?.ok()) throw new Error(`HTTP ${res?.status()} en /comprador`);
      if (new URL(page.url()).pathname !== "/comprador") throw new Error(`Redirigió a ${page.url()}`);
      await page.getByRole("heading", { name: "Buscar productos" }).waitFor({ timeout: 20_000 });
      // Las fotos de Storage deben pasar por el optimizador de imágenes (remotePatterns en next.config)
      const broken = await page.$$eval("img", (imgs) =>
        imgs.filter((i) => i.complete && i.naturalWidth === 0 && i.getAttribute("src")).map((i) => i.getAttribute("src")),
      );
      if (broken.length) throw new Error(`Imágenes que no cargaron: ${broken.join(", ")}`);
    });
  } finally {
    await browser.close();
  }

  const total = 5;
  console.log(`\n${passed}/${total} pasos sin problemas`);
  if (problems.length) process.exit(1);
}

main().catch((err) => {
  console.error((err as Error).message);
  process.exit(1);
});
