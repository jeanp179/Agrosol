// Perfil y registro en Chrome real. Usa un usuario TEMPORAL (no toca los datos de la demo) y lo borra al final.
// 1. Editar perfil: enlace de la cabecera, validación, guardar, nombre nuevo en la cabecera, datos en la DB, rol intacto.
// 2. Registro: rol preseleccionado por ?rol=, validación, y el resultado que dé la configuración de Supabase Auth
//    (sesión inmediata si "Confirm email" está desactivado; si no, aviso de correo o un error claro).
// Requiere la app corriendo y Chrome. Uso: npm run test:profile   (BASE_URL opcional)
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import pg from "pg";
import { chromium } from "playwright-core";

const root = path.resolve(import.meta.dirname, "../..");
const base = process.env.BASE_URL ?? "http://localhost:3000";
const env = Object.fromEntries(
  fs.readFileSync(path.join(root, ".env.local"), "utf8").split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
);
const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const db = new pg.Client({ connectionString: env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
await db.connect();

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) pass++; else fail++; console.log(`  ${cond ? "✓" : "✗"} ${name}${cond ? "" : " " + extra}`); };

const stamp = Date.now();
const tempEmail = `e2e.perfil.${stamp}@example.com`;
const signupEmail = `e2e.registro.${stamp}@example.com`;
const password = `Temporal-${stamp}`;
const created = await admin.auth.admin.createUser({
  email: tempEmail, password, email_confirm: true, user_metadata: { role: "producer", display_name: "Temporal Perfil" },
});
if (created.error) throw created.error;
const userId = created.data.user.id;

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage();
const consoleErrors = [];
page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text().split("\n")[0].slice(0, 200)); });
page.on("pageerror", (e) => consoleErrors.push(e.message.split("\n")[0].slice(0, 200)));

try {
  console.log("Editar perfil (productor temporal)");
  await page.goto(`${base}/login`);
  await page.fill("[name=email]:visible", tempEmail);
  await page.fill("[name=password]:visible", password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL(`${base}/productor`, { timeout: 20000 });
  await page.getByRole("link", { name: /Mi perfil/ }).click();
  await page.waitForURL(`${base}/productor/perfil`, { timeout: 15000 });
  ok("el nombre de la cabecera lleva a /productor/perfil", true);
  await page.getByText(tempEmail).waitFor();
  ok("muestra el correo y el tipo de cuenta", (await page.locator("dd", { hasText: "Productor" }).innerText()) === "Productor");

  const name = page.locator("[name=display_name]:visible");
  ok("el formulario trae el nombre actual", (await name.inputValue()) === "Temporal Perfil");
  await name.fill("   ");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await page.getByText("Escribe tu nombre.").waitFor({ timeout: 5000 });
  ok("nombre vacío muestra error", true);

  await name.fill("Finca Temporal E2E");
  await page.fill("[name=org_name]:visible", "Asociación E2E");
  await page.selectOption("[name=canton]:visible", "Gualaceo");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await page.getByText("Perfil actualizado.").waitFor({ timeout: 15000 });
  ok("guardar muestra confirmación", true);
  await page.getByRole("link", { name: /Mi perfil \(Finca Temporal E2E\)/ }).waitFor({ timeout: 10000 });
  ok("la cabecera muestra el nombre nuevo", true);
  const { rows } = await db.query("select display_name, org_name, canton, role, is_demo from public.profiles where id = $1", [userId]);
  const p = rows[0];
  ok("la DB guardó nombre, organización y cantón",
    p?.display_name === "Finca Temporal E2E" && p?.org_name === "Asociación E2E" && p?.canton === "Gualaceo", JSON.stringify(p));
  ok("el rol no cambió y no es demo", p?.role === "producer" && p?.is_demo === false);

  await page.goto(`${base}/comprador/perfil`);
  await page.waitForURL(`${base}/productor`, { timeout: 15000 });
  ok("un productor no entra al perfil de comprador", true);
  await page.goto(`${base}/registro`);
  await page.waitForURL(`${base}/productor`, { timeout: 15000 });
  ok("con sesión, /registro redirige a su sección", true);

  console.log("Registro");
  await page.context().clearCookies();
  await page.goto(`${base}/login`);
  await page.getByRole("link", { name: "Crear cuenta" }).click();
  await page.waitForURL(`${base}/registro`, { timeout: 15000 });
  ok("el login enlaza a /registro", true);
  await page.goto(`${base}/registro?rol=comprador`);
  await page.getByRole("button", { name: "Crear cuenta" }).waitFor();
  ok("?rol=comprador preselecciona comprador", await page.locator("input[name=role][value=buyer]").isChecked());
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await page.getByText("Escribe tu nombre.").waitFor({ timeout: 5000 });
  ok("formulario vacío muestra errores", await page.getByText("Escribe un correo válido.").isVisible());

  await page.fill("[name=display_name]:visible", "Cafetería Temporal E2E");
  await page.fill("[name=org_name]:visible", "Café E2E");
  await page.selectOption("[name=canton]:visible", "Cuenca");
  await page.fill("[name=email]:visible", signupEmail);
  await page.fill("[name=password]:visible", password);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  const outcome = await Promise.race([
    page.waitForURL(`${base}/comprador`, { timeout: 20000 }).then(() => "session"),
    page.getByText("Te enviamos un enlace").waitFor({ timeout: 20000 }).then(() => "check-email"),
    page.locator("form [role=alert]").waitFor({ timeout: 20000 }).then(() => "error"),
  ]).catch(() => "nada");

  if (outcome === "session") {
    const r = await db.query(
      "select p.role, p.org_name, p.canton, p.is_demo from public.profiles p join auth.users u on u.id = p.id where u.email = $1",
      [signupEmail],
    );
    const s = r.rows[0];
    ok("registro sin confirmación: entra a /comprador con el perfil completo",
      s?.role === "buyer" && s?.org_name === "Café E2E" && s?.canton === "Cuenca" && s?.is_demo === false, JSON.stringify(s));
  } else if (outcome === "check-email") {
    ok("registro con confirmación: pide revisar el correo", true);
  } else {
    const msg = outcome === "error" ? await page.locator("form [role=alert]").first().innerText() : "sin respuesta";
    console.log(`    (Supabase exige confirmar el correo y rechazó la dirección de prueba: ${msg})`);
    ok("registro rechazado muestra un error claro", outcome === "error", msg);
  }

  ok("sin errores de consola", consoleErrors.length === 0, consoleErrors.join(" | "));
} finally {
  await browser.close();
  const { rows } = await db.query("select id from auth.users where email in ($1, $2)", [tempEmail, signupEmail]);
  for (const r of rows) await admin.auth.admin.deleteUser(r.id);
  const left = await db.query("select count(*)::int as n from auth.users where email in ($1, $2)", [tempEmail, signupEmail]);
  console.log(`  limpieza: usuarios temporales restantes = ${left.rows[0].n}`);
  await db.end();
}

console.log(`\nResultado: ${pass} OK, ${fail} fallos`);
process.exit(fail ? 1 : 0);
