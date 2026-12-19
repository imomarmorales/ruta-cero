-- Ruta Cero | Semilla demo aislada (datos ficticios, sin credenciales)
-- Ejecutar solo en base de datos de desarrollo/demo tras crear usuarios en Supabase Auth.
-- Reemplazar los UUID de usuario en memberships según los IDs creados en Supabase Auth.

insert into public.businesses (id, name, timezone)
values ('11111111-1111-4111-8111-111111111111', 'Purificadora Demo Ruta Cero', 'America/Mexico_City')
on conflict (id) do nothing;

insert into public.products (id, business_id, name, unit_price_cents, active)
values
  ('22222222-2222-4222-8222-222222222201', '11111111-1111-4111-8111-111111111111', 'Garrafón 20L (Demo)', 4000, true),
  ('22222222-2222-4222-8222-222222222202', '11111111-1111-4111-8111-111111111111', 'Prueba Técnica CoDi ($0.01)', 1, true)
on conflict (id) do nothing;

-- Pedido de prueba técnica de $0.01 (G1)
insert into public.orders (
  id, business_id, route_id, customer_label, address_label,
  total_cents, payment_status, delivery_status, is_demo_test
)
values (
  '33333333-3333-4333-8333-333333333301',
  '11111111-1111-4111-8111-111111111111',
  null,
  'Prueba Técnica G1 (Ficticio)',
  'Calle Ficticia 100, Col. Demo, CDMX',
  1,
  'unpaid',
  'assigned',
  true
)
on conflict (id) do nothing;

insert into public.order_items (
  id, business_id, order_id, product_id, description_snapshot, quantity, unit_price_cents
)
values (
  '44444444-4444-4444-8444-444444444401',
  '11111111-1111-4111-8111-111111111111',
  '33333333-3333-4333-8333-333333333301',
  '22222222-2222-4222-8222-222222222202',
  'Prueba Técnica CoDi ($0.01)',
  1,
  1
)
on conflict (id) do nothing;
