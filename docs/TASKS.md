# AgroSOL — Tareas

> Actualizar al empezar y al terminar cada tarea. Columna "Quién": nombre de la persona del equipo.
> Flujo de la demo completo en `CLAUDE.md`. Diseño técnico en `docs/DESIGN.md`.

## ✅ Completadas

| # | Tarea | Quién |
|---|---|---|
| 1 | Proyecto base: Next.js 16 + TS estricto + Tailwind + shadcn/ui + zod + Supabase SDK, scripts lint/typecheck, `.env.example` | Jean + Claude |
| 2 | `docs/DESIGN.md`, estructura de carpetas, layouts y páginas vacías con navegación y paleta | Jean + Claude |
| 3a | Migración `0001_init.sql` + `seed.sql` escritos y probados en PGlite (`npm run test:db`, 40 pruebas) | Jean + Claude |
| 3b | Supabase real: migración + 5 usuarios demo + seed; RLS probada con usuarios reales de cada rol (15/15) | Jean + Claude |

## 🔄 En curso

| # | Tarea | Quién |
|---|---|---|
| 4 | Prueba de humo Solana en `/dev/smoke` — código listo; falta probar con wallet real en el navegador | Jean |

## 📋 Pendientes

| # | Tarea | Paso demo | Quién |
|---|---|---|---|
| 5 | Clientes Supabase (`lib/supabase`: navegador, servidor, admin solo-servidor) | — | — |
| 6 | Login email + contraseña y redirección por rol | 1, 2 | — |
| 7 | `src/proxy.ts` + verificación de rol en layouts de servidor | — | — |
| 8 | Probar cada política RLS con usuarios reales de cada rol (no service role) | — | — |
| 9 | Publicar cosecha: formulario + Zod + subida de foto a Storage | 1 | — |
| 10 | Catálogo/búsqueda del comprador con `ListingCard` | 2 | — |
| 11 | `combine.ts` (greedy) + pruebas unitarias | 3 | — |
| 12 | `money.ts` (USD ↔ unidades base, sin floats) + pruebas | 6 | — |
| 13 | Crear pedido con `create_order` + idempotency key | 3, 4 | — |
| 14 | Productor acepta/rechaza con `respond_supplier_order` | 5 | — |
| 15 | Vincular wallet: nonce + firma de mensaje verificada en servidor | 6 | — |
| 16 | `hash.ts` (JSON canónico + sal + sha256) + pruebas | 6, 8 | — |
| 17 | Construir y firmar la tx de pago (ATA idempotente + N transferencias + memo) | 6 | — |
| 18 | `POST /api/payments/verify` con las 5 comprobaciones | 7 | — |
| 19 | Comprobante con hash recalculable y enlace al explorador | 8 | — |
| 20 | Fotos de demo con licencia libre + atribución | — | — |
| 21 | Ensayo completo de la demo + guion del video (escenario: 50 kg de zanahoria = 20 + 18 + 12, $29.60) | — | — |
| 22 | Proteger u ocultar `/dev/smoke` antes de publicar (hoy solo se oculta en Vercel production) | — | — |
