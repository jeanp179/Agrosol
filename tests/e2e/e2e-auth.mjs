// Protección de rutas con sesiones reales (usuarios demo). Requiere la app corriendo: npm run dev
// Uso: npm run test:auth   (BASE_URL opcional, por defecto http://localhost:3000)
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const root = path.resolve(import.meta.dirname, "../.."); const base = process.env.BASE_URL ?? "http://localhost:3000";
const req = createRequire(path.join(root, "package.json")); // usa las dependencias del proyecto
const { createServerClient } = req("@supabase/ssr");
const env = Object.fromEntries(fs.readFileSync(path.join(root, ".env.local"), "utf8").split(/\r?\n/)
  .filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]));
const creds = JSON.parse(fs.readFileSync(path.join(root, ".demo-users.local.json"), "utf8"));

async function sessionCookies(email) {
  const jar = new Map();
  const sb = createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (cs) => cs.forEach((c) => jar.set(c.name, c.value)) },
  });
  const { error } = await sb.auth.signInWithPassword({ email, password: creds[email] });
  if (error) throw error;
  return [...jar].map(([n, v]) => `${n}=${v}`).join("; ");
}

let pass = 0, fail = 0;
async function check(name, url, cookie, expect) {
  const r = await fetch(base + url, { headers: cookie ? { cookie } : {}, redirect: "manual" });
  const loc = r.headers.get("location");
  const body = r.status === 200 ? await r.text() : "";
  let good;
  if (expect.redirect) good = r.status >= 300 && r.status < 400 && new URL(loc, base).pathname === expect.redirect;
  else good = r.status === 200 && expect.contains.every((t) => body.includes(t));
  if (good) pass++; else fail++;
  console.log(`  ${good ? "✓" : "✗"} ${name} → ${r.status}${loc ? " " + new URL(loc, base).pathname : ""}`);
}

const P = await sessionCookies("demo.productor1@example.com");
const B = await sessionCookies("demo.comprador@example.com");
console.log("Sin sesión");
await check("/productor redirige a /login", "/productor", null, { redirect: "/login" });
await check("/comprador/pedidos redirige a /login", "/comprador/pedidos", null, { redirect: "/login" });
await check("/login se muestra", "/login", null, { contains: ["Iniciar sesión"] });
await check("/ (portada) es pública", "/", null, { contains: ["Del campo a tu cocina"] });
console.log("Productor (Huerta El Arrayán)");
await check("/productor muestra su panel y nombre", "/productor", P, { contains: ["Hola, productor", "Huerta El Arrayán"] });
await check("/productor/cosechas accesible", "/productor/cosechas", P, { contains: ["Mis cosechas"] });
await check("/comprador lo manda a /productor", "/comprador", P, { redirect: "/productor" });
await check("/login con sesión lo manda a /productor", "/login", P, { redirect: "/productor" });
console.log("Comprador (Restaurante Demo El Fogón)");
await check("/comprador muestra catálogo y nombre", "/comprador", B, { contains: ["Buscar productos", "Restaurante Demo El Fogón"] });
await check("/productor/cosechas lo manda a /comprador", "/productor/cosechas", B, { redirect: "/comprador" });
console.log(`\nResultado: ${pass} OK, ${fail} fallos`);
process.exit(fail ? 1 : 0);
