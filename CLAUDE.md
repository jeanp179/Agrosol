# AgroSOL — Contexto del proyecto para Claude Code

> Del campo a tu cocina, directamente.
> MVP para hackathon de Solana (27–29 nov 2026). Entregable final: **video demo con speech**.
> Equipo de 4 personas trabajando en el mismo repo.

## Producto

Marketplace B2B que conecta productores agrícolas del Azuay (Ecuador) con compradores
profesionales (restaurantes, hoteles, cafeterías, catering) en Cuenca.
No es un marketplace para revendedores. No afirmamos poder impedir técnicamente la reventa.

### Propuesta de valor
El restaurante compra a varios productores en **un solo pedido**, les paga en dólares digitales
(USDC, Ecuador está dolarizado) en **una sola transacción atómica**, y ambos obtienen un
comprobante verificable que nadie puede alterar.

### Flujo de la demo (lo ÚNICO que debe funcionar de punta a punta)
1. Productor inicia sesión y publica una cosecha (producto, precio/kg, kg disponibles, fecha de cosecha, foto).
2. Restaurante inicia sesión, busca un producto y pide una cantidad (ej. 50 kg de zanahoria,
   que el sistema cubre con 20 + 18 + 12 kg de tres productores por $29.60).
3. Si ningún productor cubre la cantidad, el sistema propone una **combinación** de ofertas
   (greedy por menor precio); el comprador la ajusta y confirma UN pedido.
4. El pedido se divide en un **subpedido por productor**; el inventario se reserva atómicamente.
5. Cada productor acepta o rechaza su subpedido.
6. El comprador conecta wallet y firma UNA transacción en Devnet: N transferencias USDC
   (una por productor aceptado) + instrucción Memo con `AGROSOL:v1:<sha256>`.
7. El backend verifica la transacción on-chain y solo entonces marca "Pagado".
8. Comprador y productor ven el comprobante: detalle, hash recalculable, firma y enlace al explorador.

### Fuera de alcance (NO construir)
Pedidos recurrentes, escrow, programa Anchor, token propio, NFTs, chat, reseñas, logística,
mapas, push, panel admin (usar seed SQL), KYC, precios dinámicos, app nativa, pagos móviles,
multi-idioma. Si algo no está en el flujo de la demo, no se construye sin aprobación del equipo.

## Stack

- Next.js (App Router) + TypeScript estricto + Tailwind CSS + shadcn/ui
- Supabase: Postgres, Auth (email + contraseña), RLS, funciones RPC en SQL
- Solana Devnet:
  - Cliente: `@solana/kit`, `@solana/react`, `@solana/kit-plugin-wallet`, `@solana/kit-plugin-rpc`
  - Programas: `@solana-program/token`, `@solana-program/memo`
  - **Plan B** si Kit da problemas serios en la prueba de humo: plantilla oficial
    `@solana/web3.js` v3 + la versión estable actual de `@solana/wallet-adapter-*`; verificar la
    versión en npm antes de usarla. Decidir una vez y no mezclar.
- USDC Devnet (Circle): mint `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU`, 6 decimales.
  Faucet: https://faucet.circle.com — SOL Devnet: https://faucet.solana.com
- Despliegue opcional: Vercel. La demo puede grabarse en local.

### Documentación oficial (consultar ANTES de escribir código Solana)
- https://solana.com/docs/clients/official/javascript
- https://solana.com/docs/frontend/nextjs-solana
- https://solana.com/docs/frontend/web3-compat
- https://solana.com/docs/payments/send-payments/payment-with-memo
- https://developers.circle.com/stablecoins/quickstart-transfer-10-usdc-on-solana
Si una API no aparece en la documentación o en los tipos del paquete instalado, NO la uses.
Revisa `node_modules/<paquete>` y sus tipos antes de suponer firmas de funciones.

## Reglas de Solana

- Nada de datos personales ni comerciales en la cadena. El memo lleva solo `AGROSOL:v1:<sha256hex>`.
- Hash = SHA-256 de un JSON canónico del pedido (claves ordenadas) + `hash_salt` aleatoria (32 bytes)
  guardada en la DB. La sal evita adivinar el contenido por fuerza bruta.
- La transacción de pago incluye creación **idempotente** de la ATA de USDC de cada productor.
- Montos on-chain en unidades base (bigint, 6 decimales). En la DB, USD como numeric(12,2);
  convertir con una sola función probada, nunca con floats.
