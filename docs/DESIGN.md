# AgroSOL — Diseño técnico del MVP

> Fuente de verdad del producto: `CLAUDE.md`. Este documento baja esas reglas a carpetas,
> rutas, pantallas y flujos. Si algo aquí contradice `CLAUDE.md`, gana `CLAUDE.md`.

## 1. Estructura de carpetas

```
proyecto agrosol/
├── CLAUDE.md                 # reglas del proyecto (fuente de verdad)
├── AGENTS.md                 # aviso de Next.js: leer node_modules/next/dist/docs
├── docs/
│   ├── DESIGN.md             # este archivo
│   └── TASKS.md              # tareas pendientes / hechas / responsable
├── supabase/
│   ├── migrations/0001_init.sql
│   └── seed.sql              # datos de demostración ficticios
└── src/
    ├── proxy.ts              # (Next 16: antes "middleware") redirección optimista por rol
    ├── app/
    │   ├── layout.tsx        # raíz: fuente, idioma es, metadatos
    │   ├── page.tsx          # landing: elegir "Soy productor" / "Soy comprador"
    │   ├── login/            # email + contraseña (Supabase Auth)
    │   ├── productor/        # experiencia del productor (layout + navegación propia)
    │   ├── comprador/        # experiencia del comprador (layout + navegación propia)
    │   ├── dev/smoke/        # prueba de humo Solana (solo desarrollo)
    │   └── api/              # route handlers (runtime Node): wallet y verificación de pagos
    ├── components/
    │   ├── ui/               # shadcn/ui generados (no editar a mano salvo estilos)
    │   ├── layout/           # AppShell, RoleNav
    │   └── common/           # DemoBadge, EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge
    └── lib/
        ├── supabase/         # client.ts (navegador), server.ts (cookies), admin.ts (service role, solo servidor)
        ├── solana/           # config de cluster, constantes USDC, construcción de la tx de pago
        ├── orders/           # combine.ts (greedy), hash.ts (JSON canónico + sha256), money.ts (USD ↔ unidades base)
        └── validation/       # esquemas Zod compartidos cliente/servidor
```

## 2. Rutas y pantallas

### Públicas
| Ruta | Pantalla |
|---|---|
| `/` | Landing: propuesta de valor, botones "Soy productor" / "Soy comprador", badge de demo |
| `/login` | Formulario email + contraseña. Tras iniciar sesión redirige según `profiles.role` |

### Productor — `/productor/*` (rol `producer`)
| Ruta | Pantalla | Paso de la demo |
|---|---|---|
| `/productor` | Resumen: subpedidos pendientes de respuesta + cosechas activas | — |
| `/productor/cosechas` | Lista de mis publicaciones (tarjetas con foto, kg disponibles/reservados) | 1 |
| `/productor/cosechas/nueva` | Formulario: producto, precio/kg, kg disponibles, fecha de cosecha, foto | 1 |
| `/productor/cosechas/[id]/editar` | Editar precio, cantidad (≥ reservado), fechas, estado (publicada/pausada) y foto | 1 |
| `/productor/pedidos` | Subpedidos recibidos, filtrables por estado | 5 |
| `/productor/pedidos/[id]` | Detalle del subpedido: aceptar / rechazar; si está pagado, comprobante | 5, 8 |

### Comprador — `/comprador/*` (rol `buyer`)
| Ruta | Pantalla | Paso de la demo |
|---|---|---|
| `/comprador` | Buscar producto (catálogo con tarjetas y fotos) | 2 |
| `/comprador/pedido/nuevo?producto=<id>` | Ingresar cantidad → propuesta de combinación editable → confirmar | 2, 3, 4 |
| `/comprador/pedidos` | Mis pedidos con estado | — |
| `/comprador/pedidos/[id]` | Estado por productor; botón pagar (cuando corresponde); comprobante | 6, 7, 8 |
| `/comprador/wallet` | Conectar wallet y vincularla firmando un mensaje con nonce | 6 |

### Desarrollo
| Ruta | Pantalla |
|---|---|
| `/dev/smoke` | Conectar wallet Devnet, ver saldo USDC, enviar 0.01 USDC + memo `AGROSOL:v1:test` |

