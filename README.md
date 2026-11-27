# AgroSOL

> Del campo a tu cocina, directamente.

Marketplace B2B que conecta a **productores agrícolas del Azuay (Ecuador)** con **restaurantes, hoteles y cafeterías de Cuenca**, sin intermediarios. MVP para un hackathon de Solana.

> ⚠️ **Todos los datos son ficticios de demostración.** Productores, asociaciones, restaurantes, precios y pedidos son inventados (marcados `is_demo` y con el aviso «Datos de demostración» en la app). Los pagos usan **Solana Devnet**: USDC de prueba, sin valor real.

## El problema

Los restaurantes compran a intermediarios que se quedan con buena parte del precio, y comprar directo a varios productores pequeños implica coordinar varios pedidos, varios pagos y ningún comprobante confiable.

## Cómo funciona

1. El **productor** publica su cosecha (producto, precio/kg, kg disponibles, fecha, foto).
2. El **comprador** pide una cantidad (ej. 50 kg de zanahoria). Si ningún productor la cubre solo, AgroSOL propone una **combinación por menor precio** (20 + 18 + 12 kg de tres productores) que el comprador puede ajustar.
3. Se crea **un solo pedido** con un subpedido por productor y el inventario se reserva de forma atómica.
4. Cada productor **acepta o rechaza**; lo rechazado se libera y queda fuera.
5. El comprador paga a todos los que aceptaron en **una sola transacción de Solana**.
6. Ambos ven un **comprobante verificable** que nadie puede alterar.

## Solana en el proyecto

- **Pago en USDC (Devnet), atómico:** una transacción con, por cada productor aceptado, la creación idempotente de su cuenta USDC + una transferencia `transferChecked` por su monto exacto. O se paga a todos, o a ninguno.
- **Memo con hash:** la misma transacción lleva el memo `AGROSOL:v1:<sha256>`, donde el hash es SHA-256 del JSON canónico del pedido + una sal aleatoria guardada en la base de datos. En la cadena no va ningún dato personal ni comercial.
- **Verificación solo en el servidor:** `POST /api/payments/verify` comprueba que la transacción esté confirmada y sin error, que cada productor recibió el monto exacto del mint de USDC correcto, que la firmó la wallet vinculada del comprador, que el memo coincide con el hash y que la firma no se usó antes. Solo entonces el pedido pasa a «Pagado» (el navegador nunca lo marca).
- **Wallets vinculadas con firma:** cada usuario vincula su wallet firmando un mensaje con un nonce de un solo uso, verificado en el servidor.
- **Comprobante:** el botón «Verificar integridad» recalcula el hash en el navegador y lo compara con el memo leído directamente de Devnet, con enlace a Solana Explorer.

## Stack

Next.js 16 (App Router) · TypeScript estricto · Tailwind CSS + shadcn/ui · Zod · Supabase (Postgres, Auth, RLS, funciones RPC, Storage) · Solana Kit (`@solana/kit`, `@solana/react`, `@solana/kit-plugin-wallet`, `@solana/kit-plugin-rpc`, `@solana-program/token`, `@solana-program/memo`).

## Correrlo localmente

Requisitos: Node.js 24+, un proyecto de Supabase y una wallet como Phantom en **Devnet**.

```bash
npm install
cp .env.example .env.local   # completa las variables (ver comentarios en el archivo)
npm run db:setup             # migraciones + usuarios demo + datos de ejemplo + prueba de RLS
npm run dev                  # http://localhost:3000
```

- `.env.local` nunca se sube al repositorio. `SUPABASE_SERVICE_ROLE_KEY` y `SUPABASE_DB_URL` son solo de servidor.
- `npm run db:setup` crea los usuarios demo y guarda sus contraseñas en `.demo-users.local.json` (también fuera de git).
- Fondos de prueba: SOL en [faucet.solana.com](https://faucet.solana.com) y USDC Devnet en [faucet.circle.com](https://faucet.circle.com).
- Antes de un ensayo: `npm run demo:reset` deja la demo como recién sembrada (solo datos demo).

### Pruebas

`npm run lint` · `npm run typecheck` · `npm run test:unit` · `npm run test:db` (Postgres en memoria). Con la app corriendo: `test:auth`, `test:hydration`, `test:producer`, `test:buyer`, `test:respond`, `test:payment` (este último contra Solana Devnet real, sin claves privadas).

Más detalle técnico en [`docs/DESIGN.md`](docs/DESIGN.md) y tareas en [`docs/TASKS.md`](docs/TASKS.md).
