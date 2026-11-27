-- =============================================================================
-- AgroSOL — 0001_init.sql
-- Esquema inicial: tablas, constraints, RLS (activa y comentada) y funciones RPC.
-- Fuente de verdad: CLAUDE.md §"Modelo de datos" y §"Seguridad"; docs/DESIGN.md §3–4.
--
-- Roles de Supabase usados aquí:
--   anon          → visitante sin sesión: NO tiene acceso a ninguna tabla.
--   authenticated → usuario con sesión: acceso limitado por RLS + GRANTs por columna.
--   service_role  → SOLO el servidor de Next.js (route handlers). Salta RLS.
-- Las funciones SECURITY DEFINER corren como su dueño (postgres) y por eso pueden
-- escribir en tablas que el usuario no puede tocar directamente; validan auth.uid() adentro.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

-- -----------------------------------------------------------------------------
-- 1. TABLAS
-- -----------------------------------------------------------------------------

create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  role          text not null check (role in ('producer', 'buyer')),
  display_name  text not null check (length(trim(display_name)) between 1 and 80),
  org_name      text check (length(org_name) <= 120),
  canton        text check (length(canton) <= 60),
  is_demo       boolean not null default false,
  created_at    timestamptz not null default now()
);
comment on table public.profiles is 'Un perfil por usuario de Auth. El rol decide qué experiencia ve (/productor o /comprador).';

