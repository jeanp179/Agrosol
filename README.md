# AgroSOL

> Del campo a tu cocina, directamente.

## 1. Resumen

- **Qué es:** un marketplace B2B web (Next.js + Supabase + Solana) para comprar productos agrícolas directo al productor.
- **Para quién:** productores agrícolas del Azuay (Ecuador) y compradores profesionales de Cuenca: restaurantes, hoteles, cafeterías y catering.
- **Problema:** comprar a varios productores pequeños sin intermediarios exige coordinar varios pedidos y varios pagos, sin un comprobante confiable.
- **Qué hace la app:** un solo pedido se reparte automáticamente entre varios productores (combinación por menor precio), cada productor acepta o rechaza su parte, y el comprador paga a todos los que aceptaron.
- **Qué hace Solana:** el pago es **una sola transacción en Devnet** con una transferencia USDC por productor y un memo `AGROSOL:v1:<sha256>`. El servidor la verifica on-chain antes de marcar el pedido como pagado, y ambas partes pueden recalcular el hash.

---

## 2. El problema

En el Azuay muchos productores son pequeños. Los restaurantes y hoteles de Cuenca les compran a través de intermediarios, porque comprarles directo implica negociar, pedir y pagar a cada uno por separado. AgroSOL junta esa compra en **un pedido**, **un pago** y **un comprobante**.