- **Verificación solo en el servidor** (route handler en runtime Node). Comprobar:
  1. la tx existe, `confirmed`/`finalized`, sin `err`;
  2. deltas de token balances: mint correcto, ATA de cada productor, monto exacto;
  3. el firmante es la wallet verificada del comprador;
  4. el memo coincide con `order_hash`;
  5. `tx_signature` no usada antes (UNIQUE en `payments`).
- Nunca mostrar "Pagado" con base en lo que dice el navegador.
- No simular blockchain con botones decorativos. Cada operación mostrada es real en Devnet.
- Ninguna clave privada en el frontend ni en el repo. El backend no necesita firmar pagos.
- La wallet se vincula al perfil firmando un mensaje con nonce de un solo uso, verificado en el servidor.

## Modelo de datos

- `profiles` (id = auth.uid, role `producer|buyer`, display_name, org_name, canton, is_demo)
- `wallets` (user_id, address UNIQUE, verified_at)
- `wallet_nonces` (user_id, nonce, expires_at, used_at)
- `products` (catálogo base: nombre, unidad por defecto, categoría)
- `listings` (producer_id, product_id, unit, price_per_unit, qty_available, qty_reserved,
  harvest_date, available_until, photo_url, status)
- `orders` (buyer_id, status, total, idempotency_key UNIQUE, order_hash, hash_salt, created_at)
- `supplier_orders` (order_id, producer_id, subtotal, status `pending|accepted|rejected|paid`)
- `order_items` (supplier_order_id, listing_id, quantity, unit_price copiado)
- `payments` (order_id, tx_signature UNIQUE, payer_wallet, amount_base_units, status
  `submitted|verified|failed`, slot, verified_at, failure_reason)
- `order_events` (auditoría de cambios de estado)

Constraints: cantidades > 0, precios > 0, `qty_reserved <= qty_available`.
Las operaciones críticas van en funciones RPC con transacción y `SELECT ... FOR UPDATE`:
`create_order` (con idempotency_key), `respond_supplier_order`, liberar reserva al rechazar.
Los estados de pago solo los escribe el servidor (service role).

## Seguridad
- RLS en TODAS las tablas. Probar cada política con usuarios reales de cada rol, no con service role.
- Protección de rutas por rol (middleware + verificación en el servidor).
- Validación con Zod en el cliente y en el servidor.
- `SUPABASE_SERVICE_ROLE_KEY` solo en el servidor. Nunca con prefijo `NEXT_PUBLIC_`.
- `.env.local` en `.gitignore`; mantener `.env.example` actualizado.

## Datos de demo
Todos los productores, asociaciones y compradores son ficticios, con `is_demo = true` y un badge
visible "Datos de demostración". Nunca presentarlos como clientes reales.
Fotos: propias o con licencia libre (Unsplash/Pexels con atribución). Nada de Google Images.

## Diseño
Agricultura moderna + tecnología. Verde oscuro, blanco, tonos tierra y neutros. Tipografía legible.
Mobile-first y responsive. Tarjetas de producto con foto. Dos experiencias separadas:
`/productor/*` y `/comprador/*`. Estados vacíos, de carga y de error siempre diseñados.

**Leer `DESIGN.md` antes de crear o modificar cualquier interfaz.** Es la referencia de diseño
(inspirada en Stripe) para tipografía, espaciado, jerarquía, componentes y estados. Si choca con
esta sección, manda esta sección: la paleta de AgroSOL (verde oscuro, blanco, tonos tierra) reemplaza
los colores de marca de Stripe, y el producto no debe parecer ni presentarse como Stripe.

## Forma de trabajar
- Módulos pequeños. Después de cada módulo: `npm run lint`, `npm run typecheck`, las pruebas
  que apliquen y una verificación manual. No avanzar con errores críticos.
- Al terminar un módulo, explicar en 3–5 líneas qué se construyó y cómo probarlo.
- Mantener `docs/TASKS.md` con tareas pendientes y completadas (y quién las tiene).
- Ser crítico: si una instrucción contradice este archivo o introduce riesgo, decirlo antes de ejecutar.
- No inventar APIs, versiones ni datos.
- Commits pequeños y descriptivos; una rama por persona/módulo.