### API (route handlers, `runtime = "nodejs"`)
| Ruta | Uso |
|---|---|
| `POST /api/wallet/nonce` | Genera nonce de un solo uso (expira) para el usuario autenticado |
| `POST /api/wallet/verify` | Verifica la firma del mensaje y guarda `wallets.verified_at` |
| `POST /api/payments/verify` | Recibe `{ orderId, signature }`, verifica on-chain y marca pagado (service role) |

### Protección por rol (tres capas)
1. `src/proxy.ts`: refresca la sesión y hace una redirección **optimista** usando el rol del JWT
   (`user_metadata.role`, rápido pero editable por el usuario ⇒ no es la protección real).
2. `requireRole()` (`src/lib/auth.ts`, lee `profiles.role` con la sesión verificada por `getClaims()`):
   en el layout (`RoleGate`, para la UX) **y en cada página / función de datos**. Obligatorio en la página:
   Next renderiza layout y página en paralelo, así que un layout que redirige NO impide que el contenido de la
   página viaje en la respuesta (comprobado con `tests/e2e/e2e-rolegate.mjs`).
3. **RLS** protege los datos aunque todo lo anterior fallara.

Con `cacheComponents` activo, leer la sesión fuera de `<Suspense>` es error de build: por eso la
verificación del layout va dentro de un `<Suspense>`.

### Reglas de Next 16 aprendidas en el proyecto (cumplirlas en cada pantalla nueva)
- **`loading.tsx` en la carpeta de CADA página que lee datos.** Sin él, Next avisa en consola
  "uncached data… accessed outside of `<Suspense>`" (no basta el `loading.tsx` de una carpeta superior).
- **`createSupabaseServerClient()` llama a `await connection()`**: los datos de usuario nunca se pre-renderizan y
  supabase-js usa `Date.now()`, que Next prohíbe durante el pre-render.
- **Next oculta (no desmonta) la página anterior con `<Activity>`** (`display: none`):
  - formularios: remontarlos al ocultarse (ver `ListingForm`, `key` + `useLayoutEffect`) para no mostrar datos viejos;
  - **ids de campos con `useId()`**: dos páginas en el DOM con el mismo `id` rompen las etiquetas;
  - pruebas: localizar solo elementos visibles (`getByRole`, `:visible`).
- Fechas `YYYY-MM-DD`: formatear en UTC (`lib/format.ts`) para que no salgan un día antes en Ecuador.
- `npm run test:hydration` falla con **cualquier** error de consola: correrlo al terminar cada pantalla.
- **Pruebas e2e con datos propios**: no deben depender de los datos de la demo (el equipo los usa en vivo).
  `test:buyer` crea el producto «Zanahoria E2E» con 4 ofertas y lo borra al terminar.
### Pagos en Solana (tareas 15–19) — decisiones y hallazgos verificados
- **Programa Memo:** `@solana-program/memo` 0.16 usa `Memo4c2pN8afCj432Lb7RMVKi9PbQnnW7ewFFaV3oAH` (no el clásico
  `MemoSq4g…`). Ambos existen y son ejecutables en Devnet (verificado on-chain); el verificador acepta los dos.
- **Transacciones v1:** Devnet ya tiene transacciones versión 1. Siempre pedir `getTransaction` con
  `maxSupportedTransactionVersion: 1` (servidor y "Verificar integridad"), si no el RPC devuelve error.
- **Inspección de tx:** `encoding: "base64"` + `decodeTransactionFromRpcResponse` + `walkInstructions` (guía oficial de Kit),
  NO `jsonParsed` (el tipo de Kit no describe cómo responde el parser de Memo).
- **Runtime:** con `cacheComponents` los route handlers ya son Node.js y Next PROHÍBE `export const runtime`.
- **Hash:** payload con solo ids y montos de los subpedidos ACEPTADOS (sin wallets ni datos personales); se fija una vez
  (escritura condicional `order_hash is null`) al preparar el pago. Las wallets se verifican contra las vinculadas al verificar.
- **Vincular wallet:** se firma un MENSAJE (usuario + dirección + nonce + expiración), no una transacción; el nonce se
  consume de forma atómica antes de verificar la firma.
- **Pruebas sin claves privadas:** `test:payment` envía al verificador una transacción USDC REAL de otra persona en Devnet
  y comprueba que se rechace; los casos de monto/mint/memo/firmante inválidos están en `tests/unit/payments.test.ts`.

