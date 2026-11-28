// Abre cada página en Chrome real (headless) y falla si hay errores en la consola del navegador
// (hidratación, avisos de Next como "uncached data… outside of <Suspense>", excepciones).
// Requiere: la app corriendo (npm run dev) y Google Chrome instalado (no descarga navegadores).
// Uso: npm run test:hydration   (BASE_URL opcional, por defecto http://localhost:3000)
import fs from "node:fs";
import path from "node:path";
import { createServerClient } from "@supabase/ssr";
import pg from "pg";
import { chromium } from "playwright-core";

const root = path.resolve(import.meta.dirname, "../..");
const base = process.env.BASE_URL ?? "http://localhost:3000";
const env = Object.fromEntries(
  fs.readFileSync(path.join(root, ".env.local"), "utf8").split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
);
const creds = JSON.parse(fs.readFileSync(path.join(root, ".demo-users.local.json"), "utf8"));

// [usuario o null, rutas]. Agregar aquí las páginas nuevas de cada bloque.
const SUITES = [
  [null, ["/", "/login", "/registro", "/registro?rol=productor", "/dev/smoke"]],
  [
    "demo.productor1@example.com",
    [
      "/productor",
      "/productor/cosechas",
      "/productor/cosechas/nueva",
      "/productor/cosechas/00000000-0000-4000-b000-000000000001/editar",
      "/productor/pedidos",
      "/productor/wallet",
      "/productor/perfil",
    ],
  ],
  [
    "demo.comprador@example.com",
    [
      "/comprador",
      "/comprador?q=zanahoria&canton=Paute&max=0,6",
      "/comprador/pedido/nuevo?producto=00000000-0000-4000-a000-000000000001&cantidad=50",
      "/comprador/pedidos",
      "/comprador/wallet",
      "/comprador/perfil",
    ],
  ],
];

// Detalle de un pedido "Listo para pagar" del comprador demo (panel de pago con ClientOnly), si existe.
{
  const db = new pg.Client({ connectionString: env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
  await db.connect();
  const { rows } = await db.query(`select o.id from public.orders o join auth.users u on u.id = o.buyer_id
    where u.email = 'demo.comprador@example.com' and o.status in ('awaiting_payment', 'paid') order by o.created_at desc limit 1`);
  await db.end();
  if (rows[0]) SUITES[2][1].push(`/comprador/pedidos/${rows[0].id}`);
}

async function cookiesFor(email) {
  const jar = new Map();
  const sb = createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (cs) => cs.forEach((c) => jar.set(c.name, c.value)),
    },
  });
  const { error } = await sb.auth.signInWithPassword({ email, password: creds[email] });
  if (error) throw new Error(`login ${email}: ${error.message}`);
  return [...jar].map(([name, value]) => ({ name, value, url: base }));
}

const HYDRATION = /hydrat|did not match|server rendered/i;
const browser = await chromium.launch({ channel: "chrome", headless: true });
let failures = 0;
try {
  for (const [email, routes] of SUITES) {
    const ctx = await browser.newContext();
    if (email) await ctx.addCookies(await cookiesFor(email));
    for (const route of routes) {
      const page = await ctx.newPage();
      const problems = [];
      page.on("console", (m) => {
        if (m.type() === "error" || HYDRATION.test(m.text())) problems.push(m.text().split("\n")[0].slice(0, 200));
      });
      page.on("pageerror", (e) => problems.push(e.message.split("\n")[0].slice(0, 200)));
      await page.goto(base + route, { waitUntil: "networkidle" });
      await page.waitForTimeout(1500); // hidratación + detección de wallets
      const who = email ? email.split("@")[0] : "sin sesión";
      console.log(`  ${problems.length ? "✗" : "✓"} ${route} (${who})${problems.length ? " → " + problems.join(" | ") : ""}`);
      failures += problems.length;
      await page.close();
    }
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(`\nResultado: ${failures ? failures + " error(es) en consola" : "consola limpia (sin hidratación ni avisos de Next)"}`);
process.exit(failures ? 1 : 0);
