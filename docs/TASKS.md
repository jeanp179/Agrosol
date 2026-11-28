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
| 5 | Cliente Supabase de servidor (`lib/supabase/server.ts`) + capa de sesión `lib/auth.ts`. (Navegador y admin: cuando se necesiten) | Jean + Claude |
| 6 | Login email + contraseña (Server Action + Zod cliente/servidor), salir, redirección por rol | Jean + Claude |
| 7 | `src/proxy.ts` (sesión + redirección optimista) + `requireRole` en layout **y en cada página**; `npm run test:auth` | Jean + Claude |
| 8 | RLS probada con usuarios reales de cada rol (`npm run db:setup`, 15 pruebas) | Jean + Claude |
| 9 | Panel del productor: resumen, publicar (Zod + foto en Storage, migración 0002), editar, listar; `npm run test:producer` | Jean + Claude |
| 9b | Precio y cantidad aceptan coma o punto (`lib/validation/decimal.ts`); `npm run test:unit` | Jean + Claude |
| 10 | Catálogo del comprador: búsqueda por producto, filtros por cantón y precio, tarjetas con foto | Jean + Claude |
| 11 | `combine.ts` (greedy por menor precio) + pruebas unitarias (seed 50 kg = 20 + 18 + 12) | Jean + Claude |
| 12 | `money.ts`: centavos/milésimas en bigint, redondeo igual a Postgres, centavos → unidades USDC; pruebas | Jean + Claude |
| 13 | Armar y crear pedido (`create_order`, idempotency key del cliente, aviso si cambió el inventario), detalle y lista de pedidos; `npm run test:buyer` | Jean + Claude |
| 14 | Productor acepta/rechaza (con confirmación) vía `respond_supplier_order`; comprador ve aceptados/rechazados/pendientes y total a pagar; contador y lista con la misma fuente; `npm run test:respond` | Jean + Claude |
| 14b | `npm run demo:reset` (solo datos demo, transacción, `--dry-run`, se niega si hay pedidos no demo) | Jean + Claude |
| 15 | Vincular wallet (comprador y productor): nonce de un solo uso + firma de mensaje verificada en servidor; dirección única | Jean + Claude |
| 16 | `hash.ts`: JSON canónico + sal + SHA-256, calculado una vez antes de pagar; pruebas | Jean + Claude |
| 17 | Pago: plan del servidor (wallets, montos, memo) + UNA tx (ATA idempotente + transferencias + memo) | Jean + Claude |
| 18 | `POST /api/payments/verify` con las 5 comprobaciones; `failure_reason`; `npm run test:payment` (Devnet real) | Jean + Claude |
| 19 | Comprobante (comprador y productor) con «Verificar integridad» en el navegador y enlace al explorador | Jean + Claude |
| 24 | Registro de cuentas (`/registro` + `/auth/confirm`) y edición de perfil (`/productor/perfil`, `/comprador/perfil`); `npm run test:profile` | Jean + Claude |
| 25 | Imágenes de marca editables en `public/brand/` (fondo del héroe y logo de inicio, login, productor y comprador); rutas en `src/lib/brand.ts` | Jean + Claude |

## 🔄 En curso

| # | Tarea | Quién |
|---|---|---|
| 4 | Prueba de humo Solana en `/dev/smoke` — código listo; falta probar con wallet real en el navegador | Jean |
| 15–19 | Probar con Phantom: vincular 3 cuentas y pagar el pedido #b4cc2073 en Devnet | Jean |

## 📋 Pendientes

| # | Tarea | Paso demo | Quién |
|---|---|---|---|
| 20 | Fotos de demo con licencia libre + atribución | — | — |
| 21 | Ensayo completo de la demo + guion del video (escenario: 50 kg de zanahoria = 20 + 18 + 12, $29.60) | — | — |
| 22 | Proteger u ocultar `/dev/smoke` antes de publicar (hoy solo se oculta en Vercel production) | — | — |
| 23 | Demo pública en https://agrosol-peach.vercel.app (desplegada desde `main`). Falta: desactivar «Confirm email» en Supabase para que el registro funcione sin SMTP propio | — | Jean |