create table public.wallets (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null unique references public.profiles (id) on delete cascade,
  -- Dirección Solana en base58 (32 bytes → 32 a 44 caracteres)
  address      text not null unique check (address ~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$'),
  verified_at  timestamptz not null,
  created_at   timestamptz not null default now()
);
comment on table public.wallets is 'Wallet vinculada tras firmar un mensaje con nonce. Solo el servidor inserta (service role). Una por usuario en el MVP.';

create table public.wallet_nonces (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  nonce       text not null unique check (length(nonce) >= 32),
  expires_at  timestamptz not null,
  used_at     timestamptz,
  created_at  timestamptz not null default now()
);
comment on table public.wallet_nonces is 'Nonces de un solo uso para vincular wallet. Solo los lee/escribe el servidor.';

create table public.products (
  id            uuid primary key default gen_random_uuid(),
  name          text not null unique,
  default_unit  text not null default 'kg' check (default_unit in ('kg', 'unidad')),
  category      text not null
);
comment on table public.products is 'Catálogo base. Sin panel admin: se llena con seed.sql.';

create table public.listings (
  id               uuid primary key default gen_random_uuid(),
  producer_id      uuid not null references public.profiles (id) on delete cascade,
  product_id       uuid not null references public.products (id),
  unit             text not null default 'kg' check (unit in ('kg', 'unidad')),
  price_per_unit   numeric(12, 2) not null check (price_per_unit > 0),
  -- qty_available puede llegar a 0 cuando todo se vendió (pago verificado);
  -- al publicar se exige > 0 en la validación Zod del formulario.
  qty_available    numeric(12, 3) not null check (qty_available >= 0),
  qty_reserved     numeric(12, 3) not null default 0 check (qty_reserved >= 0),
  harvest_date     date not null,
  available_until  date,
  photo_url        text,
  status           text not null default 'active' check (status in ('active', 'paused', 'sold_out')),
  created_at       timestamptz not null default now(),
  constraint listings_reserved_le_available check (qty_reserved <= qty_available),
  constraint listings_dates_ok check (available_until is null or available_until >= harvest_date)
);
comment on table public.listings is 'Cosecha publicada. qty_reserved = kg comprometidos en pedidos aún no pagados.';

create table public.orders (
  id               uuid primary key default gen_random_uuid(),
  buyer_id         uuid not null references public.profiles (id),
  status           text not null default 'pending_suppliers'
                   check (status in ('pending_suppliers', 'awaiting_payment', 'paid', 'cancelled')),
  -- Al crear: suma de todos los subpedidos. Al cerrar respuestas: suma de los ACEPTADOS (lo que se paga).
  total            numeric(12, 2) not null check (total > 0),
  idempotency_key  uuid not null unique,
  -- order_hash = sha256(hash_payload || hash_salt). Lo fija el servidor (service role) antes de pagar.
  order_hash       text unique check (order_hash ~ '^[0-9a-f]{64}$'),
  -- JSON canónico (claves ordenadas) usado para el hash; se guarda para poder recalcularlo en el comprobante.
  hash_payload     text,
  hash_salt        text not null default encode(extensions.gen_random_bytes(32), 'hex')
                   check (hash_salt ~ '^[0-9a-f]{64}$'),
  created_at       timestamptz not null default now(),
  constraint orders_hash_pair check ((order_hash is null) = (hash_payload is null)),
  constraint orders_paid_has_hash check (status <> 'paid' or order_hash is not null)
);
comment on column public.orders.hash_payload is 'Agregado al modelo de CLAUDE.md: sin el JSON exacto no se puede recalcular el hash en el comprobante.';

create table public.supplier_orders (
  id            uuid primary key default gen_random_uuid(),
  order_id      uuid not null references public.orders (id) on delete cascade,
  producer_id   uuid not null references public.profiles (id),
  subtotal      numeric(12, 2) not null check (subtotal > 0),
  status        text not null default 'pending' check (status in ('pending', 'accepted', 'rejected', 'paid')),
  responded_at  timestamptz,
  created_at    timestamptz not null default now(),
  unique (order_id, producer_id)
);
comment on table public.supplier_orders is 'Un subpedido por productor dentro de un pedido.';

create table public.order_items (
  id                 uuid primary key default gen_random_uuid(),
  supplier_order_id  uuid not null references public.supplier_orders (id) on delete cascade,
  listing_id         uuid not null references public.listings (id),
  quantity           numeric(12, 3) not null check (quantity > 0),
  unit_price         numeric(12, 2) not null check (unit_price > 0), -- copiado de listings al crear
  unique (supplier_order_id, listing_id)
);

create table public.payments (
  id                 uuid primary key default gen_random_uuid(),
  order_id           uuid not null references public.orders (id),
  tx_signature       text not null unique check (tx_signature ~ '^[1-9A-HJ-NP-Za-km-z]{64,88}$'),
  payer_wallet       text not null check (payer_wallet ~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$'),
  amount_base_units  bigint not null check (amount_base_units > 0), -- USDC × 10^6
  status             text not null check (status in ('submitted', 'verified', 'failed')),
  slot               bigint,
  verified_at        timestamptz,
  failure_reason     text,
  created_at         timestamptz not null default now(),
  constraint payments_verified_fields check (status <> 'verified' or (verified_at is not null and slot is not null))
);
-- Un pedido puede tener intentos fallidos, pero un solo pago verificado.
create unique index payments_one_verified_per_order on public.payments (order_id) where status = 'verified';

create table public.order_events (
  id                 bigint generated always as identity primary key,
  order_id           uuid not null references public.orders (id) on delete cascade,
  supplier_order_id  uuid references public.supplier_orders (id) on delete cascade,
  actor_id           uuid references public.profiles (id), -- null = sistema/servidor
  from_status        text,
  to_status          text not null,
  note               text,
  created_at         timestamptz not null default now()
);
comment on table public.order_events is 'Auditoría de cambios de estado. Solo escriben las funciones RPC y el servidor.';

-- Índices para las consultas de las pantallas
create index listings_product_status_idx on public.listings (product_id, status);
create index listings_producer_idx on public.listings (producer_id);
create index orders_buyer_idx on public.orders (buyer_id);
create index supplier_orders_order_idx on public.supplier_orders (order_id);
create index supplier_orders_producer_idx on public.supplier_orders (producer_id);
create index order_items_supplier_order_idx on public.order_items (supplier_order_id);
create index order_items_listing_idx on public.order_items (listing_id);
create index payments_order_idx on public.payments (order_id);
create index order_events_order_idx on public.order_events (order_id);
create index wallet_nonces_user_idx on public.wallet_nonces (user_id);

-- -----------------------------------------------------------------------------
-- 2. FUNCIONES AUXILIARES PARA RLS
-- SECURITY DEFINER para que una política no dispare la RLS de otra tabla que a su vez
-- consulte la primera (eso causaría "infinite recursion detected in policy").
-- -----------------------------------------------------------------------------

create or replace function public.my_role()
returns text
language sql stable security definer set search_path = ''
as $$ select role from public.profiles where id = (select auth.uid()) $$;

create or replace function public.is_order_buyer(p_order_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.orders o where o.id = p_order_id and o.buyer_id = (select auth.uid()))
$$;

create or replace function public.is_order_supplier(p_order_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.supplier_orders so
    where so.order_id = p_order_id and so.producer_id = (select auth.uid())
  )
$$;

-- ¿El usuario participa en algún pedido que incluye esta publicación? (para ver publicaciones ya pausadas)
create or replace function public.listing_in_my_orders(p_listing_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.order_items oi
    join public.supplier_orders so on so.id = oi.supplier_order_id
    join public.orders o on o.id = so.order_id
    where oi.listing_id = p_listing_id and o.buyer_id = (select auth.uid())
  )
$$;

-- -----------------------------------------------------------------------------
-- 3. PERFIL AUTOMÁTICO AL REGISTRARSE
-- Crea el perfil con el rol pedido en el registro (metadata "role"); si no viene o es
-- inválido, queda como 'buyer'. El seed corrige los roles de los usuarios demo.
-- -----------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_role text := new.raw_user_meta_data ->> 'role';
begin
  insert into public.profiles (id, role, display_name)
  values (
    new.id,
    case when v_role in ('producer', 'buyer') then v_role else 'buyer' end,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(new.email, '@', 1))
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- 4. RPC: create_order
-- Crea UN pedido con un subpedido por productor y reserva inventario, todo o nada.
-- p_items: [{"listing_id": "<uuid>", "quantity": 70}, ...]
-- El precio se copia de la DB; el navegador nunca manda precios.
-- Misma idempotency_key ⇒ devuelve el mismo pedido (doble clic seguro).
-- -----------------------------------------------------------------------------

create or replace function public.create_order(p_items jsonb, p_idempotency_key uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_buyer      uuid := auth.uid();
  v_order_id   uuid;
  v_owner      uuid;
  v_ids        uuid[];
  v_qtys       numeric[];
  v_n          int;
  v_n_distinct int;
  v_total      numeric(12, 2);
  v_so_id      uuid;
  r            record;
begin
  if v_buyer is null then
    raise exception 'No autenticado' using errcode = '28000';
  end if;
  if public.my_role() is distinct from 'buyer' then
    raise exception 'Solo un comprador puede crear pedidos' using errcode = '42501';
  end if;
  if p_idempotency_key is null then
    raise exception 'Falta idempotency_key' using errcode = '22023';
  end if;

  -- Idempotencia: si ya existe, devolverlo (solo si es del mismo comprador)
  select id, buyer_id into v_order_id, v_owner from public.orders where idempotency_key = p_idempotency_key;
  if found then
    if v_owner <> v_buyer then
      raise exception 'idempotency_key ya usada' using errcode = '23505';
    end if;
    return v_order_id;
  end if;

  -- Validar forma de p_items
  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 20 then
    raise exception 'p_items debe ser un arreglo de 1 a 20 elementos' using errcode = '22023';
  end if;

  select array_agg(x.listing_id order by x.listing_id),
         array_agg(x.quantity order by x.listing_id),
         count(*), count(distinct x.listing_id)
    into v_ids, v_qtys, v_n, v_n_distinct
  from jsonb_to_recordset(p_items) as x(listing_id uuid, quantity numeric);

  if v_n <> v_n_distinct then
    raise exception 'Hay publicaciones repetidas en el pedido' using errcode = '22023';
  end if;
  if exists (
    select 1 from unnest(v_ids, v_qtys) as x(listing_id, quantity)
    where x.listing_id is null or x.quantity is null or x.quantity <= 0 or x.quantity <> round(x.quantity, 3)
  ) then
    raise exception 'Cada ítem necesita listing_id y una cantidad > 0 (máx. 3 decimales)' using errcode = '22023';
  end if;

  -- Bloquear las publicaciones en orden de id (orden fijo ⇒ sin deadlocks entre pedidos simultáneos)
  perform 1 from public.listings where id = any (v_ids) order by id for update;

  -- Revalidar disponibilidad con los datos bloqueados
  for r in
    select x.listing_id, x.quantity, l.id as found_id, l.producer_id, l.status, l.available_until,
           l.qty_available, l.qty_reserved
    from unnest(v_ids, v_qtys) as x(listing_id, quantity)
    left join public.listings l on l.id = x.listing_id
  loop
    if r.found_id is null then
      raise exception 'La publicación % no existe', r.listing_id using errcode = 'P0002';
    end if;
    if r.status <> 'active' or (r.available_until is not null and r.available_until < current_date) then
      raise exception 'La publicación % ya no está disponible', r.listing_id using errcode = 'P0001';
    end if;
    if r.producer_id = v_buyer then
      raise exception 'No puedes comprar tu propia publicación' using errcode = '42501';
    end if;
    if r.qty_available - r.qty_reserved < r.quantity then
      raise exception 'Stock insuficiente en %: libres %, pedidos %',
        r.listing_id, r.qty_available - r.qty_reserved, r.quantity using errcode = 'P0001';
    end if;
  end loop;

  -- Total = suma de líneas redondeadas a centavos
  select sum(round(x.quantity * l.price_per_unit, 2)) into v_total
  from unnest(v_ids, v_qtys) as x(listing_id, quantity)
  join public.listings l on l.id = x.listing_id;

  insert into public.orders (buyer_id, status, total, idempotency_key)
  values (v_buyer, 'pending_suppliers', v_total, p_idempotency_key)
  on conflict (idempotency_key) do nothing
  returning id into v_order_id;

  if v_order_id is null then
    -- Carrera: otra llamada con la misma clave ganó; devolver ese pedido
    select id, buyer_id into v_order_id, v_owner from public.orders where idempotency_key = p_idempotency_key;
    if v_owner <> v_buyer then
      raise exception 'idempotency_key ya usada' using errcode = '23505';
    end if;
    return v_order_id;
  end if;

  -- Un subpedido por productor + sus ítems con el precio copiado
  for r in
    select l.producer_id, sum(round(x.quantity * l.price_per_unit, 2)) as subtotal
    from unnest(v_ids, v_qtys) as x(listing_id, quantity)
    join public.listings l on l.id = x.listing_id
    group by l.producer_id
  loop
    insert into public.supplier_orders (order_id, producer_id, subtotal, status)
    values (v_order_id, r.producer_id, r.subtotal, 'pending')
    returning id into v_so_id;

    insert into public.order_items (supplier_order_id, listing_id, quantity, unit_price)
    select v_so_id, x.listing_id, x.quantity, l.price_per_unit
    from unnest(v_ids, v_qtys) as x(listing_id, quantity)
    join public.listings l on l.id = x.listing_id
    where l.producer_id = r.producer_id;
  end loop;

  -- Reservar inventario
  update public.listings l
     set qty_reserved = l.qty_reserved + x.quantity
    from unnest(v_ids, v_qtys) as x(listing_id, quantity)
   where l.id = x.listing_id;

  insert into public.order_events (order_id, actor_id, from_status, to_status, note)
  values (v_order_id, v_buyer, null, 'pending_suppliers', 'Pedido creado');

  return v_order_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- 5. RPC: respond_supplier_order
-- El productor acepta o rechaza SU subpedido. Rechazar libera la reserva.
-- Cuando ya nadie está 'pending': pedido → awaiting_payment (≥1 aceptado, total = aceptados)
-- o → cancelled (todos rechazaron). Devuelve el estado del pedido.
-- -----------------------------------------------------------------------------

create or replace function public.respond_supplier_order(p_supplier_order_id uuid, p_accept boolean)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid           uuid := auth.uid();
  v_order_id      uuid;
  v_order_status  text;
  v_so            public.supplier_orders%rowtype;
  v_new           text;
  v_pending       int;
  v_accepted      int;
  v_total         numeric(12, 2);
begin
  if v_uid is null then
    raise exception 'No autenticado' using errcode = '28000';
  end if;
  if p_accept is null then
    raise exception 'Falta p_accept' using errcode = '22023';
  end if;

  select order_id into v_order_id from public.supplier_orders where id = p_supplier_order_id;
  if not found then
    raise exception 'Subpedido no encontrado' using errcode = 'P0002';
  end if;

  -- Orden de bloqueo fijo: pedido → subpedido → publicaciones (igual en confirm_order_payment)
  select status into v_order_status from public.orders where id = v_order_id for update;
  select * into v_so from public.supplier_orders where id = p_supplier_order_id for update;

  if v_so.producer_id <> v_uid then
    raise exception 'Este subpedido no es tuyo' using errcode = '42501';
  end if;
  if v_so.status <> 'pending' then
    raise exception 'El subpedido ya fue respondido (%)', v_so.status using errcode = 'P0001';
  end if;
  if v_order_status <> 'pending_suppliers' then
    raise exception 'El pedido ya no acepta respuestas (%)', v_order_status using errcode = 'P0001';
  end if;

  v_new := case when p_accept then 'accepted' else 'rejected' end;

  update public.supplier_orders set status = v_new, responded_at = now() where id = p_supplier_order_id;

  if not p_accept then
    perform 1 from public.listings
     where id in (select listing_id from public.order_items where supplier_order_id = p_supplier_order_id)
     order by id for update;

    update public.listings l
       set qty_reserved = l.qty_reserved - oi.quantity
      from public.order_items oi
     where oi.supplier_order_id = p_supplier_order_id
       and l.id = oi.listing_id;
  end if;

  insert into public.order_events (order_id, supplier_order_id, actor_id, from_status, to_status, note)
  values (v_order_id, p_supplier_order_id, v_uid, 'pending', v_new,
          case when p_accept then 'Productor aceptó' else 'Productor rechazó; reserva liberada' end);

  select count(*) filter (where status = 'pending'),
         count(*) filter (where status = 'accepted'),
         coalesce(sum(subtotal) filter (where status = 'accepted'), 0)
    into v_pending, v_accepted, v_total
  from public.supplier_orders where order_id = v_order_id;

  if v_pending = 0 then
    if v_accepted > 0 then
      update public.orders set status = 'awaiting_payment', total = v_total where id = v_order_id;
      insert into public.order_events (order_id, actor_id, from_status, to_status, note)
      values (v_order_id, null, 'pending_suppliers', 'awaiting_payment', 'Todos respondieron; listo para pagar');
      v_order_status := 'awaiting_payment';
    else
      update public.orders set status = 'cancelled' where id = v_order_id;
      insert into public.order_events (order_id, actor_id, from_status, to_status, note)
      values (v_order_id, null, 'pending_suppliers', 'cancelled', 'Todos los productores rechazaron');
      v_order_status := 'cancelled';
    end if;
  end if;

  return v_order_status;
end;
$$;

-- -----------------------------------------------------------------------------
-- 6. RPC (solo servidor): confirm_order_payment
-- La llama el route handler /api/payments/verify con service role DESPUÉS de comprobar
-- on-chain los 5 puntos de CLAUDE.md. Aquí se hace, en una sola transacción:
-- registrar el pago verificado, marcar pagado, y convertir la reserva en venta.
-- -----------------------------------------------------------------------------

create or replace function public.confirm_order_payment(
  p_order_id           uuid,
  p_tx_signature       text,
  p_payer_wallet       text,
  p_amount_base_units  bigint,
  p_slot               bigint
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_order       public.orders%rowtype;
  v_payment_id  uuid;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Pedido no encontrado' using errcode = 'P0002';
  end if;
  if v_order.status <> 'awaiting_payment' then
    raise exception 'El pedido no está esperando pago (%)', v_order.status using errcode = 'P0001';
  end if;
  if v_order.order_hash is null then
    raise exception 'El pedido no tiene order_hash' using errcode = 'P0001';
  end if;
  -- Doble control del monto: USD numeric(12,2) × 10^6 es entero exacto (sin floats)
  if p_amount_base_units <> (v_order.total * 1000000)::bigint then
    raise exception 'Monto pagado (%) distinto del total (%)', p_amount_base_units, v_order.total * 1000000
      using errcode = 'P0001';
  end if;

  -- Si antes se registró un intento 'submitted'/'failed' con la misma firma para ESTE pedido, se promueve.
  -- Si la firma pertenece a otro pedido o ya está verificada, no se devuelve fila ⇒ error.
  insert into public.payments as p (order_id, tx_signature, payer_wallet, amount_base_units, status, slot, verified_at)
  values (p_order_id, p_tx_signature, p_payer_wallet, p_amount_base_units, 'verified', p_slot, now())
  on conflict (tx_signature) do update
     set status = 'verified', slot = excluded.slot, verified_at = excluded.verified_at,
         payer_wallet = excluded.payer_wallet, amount_base_units = excluded.amount_base_units,
         failure_reason = null
   where p.order_id = excluded.order_id
     and p.status <> 'verified'
  returning id into v_payment_id;

  if v_payment_id is null then
    raise exception 'La firma % ya fue usada', p_tx_signature using errcode = '23505';
  end if;

  -- Reserva → venta en las publicaciones de los subpedidos aceptados
  perform 1 from public.listings
   where id in (
     select oi.listing_id from public.order_items oi
     join public.supplier_orders so on so.id = oi.supplier_order_id
     where so.order_id = p_order_id and so.status = 'accepted')
   order by id for update;

  update public.listings l
     set qty_available = l.qty_available - oi.quantity,
         qty_reserved  = l.qty_reserved  - oi.quantity
    from public.order_items oi
    join public.supplier_orders so on so.id = oi.supplier_order_id
   where so.order_id = p_order_id
     and so.status = 'accepted'
     and l.id = oi.listing_id;

  update public.listings set status = 'sold_out'
   where qty_available = 0 and status = 'active'
     and id in (select oi.listing_id from public.order_items oi
                join public.supplier_orders so on so.id = oi.supplier_order_id
                where so.order_id = p_order_id);

  update public.supplier_orders set status = 'paid' where order_id = p_order_id and status = 'accepted';
  update public.orders set status = 'paid' where id = p_order_id;

  insert into public.order_events (order_id, actor_id, from_status, to_status, note)
  values (p_order_id, null, 'awaiting_payment', 'paid', 'Pago verificado on-chain: ' || p_tx_signature);

  return v_payment_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- 7. ROW LEVEL SECURITY (activa en TODAS las tablas)
-- Regla general: sin política = sin acceso. Las escrituras críticas NO tienen política
-- para 'authenticated': solo ocurren dentro de las funciones RPC o con service role.
-- -----------------------------------------------------------------------------

alter table public.profiles        enable row level security;
alter table public.wallets         enable row level security;
alter table public.wallet_nonces   enable row level security;
alter table public.products        enable row level security;
alter table public.listings        enable row level security;
alter table public.orders          enable row level security;
alter table public.supplier_orders enable row level security;
alter table public.order_items     enable row level security;
alter table public.payments        enable row level security;
alter table public.order_events    enable row level security;

-- profiles: cualquier usuario con sesión ve nombres/organización/cantón (se muestran en las
-- tarjetas de cosecha). No hay datos sensibles en esta tabla (el email vive en auth.users).
create policy profiles_select_authenticated on public.profiles
  for select to authenticated using (true);
-- profiles: cada uno edita SOLO su fila; el GRANT por columnas (sección 8) impide cambiar role/is_demo.
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- wallets: veo la mía, y las de productores (el comprador necesita su dirección para pagarles;
-- además las direcciones son públicas en la cadena). Inserción solo por el servidor tras verificar firma.
create policy wallets_select_own_or_producers on public.wallets
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (select 1 from public.profiles p where p.id = wallets.user_id and p.role = 'producer')
  );

-- wallet_nonces: SIN políticas ⇒ solo service role (servidor).

-- products: catálogo de lectura para cualquier usuario con sesión. Escritura solo por seed.
create policy products_select_authenticated on public.products
  for select to authenticated using (true);

-- listings: veo las activas (catálogo), las mías (aunque estén pausadas) y las que están
-- en mis pedidos como comprador (para mostrar el detalle aunque luego se agoten).
create policy listings_select_visible on public.listings
  for select to authenticated
  using (
    status = 'active'
    or producer_id = (select auth.uid())
    or public.listing_in_my_orders(id)
  );
-- listings: solo un productor publica, a su nombre y sin reservas iniciales.
create policy listings_insert_own_producer on public.listings
  for insert to authenticated
  with check (
    producer_id = (select auth.uid())
    and public.my_role() = 'producer'
    and qty_reserved = 0
  );
-- listings: el productor edita lo suyo. qty_reserved y producer_id quedan fuera por GRANT de columnas;
-- el CHECK qty_reserved <= qty_available impide bajar el stock por debajo de lo reservado.
create policy listings_update_own on public.listings
  for update to authenticated
  using (producer_id = (select auth.uid())) with check (producer_id = (select auth.uid()));

-- orders: los ve el comprador dueño y los productores con un subpedido dentro.
-- (Los productores ven hash_payload completo: necesario para recalcular el hash del comprobante.)
create policy orders_select_participants on public.orders
  for select to authenticated
  using (buyer_id = (select auth.uid()) or public.is_order_supplier(id));

-- supplier_orders: el productor ve los suyos; el comprador ve todos los de su pedido.
create policy supplier_orders_select_participants on public.supplier_orders
  for select to authenticated
  using (producer_id = (select auth.uid()) or public.is_order_buyer(order_id));

-- order_items: visibles si su subpedido es visible (mismo criterio que supplier_orders).
create policy order_items_select_participants on public.order_items
  for select to authenticated
  using (
    exists (
      select 1 from public.supplier_orders so
      where so.id = order_items.supplier_order_id
        and (so.producer_id = (select auth.uid()) or public.is_order_buyer(so.order_id))
    )
  );

-- payments: lectura para comprador y productores del pedido. Escritura SOLO servidor.
create policy payments_select_participants on public.payments
  for select to authenticated
  using (public.is_order_buyer(order_id) or public.is_order_supplier(order_id));

-- order_events: lectura para los participantes del pedido. Escritura SOLO RPC/servidor.
create policy order_events_select_participants on public.order_events
  for select to authenticated
  using (public.is_order_buyer(order_id) or public.is_order_supplier(order_id));

-- -----------------------------------------------------------------------------
-- 8. PERMISOS (GRANTs) — segunda capa además de RLS
-- Supabase da por defecto todos los permisos a anon/authenticated en tablas nuevas;
-- aquí se recortan a lo mínimo.
-- -----------------------------------------------------------------------------

revoke all on table
  public.profiles, public.wallets, public.wallet_nonces, public.products, public.listings,
  public.orders, public.supplier_orders, public.order_items, public.payments, public.order_events
from anon, authenticated;

grant select on table
  public.profiles, public.wallets, public.products, public.listings,
  public.orders, public.supplier_orders, public.order_items, public.payments, public.order_events
to authenticated;

grant update (display_name, org_name, canton) on public.profiles to authenticated;

grant insert (producer_id, product_id, unit, price_per_unit, qty_available, harvest_date,
              available_until, photo_url, status)
  on public.listings to authenticated;
grant update (price_per_unit, qty_available, harvest_date, available_until, photo_url, status)
  on public.listings to authenticated;

grant all on table
  public.profiles, public.wallets, public.wallet_nonces, public.products, public.listings,
  public.orders, public.supplier_orders, public.order_items, public.payments, public.order_events
to service_role;

-- Funciones: Supabase también da EXECUTE por defecto a anon. Se recorta explícitamente.
revoke execute on function public.my_role()                            from public, anon;
revoke execute on function public.is_order_buyer(uuid)                 from public, anon;
revoke execute on function public.is_order_supplier(uuid)              from public, anon;
revoke execute on function public.listing_in_my_orders(uuid)           from public, anon;
revoke execute on function public.create_order(jsonb, uuid)            from public, anon;
revoke execute on function public.respond_supplier_order(uuid, boolean) from public, anon;
revoke execute on function public.handle_new_user()                    from public, anon, authenticated;
revoke execute on function public.confirm_order_payment(uuid, text, text, bigint, bigint)
  from public, anon, authenticated;

grant execute on function public.my_role()                             to authenticated;
grant execute on function public.is_order_buyer(uuid)                  to authenticated;
grant execute on function public.is_order_supplier(uuid)               to authenticated;
grant execute on function public.listing_in_my_orders(uuid)            to authenticated;
grant execute on function public.create_order(jsonb, uuid)             to authenticated;
grant execute on function public.respond_supplier_order(uuid, boolean) to authenticated;
grant execute on function public.confirm_order_payment(uuid, text, text, bigint, bigint) to service_role;
