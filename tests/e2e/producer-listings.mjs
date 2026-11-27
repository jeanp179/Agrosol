// Bloque B de punta a punta en Chrome real: login por formulario → publicar (con foto) → editar.
// Al final BORRA lo creado (cosecha + foto). Requiere la app corriendo (npm run dev) y Chrome instalado.
// Uso: npm run test:producer   (BASE_URL opcional, por defecto http://localhost:3000)
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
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
const EMAIL = "demo.productor4@example.com";

// PNG válido de 1×1 px para probar la subida de foto
const pngPath = path.join(os.tmpdir(), `agrosol-test-${Date.now()}.png`);
fs.writeFileSync(pngPath, Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) pass++; else fail++; console.log(`  ${cond ? "✓" : "✗"} ${name}${cond ? "" : " " + extra}`); };

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage();
const hydration = [];
page.on("console", (m) => {
  if (m.type() === "error" || /hydrat/i.test(m.text())) hydration.push(m.text().split("\n")[0].slice(0, 200));
});
page.on("pageerror", (e) => hydration.push(e.message.split("\n")[0].slice(0, 200)));
let createdId = null;

try {
  console.log("Login por formulario");
  await page.goto(`${base}/login`);
  await page.fill("[name=email]:visible", EMAIL);
  await page.fill("[name=password]:visible", "contraseña-incorrecta");
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.getByText("Correo o contraseña incorrectos").waitFor({ timeout: 15000 });
  ok("contraseña incorrecta muestra error", true);
  await page.fill("[name=password]:visible", creds[EMAIL]);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL(`${base}/productor`, { timeout: 20000 });
  ok("login correcto lleva a /productor", true);
  await page.getByRole("heading", { name: "Hola, Huerto San Pedro" }).waitFor();
  ok("panel saluda al productor", true);

  console.log("Publicar cosecha");
  await page.goto(`${base}/productor/cosechas/nueva`);
  const publish = page.getByRole("button", { name: "Publicar cosecha" });
  await publish.click();
  await page.getByText("Elige un producto.").waitFor();
  ok("formulario vacío muestra error de producto", true);
  await page.selectOption("[name=product_id]:visible", { label: "Cebolla colorada" });
  await page.fill("[name=price_per_unit]:visible", "1.000,50");
  await page.fill("[name=qty_available]:visible", "30");
  await publish.click();
  await page.getByText(/Precio inválido/).waitFor();
  ok("precio ambiguo (1.000,50) se rechaza con mensaje claro", true);
  // Coma decimal (como se escribe en Ecuador): debe aceptarse y guardarse como 0.75
  await page.fill("[name=price_per_unit]:visible", "0,75");
  await page.setInputFiles("[name=photo]:visible", pngPath);
  await publish.click();
  await page.waitForURL(/\/productor\/cosechas\?ok=publicada/, { timeout: 30000 });
  await page.getByText("Cosecha publicada").waitFor();
  ok("publicar redirige con mensaje de éxito", true);
  const card = page.locator("[data-slot=card]:visible", { hasText: "Cebolla colorada" }).first();
  ok("precio escrito con coma (0,75) se guardó y muestra $0,75", (await card.innerText()).includes("0,75"));
  const imgSrc = await card.locator("img").first().getAttribute("src");
  ok("la tarjeta muestra la foto subida", !!imgSrc);
  if (imgSrc) {
    const r = await fetch(new URL(imgSrc, base));
    ok("la foto carga (HTTP 200)", r.status === 200, String(r.status));
  }

  console.log("Editar cosecha");
  await card.getByRole("link", { name: "Editar" }).click();
  await page.waitForURL(/\/editar$/);
  createdId = page.url().split("/").at(-2);
  await page.fill("[name=qty_available]:visible", "25,5"); // cantidad con coma
  await page.selectOption("[name=status]:visible", "paused");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await page.waitForURL(/\?ok=editada/, { timeout: 30000 });
  await page.getByText("Cambios guardados").waitFor();
  const edited = page.locator("[data-slot=card]:visible", { hasText: "Cebolla colorada" }).first();
  const text = await edited.innerText();
  ok("editar guarda cantidad 25,5 y estado Pausada", text.includes("25,5") && text.includes("Pausada"), text.replace(/\s+/g, " "));

  console.log("Formulario limpio al volver (Activity)");
  await page.getByRole("link", { name: "Publicar cosecha" }).first().click();
  await page.waitForURL(/\/nueva$/);
  ok("«Publicar cosecha» vuelve vacío tras publicar", (await page.locator("[name=price_per_unit]:visible").inputValue()) === "");

  ok("consola limpia en todo el recorrido", hydration.length === 0, hydration.join(" | "));
} finally {
  await browser.close();
  fs.rmSync(pngPath, { force: true });
  // Limpieza: borrar cosechas de prueba de productor4 que no estén en el seed, y sus fotos
  const db = new pg.Client({ connectionString: env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
  await db.connect();
  const { rows } = await db.query(
    `delete from public.listings l using auth.users u
      where l.producer_id = u.id and u.email = $1 and l.id::text not like '00000000-0000-4000-b000-%'
      returning l.photo_url`, [EMAIL]);
  await db.end();
  const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const paths = rows.map((r) => r.photo_url?.split("/listing-photos/")[1]).filter(Boolean);
  if (paths.length) await admin.storage.from("listing-photos").remove(paths);
  console.log(`  limpieza: ${rows.length} cosecha(s) y ${paths.length} foto(s) de prueba borradas${createdId ? "" : ""}`);
}
console.log(`\nResultado: ${pass} OK, ${fail} fallos`);
process.exit(fail ? 1 : 0);
