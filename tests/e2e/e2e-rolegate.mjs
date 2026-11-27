// Uso: npm run test:auth (se ejecuta después de e2e-auth). Requiere la app corriendo.
// Usuario temporal: JWT dice "producer" pero profiles.role = 'buyer'. El proxy lo deja pasar;
// RoleGate (servidor) debe impedir que vea contenido del productor. Al final se borra el usuario.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import pg from "pg";
const root = path.resolve(import.meta.dirname, "../.."); const base = process.env.BASE_URL ?? "http://localhost:3000";
const req = createRequire(path.join(root, "package.json")); // usa las dependencias del proyecto
const { createServerClient } = req("@supabase/ssr");
const { createClient } = req("@supabase/supabase-js");
const env = Object.fromEntries(fs.readFileSync(path.join(root, ".env.local"), "utf8").split(/\r?\n/)
  .filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]));
const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const db = new pg.Client({ connectionString: env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
await db.connect();

const email = `tmp.rolegate.${Date.now()}@example.com`, password = crypto.randomBytes(12).toString("base64url");
const { data: created, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { role: "producer" } });
if (error) throw error;
let ok = false;
try {
  await db.query("update public.profiles set role='buyer', display_name='Temporal RoleGate' where id=$1", [created.user.id]);
  const jar = new Map();
  const sb = createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (cs) => cs.forEach((c) => jar.set(c.name, c.value)) },
  });
  await sb.auth.signInWithPassword({ email, password });
  const cookie = [...jar].map(([n, v]) => `${n}=${v}`).join("; ");
  const r = await fetch(`${base}/productor/cosechas`, { headers: { cookie }, redirect: "manual" });
  const body = await r.text();
  const leaked = body.includes("Mis cosechas") && body.includes("Lo que tienes publicado");
  const redirected = /NEXT_REDIRECT|\/comprador/.test(body) || (r.status >= 300 && r.status < 400);
  console.log(`  proxy dejó pasar: ${r.status === 200 ? "sí (esperado: el JWT dice producer)" : "no (" + r.status + ")"}`);
  console.log(`  ${!leaked ? "✓" : "✗"} NO se mostró contenido del productor`);
  console.log(`  ${redirected ? "✓" : "✗"} el servidor redirige a /comprador`);
  ok = !leaked && redirected;
} finally {
  await admin.auth.admin.deleteUser(created.user.id);
  const left = (await db.query("select count(*)::int n from auth.users where email like 'tmp.rolegate.%'")).rows[0].n;
  console.log(`  limpieza: usuarios temporales restantes = ${left}`);
  await db.end();
}
process.exit(ok ? 0 : 1);
