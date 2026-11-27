-- =============================================================================
-- AgroSOL — seed.sql  ·  DATOS DE DEMOSTRACIÓN FICTICIOS (is_demo = true)
-- Ningún productor, asociación ni comprador de este archivo es real.
-- Precios ficticios. Sin fotos aún (photo_url null): se agregan en la tarea 20 con
-- imágenes propias o con licencia libre + atribución.
--
-- REQUISITO: crear ANTES estos 5 usuarios en Supabase → Authentication → Users →
-- "Add user" → "Create new user" (marcar "Auto Confirm User"). Contraseñas: las elige
-- el equipo y NO se guardan en el repo.
--   demo.productor1@example.com   demo.productor2@example.com
--   demo.productor3@example.com   demo.productor4@example.com
--   demo.comprador@example.com
--
-- Escenario clave: pedir 50 kg de zanahoria ⇒ el greedy por menor precio propone
--   20 kg (Huerta El Arrayán, $0.55) + 18 kg (Finca Los Capulíes, $0.60) + 12 kg (Granja Tres Ríos, $0.65)
--   = 11.00 + 10.80 + 7.80 = $29.60 (< 30 USDC Devnet). La oferta de $0.80 (Huerto San Pedro) queda
--   fuera por ser la más cara.
--
-- Se puede ejecutar varias veces: no duplica datos (usa ids fijos + ON CONFLICT).
-- =============================================================================

-- 0. Verificar que existan los usuarios demo en Auth
do $$
declare
  v_missing text;
begin
  select string_agg(e, ', ') into v_missing
  from unnest(array[
    'demo.productor1@example.com', 'demo.productor2@example.com',
    'demo.productor3@example.com', 'demo.productor4@example.com',
    'demo.comprador@example.com'
  ]) as e
  where not exists (select 1 from auth.users u where u.email = e);

  if v_missing is not null then
    raise exception 'Faltan usuarios demo en Authentication → Users: %', v_missing;
  end if;
end $$;

-- 1. Perfiles (el trigger ya creó uno por usuario; aquí se fija rol y datos demo)
insert into public.profiles (id, role, display_name, org_name, canton, is_demo)
select u.id, v.role, v.display_name, v.org_name, v.canton, true
from auth.users u
join (values
  ('demo.productor1@example.com', 'producer', 'Huerta El Arrayán',       'Asociación Agroecológica Demo Paute', 'Paute'),
  ('demo.productor2@example.com', 'producer', 'Finca Los Capulíes',      'Asociación Demo Gualaceo',            'Gualaceo'),
  ('demo.productor3@example.com', 'producer', 'Granja Tres Ríos',        null,                                  'Sígsig'),
  ('demo.productor4@example.com', 'producer', 'Huerto San Pedro',        null,                                  'Girón'),
  ('demo.comprador@example.com',  'buyer',    'Restaurante Demo El Fogón', 'El Fogón (restaurante ficticio)',   'Cuenca')
) as v(email, role, display_name, org_name, canton) on v.email = u.email
on conflict (id) do update
  set role = excluded.role, display_name = excluded.display_name, org_name = excluded.org_name,
      canton = excluded.canton, is_demo = true;

-- 2. Catálogo base
insert into public.products (id, name, default_unit, category) values
  ('00000000-0000-4000-a000-000000000001', 'Zanahoria',        'kg', 'Hortalizas'),
  ('00000000-0000-4000-a000-000000000002', 'Papa chola',       'kg', 'Tubérculos'),
  ('00000000-0000-4000-a000-000000000003', 'Tomate riñón',     'kg', 'Hortalizas'),
  ('00000000-0000-4000-a000-000000000004', 'Cebolla colorada', 'kg', 'Hortalizas'),
  ('00000000-0000-4000-a000-000000000005', 'Brócoli',          'kg', 'Hortalizas'),
  ('00000000-0000-4000-a000-000000000006', 'Tomate de árbol',  'kg', 'Frutas'),
  ('00000000-0000-4000-a000-000000000007', 'Mora',             'kg', 'Frutas'),
  ('00000000-0000-4000-a000-000000000008', 'Lechuga',          'unidad', 'Hortalizas')
on conflict (id) do update
  set name = excluded.name, default_unit = excluded.default_unit, category = excluded.category;

-- 3. Publicaciones (cosechas). Fechas relativas a hoy para que siempre estén vigentes.
insert into public.listings
  (id, producer_id, product_id, unit, price_per_unit, qty_available, harvest_date, available_until, status)
select v.id::uuid, u.id, v.product_id::uuid, v.unit, v.price, v.qty,
       current_date - v.days_ago, current_date + 14, 'active'
from (values
  -- Zanahoria: el escenario 20 + 18 + 12
  ('00000000-0000-4000-b000-000000000001', 'demo.productor1@example.com', '00000000-0000-4000-a000-000000000001', 'kg',  0.55,  20, 1),
  ('00000000-0000-4000-b000-000000000002', 'demo.productor2@example.com', '00000000-0000-4000-a000-000000000001', 'kg',  0.60,  18, 2),
  ('00000000-0000-4000-b000-000000000003', 'demo.productor3@example.com', '00000000-0000-4000-a000-000000000001', 'kg',  0.65,  12, 1),
  ('00000000-0000-4000-b000-000000000004', 'demo.productor4@example.com', '00000000-0000-4000-a000-000000000001', 'kg',  0.80,  40, 3),
  -- Resto del catálogo
  ('00000000-0000-4000-b000-000000000005', 'demo.productor1@example.com', '00000000-0000-4000-a000-000000000002', 'kg',  0.45, 150, 2),
  ('00000000-0000-4000-b000-000000000006', 'demo.productor2@example.com', '00000000-0000-4000-a000-000000000004', 'kg',  0.70,  60, 2),
  ('00000000-0000-4000-b000-000000000007', 'demo.productor2@example.com', '00000000-0000-4000-a000-000000000006', 'kg',  1.20,  30, 1),
  ('00000000-0000-4000-b000-000000000008', 'demo.productor3@example.com', '00000000-0000-4000-a000-000000000007', 'kg',  2.00,  20, 1),
  ('00000000-0000-4000-b000-000000000009', 'demo.productor3@example.com', '00000000-0000-4000-a000-000000000003', 'kg',  0.90,  45, 2),
  ('00000000-0000-4000-b000-000000000010', 'demo.productor4@example.com', '00000000-0000-4000-a000-000000000005', 'kg',  0.90,  40, 1),
  ('00000000-0000-4000-b000-000000000011', 'demo.productor4@example.com', '00000000-0000-4000-a000-000000000008', 'unidad', 0.35, 100, 1)
) as v(id, email, product_id, unit, price, qty, days_ago)
join auth.users u on u.email = v.email
on conflict (id) do nothing;