**Por qué USDC:** Ecuador usa el dólar estadounidense como moneda oficial desde el año 2000. Un dólar digital (USDC) no requiere conversión de moneda para comprador ni productor, y los montos de la app (USD con 2 decimales) se traducen 1:1 a unidades base de USDC (6 decimales) en [`src/lib/orders/money.ts`](src/lib/orders/money.ts#L42).

> ⚠️ **Todos los datos son ficticios de demostración.** Productores, asociaciones, restaurante, precios y pedidos los crea [`supabase/seed.sql`](supabase/seed.sql). Los perfiles tienen `is_demo = true` y la interfaz muestra siempre el aviso «Datos de demostración» ([`src/components/common/demo-badge.tsx`](src/components/common/demo-badge.tsx)). Los pagos usan **Solana Devnet** con USDC de prueba, sin valor real.

---

## 3. Flujo completo de la demo

Escenario del seed: el restaurante pide **50 kg de zanahoria**. Ningún productor tiene esa cantidad sola, así que la app propone **20 kg + 18 kg + 12 kg** de tres productores, por **$29,60**. La oferta más cara ($0,80/kg) queda fuera.

| # | Paso | Quién | Ruta / pantalla | Implementación |
|---|---|---|---|---|
| 1 | Inicia sesión (correo + contraseña) y llega a su sección según su rol | Ambos | `/login` | [`src/app/login/actions.ts`](src/app/login/actions.ts), [`src/proxy.ts`](src/proxy.ts) |
| 2 | Publica una cosecha: producto, precio/kg, kg, fecha de cosecha y foto. Acepta coma o punto decimal | Productor | `/productor/cosechas/nueva` | [`src/app/productor/cosechas/actions.ts`](src/app/productor/cosechas/actions.ts), [`src/lib/validation/decimal.ts`](src/lib/validation/decimal.ts) |
| 3 | Ve y edita sus cosechas (cantidad reservada, pausar) | Productor | `/productor/cosechas`, `/productor/cosechas/[id]/editar` | [`src/lib/data/listings.ts`](src/lib/data/listings.ts) |
| 4 | Busca en el catálogo con filtros por producto, cantón y precio | Comprador | `/comprador` | [`src/app/comprador/page.tsx`](src/app/comprador/page.tsx), [`src/lib/data/catalog.ts`](src/lib/data/catalog.ts) |
| 5 | Escribe la cantidad. Recibe una **combinación** editable (quitar, agregar o ajustar partes) con subtotales exactos | Comprador | `/comprador/pedido/nuevo?producto=…` | [`src/app/comprador/pedido/nuevo/order-builder.tsx`](src/app/comprador/pedido/nuevo/order-builder.tsx), [`src/lib/orders/combine.ts`](src/lib/orders/combine.ts) |
| 6 | Confirma **un** pedido: se crea un subpedido por productor y el inventario se reserva de forma atómica | Comprador | (acción) → `/comprador/pedidos/[id]` | [`src/app/comprador/pedido/actions.ts`](src/app/comprador/pedido/actions.ts), RPC `create_order` en [`0001_init.sql`](supabase/migrations/0001_init.sql#L237) |
| 7 | Acepta o rechaza su subpedido (rechazar pide confirmación y libera el inventario) | Productor | `/productor/pedidos` | [`src/app/productor/pedidos/actions.ts`](src/app/productor/pedidos/actions.ts), RPC `respond_supplier_order` en [`0001_init.sql`](supabase/migrations/0001_init.sql#L376) |
| 8 | Ve aceptados, rechazados y pendientes, y el **total a pagar con solo lo aceptado**. Las partes rechazadas aparecen como «quedó fuera» | Comprador | `/comprador/pedidos/[id]` | [`src/app/comprador/pedidos/[id]/page.tsx`](src/app/comprador/pedidos/%5Bid%5D/page.tsx) |
| 9 | Vincula su wallet firmando un mensaje con nonce | Ambos | `/comprador/wallet`, `/productor/wallet` | [`src/lib/wallet/actions.ts`](src/lib/wallet/actions.ts), [`src/components/solana/wallet-link.tsx`](src/components/solana/wallet-link.tsx) |
| 10 | Paga con USDC (Devnet) en **una transacción**. El botón solo aparece si el pedido está «Listo para pagar» | Comprador | `/comprador/pedidos/[id]` | [`src/components/solana/pay-panel.tsx`](src/components/solana/pay-panel.tsx) |
| 11 | El servidor verifica on-chain y solo entonces marca «Pagado» | Servidor | `POST /api/payments/verify` | [`src/app/api/payments/verify/route.ts`](src/app/api/payments/verify/route.ts) |
| 12 | Comprobante: hash, firma, enlace al Explorer y «Verificar integridad» | Ambos | `/comprador/pedidos/[id]`, `/productor/pedidos/[id]` | [`src/components/receipt/receipt-card.tsx`](src/components/receipt/receipt-card.tsx), [`src/components/receipt/verify-integrity.tsx`](src/components/receipt/verify-integrity.tsx) |

Cuentas: `/registro` crea una cuenta nueva de productor o comprador (rol, nombre, organización y cantón del Azuay); el trigger `handle_new_user` crea el perfil y [`/auth/confirm`](src/app/auth/confirm/route.ts) atiende el enlace del correo si Supabase exige confirmarlo. Cada usuario edita su nombre, organización y cantón en `/productor/perfil` o `/comprador/perfil` (enlace con su nombre en la cabecera); el rol no se puede cambiar ([`src/lib/profile/actions.ts`](src/lib/profile/actions.ts)).

Ruta de desarrollo: `/dev/smoke` ([`src/app/dev/smoke/smoke-test.tsx`](src/app/dev/smoke/smoke-test.tsx)) envía 0.01 USDC con el memo `AGROSOL:v1:test` para probar la integración de forma aislada.

---

## 4. Integración con Solana

### 4.1 Qué ocurre on-chain: una transacción

[`pay-panel.tsx`](src/components/solana/pay-panel.tsx#L137) arma una lista de instrucciones y la envía con `client.sendTransaction(instructions)` ([línea 156](src/components/solana/pay-panel.tsx#L156)). Kit la envía como **una sola** transacción: o se ejecutan todas las instrucciones o ninguna.

Por cada productor que aceptó, en este orden:
1. `CreateIdempotent` del programa Associated Token: crea la cuenta USDC (ATA) del productor si no existe. La paga el comprador ([línea 142](src/components/solana/pay-panel.tsx#L142)).
2. `TransferChecked` del programa Token: transfiere el monto exacto con `decimals = 6` desde la ATA del comprador ([línea 143](src/components/solana/pay-panel.tsx#L143)).

Al final, **una** instrucción del programa Memo con `AGROSOL:v1:<order_hash>` ([línea 153](src/components/solana/pay-panel.tsx#L153)).

Los datos de la transacción (wallets de destino, montos en unidades base y memo) **no los decide el navegador**: los entrega el servidor en [`src/lib/payments/plan.ts`](src/lib/payments/plan.ts) a través de la acción `preparePayment` ([`src/app/comprador/pedidos/[id]/actions.ts`](src/app/comprador/pedidos/%5Bid%5D/actions.ts)). Si algún productor aceptado no tiene wallet vinculada, el pago se bloquea con un mensaje que dice cuál falta ([`plan.ts`](src/lib/payments/plan.ts#L80)). Antes de firmar, el navegador además exige que la wallet conectada sea la vinculada ([`pay-panel.tsx`](src/components/solana/pay-panel.tsx#L122)) y revisa el saldo de USDC y SOL.

**Qué NO se guarda on-chain:** nombres, correos, productos, cantidades ni precios. En la cadena solo están las transferencias de USDC entre direcciones y el memo con un hash de 64 caracteres hexadecimales. El detalle del pedido vive en Postgres, protegido por RLS.

### 4.2 Cómo se calcula el hash

Implementado en [`src/lib/orders/hash.ts`](src/lib/orders/hash.ts):

- **Payload** ([`buildHashPayload`](src/lib/orders/hash.ts#L50)): versión, `order_id`, moneda, mint, total y, por cada subpedido **aceptado**, `supplier_order_id`, `producer_id`, subtotal e ítems (`listing_id`, cantidad, precio unitario). Solo contiene identificadores y montos, sin nombres. Los números van como texto para que el resultado no dependa de cómo cada lenguaje formatea decimales.
- **JSON canónico** ([`canonicalJson`](src/lib/orders/hash.ts#L15)): claves ordenadas alfabéticamente en todos los niveles, sin espacios. Los arreglos se ordenan por id antes de serializar.
- **Hash** ([`computeOrderHash`](src/lib/orders/hash.ts#L30)): `SHA-256(jsonCanónico + hash_salt)` con Web Crypto, así que funciona igual en el servidor y en el navegador.
- **Sal:** 32 bytes aleatorios en hexadecimal, generados por Postgres al crear el pedido (`hash_salt` en [`0001_init.sql`](supabase/migrations/0001_init.sql)). Sin sal, alguien que conozca el formato podría probar combinaciones de productos, cantidades y precios hasta dar con el hash publicado en la cadena. La sal solo la pueden leer los participantes del pedido (RLS).
- **Se fija una vez:** al preparar el pago, con una escritura condicional `where order_hash is null` ([`plan.ts`](src/lib/payments/plan.ts#L94)). El JSON exacto se guarda en `orders.hash_payload` para poder recalcularlo después.

### 4.3 Los 5 controles de verificación en el servidor

`POST /api/payments/verify` ([`route.ts`](src/app/api/payments/verify/route.ts#L28)) primero confirma la sesión de un comprador y que el pedido sea suyo, usando RLS. La transacción se lee con `encoding: "base64"`, `maxSupportedTransactionVersion: 1` y `commitment: "confirmed"` ([línea 79](src/app/api/payments/verify/route.ts#L79)), y se decodifica con el decodificador oficial de Kit (`decodeTransactionFromRpcResponse` + `walkInstructions`) en [`src/lib/payments/tx-facts.ts`](src/lib/payments/tx-facts.ts). Luego la función pura [`verifyPayment`](src/lib/payments/verify.ts) aplica los controles:

| # | Control | Dónde |
|---|---|---|
| 1 | La transacción existe con commitment `confirmed` o `finalized` y `meta.err` es nulo. Si todavía no aparece, responde 202 y el cliente reintenta | [`route.ts` L79](src/app/api/payments/verify/route.ts#L79), [`verify.ts` L44](src/lib/payments/verify.ts#L44) |
| 2 | Deltas de token: por cada productor aceptado, la ATA derivada de su wallet vinculada recibió **exactamente** su monto, con el mint USDC Devnet y el dueño correctos. La ATA del comprador bajó exactamente el total | [`verify.ts` L75](src/lib/payments/verify.ts#L75), [`verify.ts` L88](src/lib/payments/verify.ts#L88) |
| 3 | La firmó la wallet vinculada del comprador | [`verify.ts` L49](src/lib/payments/verify.ts#L49) |
| 4 | El memo es igual a `AGROSOL:v1:<order_hash>` | [`verify.ts` L57](src/lib/payments/verify.ts#L57) |
| 5 | La firma no se usó antes: `payments.tx_signature` es `UNIQUE`, la ruta da un mensaje claro si la firma ya pertenece a otro pedido o ya fue rechazada, y un pedido solo admite un pago verificado | [`0001_init.sql` L123](supabase/migrations/0001_init.sql#L123), [`0001_init.sql` L134](supabase/migrations/0001_init.sql#L134), [`route.ts` L49](src/app/api/payments/verify/route.ts#L49) |

**Si un control falla,** el intento queda en `payments` con `status = 'failed'` y su `failure_reason`, y el comprobante lo muestra. **Si todos pasan,** la ruta llama a la RPC `confirm_order_payment` ([`0001_init.sql` L467](supabase/migrations/0001_init.sql#L467)), que solo puede ejecutar el `service_role`. Esa función vuelve a comprobar el monto contra el total ([L493](supabase/migrations/0001_init.sql#L493)) y, en una sola transacción de Postgres, marca subpedidos y pedido como `paid` y convierte la reserva de inventario en venta. **El navegador nunca marca un pedido como pagado.**

### 4.4 Vinculación de wallet con nonce firmado

1. [`requestWalletNonce`](src/lib/wallet/actions.ts#L18) crea un nonce aleatorio de 32 bytes en `wallet_nonces`, con expiración de 5 minutos. Esa tabla no tiene políticas RLS, así que solo la escribe el servidor.
2. La wallet firma un **mensaje de texto**, no una transacción, que incluye usuario, dirección, nonce y expiración ([`link-message.ts`](src/lib/wallet/link-message.ts)).
3. [`linkWallet`](src/lib/wallet/actions.ts#L48) consume el nonce en una sola sentencia (que sea del usuario, no esté usado y no haya expirado). Luego verifica la firma Ed25519 con `verifySignature` de Kit ([`verify-link.ts`](src/lib/wallet/verify-link.ts)).
4. La dirección se guarda en `wallets`, donde `address` y `user_id` son `UNIQUE`. Una dirección no puede pertenecer a dos cuentas ([`actions.ts` L67](src/lib/wallet/actions.ts#L67)).

### 4.5 Programas, mint y librerías

| Elemento | Valor |
|---|---|
| Red | Solana **Devnet** ([`src/lib/solana/config.ts`](src/lib/solana/config.ts)) |
| Mint USDC Devnet (Circle), 6 decimales | `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU` |
| Token Program | `TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA`. El mint USDC Devnet es del programa Token clásico, no de Token-2022 |
| Associated Token Program | `ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL` |
| Memo Program | `Memo4c2pN8afCj432Lb7RMVKi9PbQnnW7ewFFaV3oAH` (el que usa `@solana-program/memo` 0.16 por defecto) y `MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr` (Memo v3 clásico) |

**Por qué se aceptan los dos IDs de Memo:** `@solana-program/memo` 0.16 genera las instrucciones con `Memo4c2p…` y exporta el clásico como `LEGACY_MEMO_PROGRAM_ADDRESS_V3`. Ambos programas están desplegados y son ejecutables en Devnet. Así, el verificador ([`tx-facts.ts` L6](src/lib/payments/tx-facts.ts#L6)) también acepta un pago armado con herramientas que usan el ID clásico.

**Librerías** (rango declarado en `package.json` y versión exacta resuelta en `package-lock.json`):

| Paquete | Rango en `package.json` | Versión en `package-lock.json` |
|---|---|---|
| `@solana/kit` | `^8.6.0` | 8.6.0 |
| `@solana/react` | `^8.6.0` | 8.6.0 |
| `@solana/kit-plugin-wallet` | `^0.23.0` | 0.23.0 |
| `@solana/kit-plugin-rpc` | `^0.23.0` | 0.23.0 |
| `@solana-program/token` | `^0.18.0` | 0.18.0 |
| `@solana-program/memo` | `^0.16.0` | 0.16.0 |

El cliente se arma con el patrón de plugins de Kit (`createClient().use(walletSigner(...)).use(solanaRpc(...))`) en [`src/lib/solana/client.ts`](src/lib/solana/client.ts#L13). Las wallets se descubren con Wallet Standard (Phantom, Solflare, etc.).

### 4.6 Por qué no Anchor ni escrow (y qué haría falta en la fase 2)

**Por qué no en el MVP:**
- El MVP no necesita custodiar fondos. El comprador paga **después** de que los productores aceptan, y la atomicidad ya la da una sola transacción con varias transferencias.
- El valor de la blockchain aquí es el pago directo y el comprobante, y para eso alcanzan los programas oficiales Token y Memo.
- Un programa propio que guarde USDC de terceros exige auditoría y pruebas que no caben en el plazo de un hackathon. El alcance del proyecto excluye expresamente «escrow» y «programa Anchor» ([`CLAUDE.md`](CLAUDE.md)).

**Qué haría falta para un escrow en la fase 2:**
- un programa (por ejemplo, con Anchor) con una bóveda PDA por pedido que reciba el USDC del comprador;
- instrucciones para liberar el pago a cada productor cuando se confirme la entrega, y para devolverlo si no hay entrega en un plazo;
- reglas para disputas o un árbitro;
- pruebas del programa y una auditoría externa antes de usar USDC real en mainnet;
- adaptar la verificación del servidor a los eventos del programa en lugar de a transferencias directas.

### 4.7 Transacción real de ejemplo (Devnet)

Firma: `2wmSCvATXSynn48g7NnibGweW3QA6Fh8vGwuc3MoonMsPSXvYgJTGZctLKz7WCohA4391M8Vgb9ryeeHC9ro2NNr`

Explorer: <https://explorer.solana.com/tx/2wmSCvATXSynn48g7NnibGweW3QA6Fh8vGwuc3MoonMsPSXvYgJTGZctLKz7WCohA4391M8Vgb9ryeeHC9ro2NNr?cluster=devnet>

Es el pago del pedido demo de $18,60: un productor rechazó su parte y dos aceptaron (10,80 + 7,80 USDC). La revisé con el RPC de Devnet usando el mismo extractor del verificador:

- **Estado:** transacción **versión 1**, `finalized`, slot 526999517, sin error. Tiene **un solo firmante**: la wallet vinculada del comprador demo.
- **5 instrucciones principales:**
  - `#0` crear la ATA de forma idempotente y `#1` `TransferChecked`, para un productor;
  - `#2` crear la ATA y `#3` `TransferChecked`, para el otro;
  - `#4` Memo.
  
  Dentro de `#0` y `#2` aparecen instrucciones internas de System y Token: crearon las ATA de los productores en esta misma transacción.
- **Cambios de saldo de USDC:** +10.80 y +7.80 a las dos ATA de los productores, −18.60 desde la ATA del comprador.
- **Memo:** `AGROSOL:v1:cbb3dad1ff4b6e2286af558d9aae1997f40cab2a092a897796ef63394baf55dd`. Al escribir este README coincidía con el `order_hash` del pedido demo, cuyo pago estaba registrado como `verified` con el mismo slot. `npm run demo:reset` borra los pedidos demo de la base de datos; la transacción sigue en Devnet.

Como Devnet ya produce transacciones v1, el servidor y el comprobante las piden con `maxSupportedTransactionVersion: 1`. Si se piden solo hasta la versión 0, el RPC responde con error.

---

## 5. Arquitectura

```mermaid
flowchart LR
  subgraph Navegador
    UI["Páginas React (Next.js App Router)"]
    W["Wallet (Phantom / Wallet Standard)"]
    VI["Verificar integridad (SHA-256 en el navegador)"]
  end
  subgraph Servidor["Next.js 16 (Node.js)"]
    PX["proxy.ts: sesión + redirección por rol"]
    SA["Server Actions: pedidos, respuestas, wallet, preparePayment"]
    API["POST /api/payments/verify"]
  end
  subgraph Supabase
    AUTH["Auth (correo + contraseña)"]
    PG["Postgres + RLS + RPC SQL"]
    ST["Storage (fotos)"]
  end
  SOL["Solana Devnet (Token, ATA, Memo, USDC)"]

  UI --> PX --> SA
  SA --> PG
  SA --> ST
  UI --> AUTH
  UI -- "firma tx / mensaje" --> W
  W -- "envía la tx" --> SOL
  UI --> API
  API -- "getTransaction" --> SOL
  API -- "service role: confirm_order_payment" --> PG
  VI -- "lee el memo" --> SOL
```

### Secuencia del pago

```mermaid
sequenceDiagram
  actor C as Comprador
  participant B as Navegador
  participant S as Servidor Next.js
  participant DB as Supabase Postgres
  participant W as Wallet
  participant N as Solana Devnet

  C->>B: «Pagar con USDC (Devnet)»
  B->>S: preparePayment(orderId)
  S->>DB: pedido awaiting_payment, subpedidos aceptados, wallets vinculadas
  S->>DB: fija order_hash = SHA-256(JSON canónico + sal) si no existe
  S-->>B: destinatarios, montos en unidades base, memo
  B->>B: wallet conectada = vinculada y saldo suficiente
  B->>W: una tx: [ATA idempotente + TransferChecked] × N + Memo
  W->>N: firma y envía
  N-->>B: firma de la transacción
  B->>S: POST /api/payments/verify {orderId, firma}
  S->>DB: firma no usada → payments(submitted)
  S->>N: getTransaction (confirmed, v1)
  alt los 5 controles pasan
    S->>DB: confirm_order_payment → paid, reserva → venta
    S-->>B: 200 verified
  else algún control falla
    S->>DB: payments(failed, failure_reason)
    S-->>B: 422 con el motivo
  end
```

---

## 6. Modelo de datos

Definido en [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql). El bucket de fotos está en [`0002_storage.sql`](supabase/migrations/0002_storage.sql).

```mermaid
erDiagram
  profiles ||--o| wallets : "tiene (0..1)"
  profiles ||--o{ wallet_nonces : "solicita"
  profiles ||--o{ listings : "publica (productor)"
  products ||--o{ listings : "catálogo"
  profiles ||--o{ orders : "compra (comprador)"
  orders ||--|{ supplier_orders : "se divide en"
  profiles ||--o{ supplier_orders : "atiende (productor)"
  supplier_orders ||--|{ order_items : "contiene"
  listings ||--o{ order_items : "origen"
  orders ||--o{ payments : "intentos de pago"
  orders ||--o{ order_events : "auditoría"
```

| Tabla | Propósito | Restricciones relevantes |
|---|---|---|
| `profiles` | Perfil por usuario de Auth: rol `producer` o `buyer`, `is_demo` | se crea con el trigger `handle_new_user` ([L208](supabase/migrations/0001_init.sql#L208)) |
| `wallets` | Wallet verificada por usuario | `user_id` y `address` `UNIQUE`; formato base58 |
| `wallet_nonces` | Nonces de un solo uso | sin políticas RLS (solo el servidor) |
| `products` | Catálogo base | nombre único |
| `listings` | Cosechas | precio > 0; `qty_reserved <= qty_available` ([L74](supabase/migrations/0001_init.sql#L74)) |
| `orders` | Pedido | `idempotency_key` `UNIQUE`, `hash_salt` aleatoria, `order_hash` hexadecimal, no puede estar `paid` sin hash |
| `supplier_orders` | Un subpedido por productor | `UNIQUE(order_id, producer_id)` |
| `order_items` | Ítems con el precio **copiado** de la DB | cantidad > 0 |
| `payments` | Intentos de pago | `tx_signature` `UNIQUE`; un solo pago `verified` por pedido |
| `order_events` | Auditoría de cambios de estado | solo la escriben las RPC |

### Estados

```mermaid
stateDiagram-v2
  direction LR
  state "Pedido (orders.status)" as P {
    [*] --> pending_suppliers
    pending_suppliers --> awaiting_payment: todos respondieron y ≥1 aceptó
    pending_suppliers --> cancelled: todos rechazaron
    awaiting_payment --> paid: verificación on-chain OK
  }
```

```mermaid
stateDiagram-v2
  direction LR
  state "Subpedido (supplier_orders.status)" as S {
    [*] --> pending
    pending --> accepted: productor acepta
    pending --> rejected: productor rechaza (libera inventario)
    accepted --> paid: pago verificado
  }
```

Al cerrarse las respuestas, `orders.total` pasa a ser la suma de los subpedidos aceptados ([`respond_supplier_order`](supabase/migrations/0001_init.sql#L376)).

---

## 7. Compra agrupada

- **Combinación de ofertas** ([`combineOffers`](src/lib/orders/combine.ts#L31)): algoritmo greedy que ordena por precio ascendente, luego por cosecha más fresca y luego por id. Toma de cada oferta hasta completar la cantidad, e informa si falta stock. Es una función pura: la usa el navegador para proponer, y la RPC revalida todo. El comprador puede quitar, agregar o ajustar partes antes de confirmar ([`order-builder.tsx`](src/app/comprador/pedido/nuevo/order-builder.tsx)).
- **Dinero sin floats:** centavos, milésimas de kg y unidades USDC en `bigint`. El redondeo es igual al de Postgres `round(cantidad × precio, 2)` ([`lineTotalCents`](src/lib/orders/money.ts#L36)). La base de datos devuelve precios y cantidades como texto (`::text`) para no pasar por `float`.
- **Reserva atómica** ([`create_order`](supabase/migrations/0001_init.sql#L237)):
  - bloquea las publicaciones con `SELECT … FOR UPDATE` en orden de id, para evitar deadlocks ([L295](supabase/migrations/0001_init.sql#L295));
  - revalida el stock con los datos bloqueados ([L313](supabase/migrations/0001_init.sql#L313));
  - **copia el precio desde la DB**; el navegador no envía precios;
  - crea el pedido, los subpedidos y los ítems, y suma `qty_reserved`. Todo o nada.
  
  Si el inventario cambió mientras el comprador decidía, la acción devuelve un mensaje claro y recarga las ofertas ([`pedido/actions.ts`](src/app/comprador/pedido/actions.ts#L32)).
- **Idempotencia:** el navegador genera la `idempotency_key` en el primer clic y la reutiliza en dobles clics y reintentos ([`order-builder.tsx` L114](src/app/comprador/pedido/nuevo/order-builder.tsx#L114)). La RPC devuelve el mismo pedido si la clave ya existe, incluso ante una carrera, gracias a `on conflict (idempotency_key) do nothing` ([L326](supabase/migrations/0001_init.sql#L326)).
- **Rechazo:** `respond_supplier_order` bloquea pedido → subpedido → publicaciones (en ese orden fijo) y descuenta la reserva de lo rechazado.

---

## 8. Seguridad

### RLS

Está activa en las 10 tablas ([`0001_init.sql` L552–561](supabase/migrations/0001_init.sql#L552)). Además, hay `GRANT`s mínimos por columna ([L648](supabase/migrations/0001_init.sql#L648)):

| Tabla | Lectura | Escritura del usuario |
|---|---|---|
| `profiles` | cualquier usuario con sesión (nombre, organización, cantón) | solo su fila y solo `display_name`, `org_name`, `canton`; el rol no se puede cambiar |
| `wallets` | la propia y las de productores (hacen falta para pagar) | ninguna: solo el servidor |
| `wallet_nonces` | ninguna | ninguna: solo el servidor |
| `listings` | activas, las propias y las incluidas en pedidos propios | el productor crea y edita las suyas; `qty_reserved` no se puede modificar |
| `orders`, `supplier_orders`, `order_items`, `payments`, `order_events` | solo los participantes del pedido | ninguna: solo las RPC y el servidor |
| Storage `listing-photos` | pública (fotos de catálogo) | el productor, solo en su carpeta `<uid>/` ([`0002_storage.sql`](supabase/migrations/0002_storage.sql#L19)) |

El visitante anónimo no tiene ningún permiso sobre las tablas. `confirm_order_payment` solo la puede ejecutar el `service_role`.

### Protección de rutas en 3 capas

1. **Proxy** ([`src/proxy.ts`](src/proxy.ts#L14)): refresca la sesión y hace una redirección **optimista** por rol, con el rol del JWT.
2. **`requireRole`** ([`src/lib/auth.ts`](src/lib/auth.ts#L38)): verifica el JWT con `getClaims()` y lee `profiles.role`. Se ejecuta en el layout ([`role-gate.tsx`](src/components/layout/role-gate.tsx)) **y en cada página o función de datos**.
3. **RLS**, que protege los datos aunque todo lo anterior fallara.

### Hallazgo: contenido filtrado por verificar solo en el layout

Una prueba ([`tests/e2e/e2e-rolegate.mjs`](tests/e2e/e2e-rolegate.mjs)) usa un usuario cuyo JWT dice «productor» pero cuyo perfil real es «comprador». El servidor lo redirigía, pero **el contenido de la página de productor viajaba igual en la respuesta**, porque Next.js renderiza el layout y la página en paralelo. Se corrigió agregando `requireRole` en cada página y en cada función de [`src/lib/data/`](src/lib/data/). La prueba ahora confirma que no se filtra contenido. Está documentado en [`docs/DESIGN.md`](docs/DESIGN.md).

### Otros controles

- **Zod en el cliente y en el servidor**, con los mismos esquemas: login ([`validation/auth.ts`](src/lib/validation/auth.ts)), cosechas ([`validation/listing.ts`](src/lib/validation/listing.ts)) y decimales con coma o punto ([`validation/decimal.ts`](src/lib/validation/decimal.ts)). Las Server Actions y la ruta de pago validan de nuevo lo que reciben.
- **Secretos solo en el servidor:**
  - `SUPABASE_SERVICE_ROLE_KEY` se usa únicamente en [`src/lib/supabase/admin.ts`](src/lib/supabase/admin.ts), que importa `server-only`. El build falla si se importa en el navegador.
  - `.env.local` y `.demo-users.local.json` están en [`.gitignore`](.gitignore).
  - No hay claves privadas en el repositorio. Las pruebas que firman generan un par de claves efímero en memoria ([`tests/unit/wallet-link.test.ts`](tests/unit/wallet-link.test.ts)).
- **Doble pedido:** idempotency key más `UNIQUE` en la DB (sección 7).
- **Reutilización de firmas:** `UNIQUE(tx_signature)` y un solo pago verificado por pedido (sección 4.3).
- **Hidratación:** todo lo que depende de la wallet se dibuja solo en el navegador con [`ClientOnly`](src/components/common/client-only.tsx) + [`useIsClient`](src/hooks/use-is-client.ts#L13).

---

## 9. Pruebas

| Comando | Qué cubre | Casos | Requisitos |
|---|---|---|---|
| `npm run lint` | ESLint (config de Next.js) | — | — |
| `npm run typecheck` | `next typegen` + `tsc --noEmit` (TypeScript estricto) | — | — |
| `npm run test:unit` | decimales con coma o punto (5), formato de fecha (2), combinación y dinero (7), hash y verificación de pagos con 10 casos inválidos (12), firma de vinculación de wallet (6) | 32 | — |
| `npm run test:db` | migración, seed, RLS, RPC, idempotencia, reservas y `confirm_order_payment` en Postgres en memoria ([PGlite](supabase/tests/db.test.mjs)) | 40 | — |
| `npm run db:setup` | aplica migraciones y seed, y prueba RLS en el **Supabase real** con usuarios de cada rol | 15 | `.env.local` completo |
| `npm run test:auth` | protección de rutas por rol con sesiones reales (10), más el usuario que engaña al proxy (2) | 12 | app corriendo |
| `npm run test:hydration` | abre cada página en Chrome real y falla con cualquier error de consola | 14 páginas + 1 si hay un pedido pagado o listo para pagar | app corriendo + Google Chrome |
| `npm run test:producer` | login por formulario, publicar con foto, editar, coma decimal | 12 | app + Chrome |
| `npm run test:buyer` | catálogo, filtros, combinación 20 + 18 + 12, ajustes, inventario que cambia, doble clic | 24 | app + Chrome |
| `npm run test:respond` | aceptar o rechazar con confirmación, liberación de inventario, resumen del comprador | 13 | app + Chrome |
| `npm run test:payment` | `/api/payments/verify` contra **Solana Devnet real**: rechaza una transacción USDC real ajena, guarda `failure_reason`, bloquea la firma reutilizada (mismo pedido y otro), responde 202 si la tx no existe y nunca marca pagado. Sin claves privadas | 13 | app corriendo |
| `npm run test:profile` | editar perfil (validación, guardado, nombre en la cabecera, rol intacto, acceso por rol) y registro (rol por `?rol=`, validación y el resultado según la configuración de Supabase Auth). Usa usuarios temporales y los borra | 15 | app + Chrome |
| `npm run smoke:prod -- <url>` | prueba de humo de un despliegue: landing, login, redirección sin sesión y catálogo del comprador, sin errores de consola. Solo lee | 5 | URL desplegada + Chrome + credenciales del comprador demo (`SMOKE_PASSWORD` o `.demo-users.local.json`) |

Las pruebas e2e usan **datos propios** (productos «… E2E» o usuarios temporales) y los borran al terminar. No dependen de los datos de la demo. Para usar otra URL: `BASE_URL=http://localhost:3123 npm run test:buyer`.

---

## 10. Cómo correrlo localmente

Requisitos:
- Node.js 20.18 o superior (lo exige `@solana/kit`; el proyecto se probó con Node 26.13.1);
- un proyecto de Supabase;
- Google Chrome, solo para las pruebas con navegador;
- Phantom (u otra wallet compatible con Wallet Standard).

1. **Instalar:**
   ```bash
   npm install
   cp .env.example .env.local
   ```
2. **Completar `.env.local`** (los comentarios de [`.env.example`](.env.example) dicen dónde está cada valor en el panel de Supabase):
   - `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: públicas;
   - `SUPABASE_SERVICE_ROLE_KEY`: solo servidor;
   - `SUPABASE_DB_URL`: cadena «Session pooler» de Supabase, solo para migraciones;
   - las variables de Solana ya traen los valores de Devnet.
3. **Base de datos:**
   ```bash
   npm run db:setup
   ```
   Aplica `supabase/migrations/*` en orden (lleva registro en `supabase_migrations.schema_migrations`), crea los 5 usuarios demo, carga el seed y prueba RLS. Las contraseñas demo quedan en `.demo-users.local.json`, que git ignora.
4. **Iniciar:**
   ```bash
   npm run dev
   ```
   Abre http://localhost:3000.
5. **Phantom en Devnet:** Configuración → Ajustes de desarrollador → red de prueba **Solana Devnet**. Usa una ventana normal del navegador, porque en incógnito las extensiones suelen estar desactivadas.
6. **Fondos de prueba para el comprador:** SOL en [faucet.solana.com](https://faucet.solana.com) y USDC en [faucet.circle.com](https://faucet.circle.com) (eligiendo Solana Devnet). Los productores no necesitan SOL, porque el comprador paga la creación de sus ATA.
7. **Vincular wallets:** entra con cada usuario en su sección «Wallet», elige la cuenta correspondiente en Phantom, conéctala y firma el mensaje.
8. **Antes de un ensayo o una grabación:**
   ```bash
   npm run demo:reset -- --dry-run   # muestra qué haría
   npm run demo:reset                # deja la demo como recién sembrada
   ```
   Borra pedidos, subpedidos, pagos y eventos de los compradores demo, recrea las cosechas del seed y no toca usuarios ni wallets. Se niega a continuar si hay pedidos de usuarios no demo sobre cosechas demo ([`scripts/demo-reset.mjs`](scripts/demo-reset.mjs#L50)).

---

## 11. Estructura de carpetas

```
CLAUDE.md                      reglas del proyecto (alcance, seguridad, Solana)
docs/DESIGN.md                 diseño técnico y hallazgos de Next 16 / Solana
docs/TASKS.md                  tareas completadas y pendientes
supabase/
  migrations/0001_init.sql     tablas, constraints, RLS, GRANTs, RPC create_order / respond_supplier_order / confirm_order_payment
  migrations/0002_storage.sql  bucket de fotos y sus políticas
  seed.sql                     datos ficticios (escenario 50 kg = 20 + 18 + 12)
  tests/db.test.mjs            pruebas SQL en PGlite
scripts/
  supabase-setup.mjs           npm run db:setup
  demo-reset.mjs               npm run demo:reset
src/
  proxy.ts                     sesión + redirección optimista por rol
  app/
    login/                     formulario y Server Actions de login/salida
    productor/                 panel, cosechas (publicar/editar), pedidos (aceptar/rechazar), wallet
    comprador/                 catálogo, armado del pedido, pedidos (detalle, pago, comprobante), wallet
    api/payments/verify/       verificación on-chain del pago
    dev/smoke/                 prueba de humo de Solana
  components/
    common/                    ClientOnly, estados vacío/carga/error, badges
    layout/                    AppShell, navegación por rol, RoleGate, menú de usuario
    listings/                  tarjeta y foto de cosecha
    receipt/                   comprobante y «Verificar integridad»
    solana/                    proveedor de Kit, conectar/vincular wallet, panel de pago
  lib/
    auth.ts                    getCurrentProfile / requireRole
    data/                      capa de datos por rol (cada función verifica el rol)
    orders/                    combine.ts, money.ts, hash.ts
    payments/                  plan.ts, tx-facts.ts, verify.ts
    solana/                    config (Devnet, mint, explorer), cliente Kit, formato
    supabase/                  clientes server (sesión) y admin (service role, server-only)
    validation/                esquemas Zod compartidos
    wallet/                    nonce, mensaje y verificación de firma
tests/
  unit/                        node:test + tsx
  e2e/                         pruebas contra la app y Devnet (Chrome vía playwright-core)
```

---

## 12. Limitaciones

- **Devnet:** USDC de prueba sin valor; no se probó en mainnet.
- **Sin escrow:** el comprador paga después de que los productores aceptan, pero el pago no queda retenido hasta la entrega. Si hay un problema con lo entregado, el MVP no tiene devolución automática.
- **La blockchain no prueba la entrega ni la calidad:** solo prueba que se pagó, a quién, cuánto y el hash del pedido.
- **Privacidad on-chain:** el memo no tiene datos personales, pero las direcciones de wallet y las transferencias son públicas. Quien asocie una dirección con un negocio puede ver con quién comercia y cuánto paga.
- **Hash visible entre participantes:** cada productor del pedido puede leer `hash_payload` (necesario para recalcular el hash), que incluye ids, cantidades y precios de los otros subpedidos aceptados.
- **Reservas sin expiración:** si los productores no responden, el inventario queda reservado.
- **Sin re-combinación automática:** si un productor rechaza, esa parte queda fuera y no se reemplaza.
- **Fuera de alcance:** logística y entregas, chat, reseñas, pedidos recurrentes, panel de administración y KYC ([`CLAUDE.md`](CLAUDE.md)).
- **Regulación por validar:** no se ha revisado el marco legal ecuatoriano para pagos con stablecoins ni la facturación.
- `/dev/smoke` solo se oculta automáticamente en el despliegue de producción de Vercel ([`docs/TASKS.md`](docs/TASKS.md)).

## 13. Roadmap (fase 2)

- **Escrow on-chain** (sección 4.6): retener el pago hasta confirmar la entrega, con devoluciones por plazo.
- **Wallets integradas para productores:** que puedan cobrar sin instalar una extensión ni manejar frases semilla.
- **Pedidos recurrentes** para restaurantes con compras semanales.
- **Logística:** coordinación de recolección y entrega.
- **Factura electrónica** vinculada al pedido pagado.
- Expiración de reservas y re-combinación automática cuando un productor rechaza.

## 14. Decisiones técnicas clave

| Decisión | Alternativa descartada | Motivo |
|---|---|---|
| Solana Kit (`@solana/kit` + plugins) | `@solana/web3.js` + wallet-adapter | Es el SDK oficial actual; queda como plan B documentado en `CLAUDE.md` |
| Una transacción con N transferencias + memo | Una transacción por productor | Atomicidad (todos o ninguno) y un solo comprobante |
| Solo un hash con sal en el memo | Guardar el detalle del pedido on-chain | Privacidad: nada personal ni comercial en la cadena |
| Verificación solo en el servidor | Confiar en el navegador | El cliente no debe poder marcar «Pagado» |
| Leer la tx en `base64` + `walkInstructions` | `jsonParsed` | Decodificador oficial de Kit; los tipos de `jsonParsed` no describen la salida del parser de Memo |
| Aceptar los dos IDs del programa Memo | Solo uno | La librería oficial usa el nuevo y otras herramientas el clásico; ambos están desplegados en Devnet |
| RPC SQL con `FOR UPDATE` para pedidos | Lógica en Node con varias consultas | Reserva atómica y sin condiciones de carrera |
| `bigint` y valores como texto (`::text`) | `number` / float | Montos exactos al centavo, iguales a Postgres |
| Hash calculado en TypeScript | Calcularlo en SQL | El mismo código lo recalcula en el navegador |
| Wallets fuera del payload del hash | Incluirlas | Se verifican contra las vinculadas al momento del pago |
| `requireRole` en cada página y función de datos | Solo en el layout | Hallazgo de la sección 8: el layout no impide que la página viaje |
| Rol optimista desde el JWT en el proxy | Consultar la DB en cada request del proxy | Rapidez; la verificación real es `requireRole` + RLS |
| `ClientOnly` para lo que depende de la wallet | Renderizar en el servidor | Evitar errores de hidratación (en el servidor no hay wallets) |
| Pruebas e2e con datos propios | Usar los datos de la demo | El equipo usa la demo en vivo; las pruebas deben poder repetirse |
| Sin Anchor ni escrow en el MVP | Programa propio | Alcance y tiempo de hackathon; custodia de fondos requiere auditoría |