- **Antes de cada ensayo y de grabar el video: `npm run demo:reset`** (deja pedidos en 0 y las 11 cosechas del
  seed; no toca usuarios ni wallets; `-- --dry-run` para ver qué haría).
- **Dinero**: precios y cantidades se piden a la DB como texto (`::text`) y se calculan con `lib/orders/money.ts`
  (bigint). Nunca `Number` para sumar dinero; `Number` solo para formatear en pantalla.

## 3. Flujos

### 3.1 Publicar cosecha (productor)
Formulario → validación Zod (cliente) → server action → validación Zod (servidor) → subir foto a
Supabase Storage → `insert` en `listings` (RLS: `producer_id = auth.uid()`).

### 3.2 Pedir y combinar (comprador)
1. El comprador elige producto y escribe la cantidad (ej. 50 kg).
2. El servidor lee las publicaciones activas de ese producto y ejecuta `combineOffers` (sección 5).
3. Se muestra la propuesta: una fila por publicación con kg sugeridos (editables), precio y subtotal.
   Si no alcanza el stock total, se avisa con claridad ("Solo hay 40 kg disponibles").
4. Al confirmar, se llama a la RPC `create_order(items, idempotency_key)`:
   bloquea las publicaciones con `SELECT ... FOR UPDATE`, revalida stock, **copia el precio desde la DB**
   (nunca desde el navegador), crea `orders` + un `supplier_orders` por productor + `order_items`,
   y suma `qty_reserved`. Todo o nada.
   Repetir el clic con la misma `idempotency_key` devuelve el mismo pedido (no lo duplica).

### 3.3 Responder subpedido (productor)
RPC `respond_supplier_order(id, accept boolean)`: bloquea el subpedido y sus publicaciones.
- Aceptar → `accepted`.
- Rechazar → `rejected` y **libera la reserva** (`qty_reserved -= cantidad`).
Cuando ya no quedan subpedidos `pending`, el pedido pasa a `awaiting_payment` (si hay al menos uno
aceptado) o a `cancelled` (si todos rechazaron). En ese momento se recalcula `total` con los
aceptados.

`order_hash` **no** se calcula en SQL: lo fija el servidor (TypeScript, `lib/orders/hash.ts`, service role)
justo antes del pago, porque el JSON canónico con claves ordenadas debe ser idéntico al que el
comprobante recalcula en el navegador. Se guarda el JSON exacto en `orders.hash_payload`
(columna agregada al modelo de CLAUDE.md por esta razón).

### 3.4 Pagar (comprador)
1. El comprador debe tener una wallet vinculada y verificada (`/comprador/wallet`).
2. El cliente arma UNA transacción: por cada productor aceptado,
   `createAssociatedTokenIdempotent` (ATA USDC del productor) + `transferChecked` (USDC, 6 decimales),
   y al final una instrucción Memo `AGROSOL:v1:<order_hash>`.
3. La wallet firma y envía. El cliente manda la firma a `POST /api/payments/verify`.
4. El servidor comprueba los 5 puntos de CLAUDE.md (tx confirmada sin error, deltas de token,
   firmante = wallet verificada, memo = hash, firma no usada) y solo entonces llama a la RPC
   `confirm_order_payment` (ejecutable **solo** por service role), que en una transacción registra el
   pago verificado, vuelve a comprobar el monto, marca subpedidos y pedido como `paid` y convierte la
   reserva en venta (`qty_available -= q`, `qty_reserved -= q`).
5. El navegador **nunca** marca "Pagado": solo refleja lo que dice la DB.

### 3.5 Comprobante
Visible para el comprador y para cada productor involucrado (cada productor ve solo lo suyo en el detalle).
Muestra: detalle de ítems, total, `order_hash`, el JSON canónico + sal para **recalcular el hash en el
navegador** y compararlo, firma de la transacción y enlace
`https://explorer.solana.com/tx/<firma>?cluster=devnet`.

## 4. Estados

### Pedido (`orders.status`)
```
pending_suppliers ──(todos respondieron, ≥1 aceptado)──▶ awaiting_payment ──(verificación on-chain OK)──▶ paid
        │
        └──(todos rechazaron)──▶ cancelled
```

### Subpedido (`supplier_orders.status`)
```
pending ──▶ accepted ──(pago verificado)──▶ paid
   └──────▶ rejected   (libera inventario reservado)
```

### Pago (`payments.status`) — solo lo escribe el servidor
```
submitted ──▶ verified
     └──────▶ failed (con failure_reason)
```

Cada cambio de estado se registra en `order_events` (quién, cuándo, de qué estado a cuál).

## 5. Algoritmo de combinación de ofertas (`src/lib/orders/combine.ts`)

Entrada: cantidad pedida `Q` y publicaciones activas del producto (`status = 'active'`,
`available_until >= hoy`, `qty_available - qty_reserved > 0`).

```
ordenar publicaciones por: precio ASC, fecha de cosecha DESC (más fresca), id ASC (desempate estable)
restante = Q
para cada publicación:
    libre = qty_available - qty_reserved
    tomar = min(libre, restante)
    si tomar > 0: agregar (publicación, tomar); restante -= tomar
    si restante == 0: terminar
resultado: { items, cubierto = Q - restante, faltante = restante }
```

- Si una sola publicación cubre `Q`, la propuesta tiene un solo ítem (caso trivial del mismo algoritmo).
- Es una **propuesta**: el comprador puede editar kg o quitar filas antes de confirmar.
- La función es pura (sin DB). Lleva pruebas unitarias. La RPC `create_order` revalida todo.
- Cantidades en `numeric`, nunca floats para dinero. Subtotales: `money.ts`.
- Ejemplo de la demo (seed): 50 kg de zanahoria → 20 kg (A, $0.55) + 18 kg (B, $0.60) + 12 kg (C, $0.65)
  = **$29.60**. Una cuarta oferta (D, $0.80) queda fuera por ser la más cara. El total cabe en < 30 USDC Devnet.

## 6. Componentes reutilizables

| Componente | Uso |
|---|---|
| `AppShell` | Cabecera con marca + navegación del rol; barra inferior en móvil |
| `RoleNav` | Enlaces de `/productor/*` o `/comprador/*` con el activo resaltado |
| `PageHeader` | Título + descripción + acción principal opcional |
| `DemoBadge` | Badge visible "Datos de demostración" (obligatorio por CLAUDE.md) |
| `EmptyState` | Ícono + mensaje + acción cuando una lista está vacía |
| `LoadingState` | Esqueletos (shadcn `Skeleton`) para `loading.tsx` |
| `ErrorState` | Mensaje de error amable + botón reintentar, usado por `error.tsx` |
| `StatusBadge` | Color y texto en español por estado de pedido/subpedido/pago |
| `ListingCard` | Tarjeta de cosecha con foto, precio/kg, kg libres, fecha de cosecha |
| `CombinationTable` | Propuesta editable del algoritmo de combinación |
| `ReceiptCard` | Comprobante: detalle, hash recalculable, firma, enlace al explorador |
| `WalletButton` | Conectar/desconectar wallet (Solana Kit). **Siempre dentro de `ClientOnly`** |
| `ClientOnly` + `useIsClient` | Renderiza solo en el navegador; servidor e hidratación muestran un `fallback` estable. Obligatorio para todo lo que dependa de la wallet (estado, lista, dirección, saldos): en el servidor no hay wallets y el HTML no coincidiría (error de hidratación). Verificar con `npm run test:hydration` |

## 7. Diseño visual

- Paleta (tokens en `src/app/globals.css`): **verde oscuro** (primario), **blanco** (fondo),
  **tierra/terracota** (acento), **arena** (secundario), neutros cálidos (bordes y texto secundario).
- Tipografía: Geist Sans, tamaños base ≥ 16px en móvil.
- Mobile-first: navegación inferior en móvil, superior en escritorio.
- Cada lista tiene estado vacío, de carga (`loading.tsx`) y de error (`error.tsx`).

## 8. Riesgos conocidos / decisiones pendientes

- **Reservas sin expiración:** si un pedido queda en `pending_suppliers`, el stock queda reservado.
  Para la demo es aceptable; documentado como deuda.
- **Rechazo parcial:** si un productor rechaza, el comprador paga solo a los aceptados (no se
  re-combina automáticamente en el MVP).
