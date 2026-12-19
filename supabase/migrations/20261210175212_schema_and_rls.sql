-- Ruta Cero | Migración 0001: Esquema base, índices y RLS deny-by-default
-- Importes en bigint (centavos MXN). Timestamps en UTC (timestamptz).

create extension if not exists pgcrypto;

-- 1. Negocios y membresías
create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 120),
  timezone text not null default 'America/Mexico_City',
  created_at timestamptz not null default now()
);

create table public.memberships (
  user_id uuid not null,
  business_id uuid not null references public.businesses(id) on delete cascade,
  role text not null check (role in ('admin', 'driver')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (user_id, business_id)
);

-- 2. Catálogo de productos
create table public.products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  unit_price_cents bigint not null check (unit_price_cents >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (id, business_id)
);

-- 3. Rutas
create table public.routes (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  driver_id uuid not null,
  service_date date not null default (now() at time zone 'America/Mexico_City')::date,
  status text not null default 'draft' check (status in ('draft', 'active', 'closing', 'closed')),
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, business_id),
  foreign key (driver_id, business_id) references public.memberships(user_id, business_id)
);

-- 4. Pedidos y partidas
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  route_id uuid,
  customer_label text not null check (char_length(trim(customer_label)) between 1 and 120),
  address_label text not null check (char_length(trim(address_label)) between 1 and 240),
  total_cents bigint not null check (total_cents > 0),
  payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid', 'awaiting', 'codi_paid', 'cash_recorded', 'review')),
  delivery_status text not null default 'assigned'
    check (delivery_status in ('assigned', 'in_transit', 'delivered', 'failed', 'cancelled')),
  delivered_at timestamptz,
  version integer not null default 1 check (version >= 1),
  is_demo_test boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, business_id),
  foreign key (route_id, business_id) references public.routes(id, business_id)
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  order_id uuid not null,
  product_id uuid not null,
  description_snapshot text not null check (char_length(trim(description_snapshot)) between 1 and 160),
  quantity integer not null check (quantity > 0),
  unit_price_cents bigint not null check (unit_price_cents >= 0),
  foreign key (order_id, business_id) references public.orders(id, business_id) on delete cascade,
  foreign key (product_id, business_id) references public.products(id, business_id)
);

-- 5. Intentos de cobro CoDi/Pey
create table public.payment_attempts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  order_id uuid not null,
  actor_id uuid not null,
  client_request_id text not null check (char_length(trim(client_request_id)) between 8 and 128),
  expected_cents bigint not null check (expected_cents > 0),
  provider_qr_id text,
  provider_key_id text,
  reference text,
  expires_at timestamptz,
  status text not null default 'creating'
    check (status in ('creating', 'active', 'confirmed', 'expired', 'uncertain', 'review')),
  qr_string text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, business_id),
  unique (business_id, actor_id, client_request_id),
  foreign key (order_id, business_id) references public.orders(id, business_id)
);

create unique index payment_attempts_provider_qr_id_uidx
  on public.payment_attempts (provider_qr_id)
  where provider_qr_id is not null;

create unique index payment_attempts_one_active_per_order_uidx
  on public.payment_attempts (order_id)
  where status in ('creating', 'active');

-- 6. Transacciones confirmadas / en revisión (mínimo permitido, sin datos bancarios del pagador)
create table public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  attempt_id uuid,
  provider_transaction_id text not null unique,
  amount_cents bigint not null check (amount_cents > 0),
  paid_at timestamptz not null,
  status text not null check (status in ('applied', 'review')),
  reason text,
  created_at timestamptz not null default now(),
  foreign key (attempt_id, business_id) references public.payment_attempts(id, business_id)
);

-- 7. Registro mínimo de webhooks entrantes (sin payload completo ni CLABE del pagador)
create table public.webhook_events (
  event_id text primary key,
  provider_transaction_id text,
  provider_qr_id text,
  amount_cents bigint check (amount_cents is null or amount_cents >= 0),
  provider_key_id text,
  paid_at timestamptz,
  processing_status text not null
    check (processing_status in ('applied', 'duplicate_transaction', 'inbox_unmatched', 'review', 'ignored')),
  received_at timestamptz not null default now()
);

-- 8. Efectivo, liquidaciones, incidencias y auditoría
create table public.cash_entries (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  order_id uuid not null unique,
  driver_id uuid not null,
  amount_cents bigint not null check (amount_cents > 0),
  recorded_at timestamptz not null default now(),
  foreign key (order_id, business_id) references public.orders(id, business_id),
  foreign key (driver_id, business_id) references public.memberships(user_id, business_id)
);

create table public.settlements (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  route_id uuid not null unique,
  expected_cash_cents bigint not null check (expected_cash_cents >= 0),
  received_cash_cents bigint not null check (received_cash_cents >= 0),
  digital_cents bigint not null check (digital_cents >= 0),
  difference_cents bigint not null,
  closed_by uuid not null,
  closed_at timestamptz not null default now(),
  foreign key (route_id, business_id) references public.routes(id, business_id),
  foreign key (closed_by, business_id) references public.memberships(user_id, business_id)
);

create table public.incidents (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  order_id uuid,
  attempt_id uuid,
  code text not null check (char_length(trim(code)) between 2 and 64),
  status text not null default 'open' check (status in ('open', 'resolved')),
  resolved_by uuid,
  resolution text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  foreign key (order_id, business_id) references public.orders(id, business_id),
  foreign key (attempt_id, business_id) references public.payment_attempts(id, business_id)
);

create table public.audit_events (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  actor_id uuid,
  action text not null check (char_length(trim(action)) between 2 and 80),
  entity_id uuid,
  created_at timestamptz not null default now(),
  details_minimal jsonb not null default '{}'::jsonb
);

-- Índices operativos
create index orders_business_route_idx on public.orders (business_id, route_id);
create index routes_business_date_idx on public.routes (business_id, service_date);
create index payment_attempts_business_order_idx on public.payment_attempts (business_id, order_id);
create index payment_transactions_business_idx on public.payment_transactions (business_id, created_at desc);
create index webhook_events_qr_idx on public.webhook_events (provider_qr_id) where processing_status = 'inbox_unmatched';
create index incidents_business_status_idx on public.incidents (business_id, status);

-- =====================================================================
-- RLS DENY-BY-DEFAULT
-- =====================================================================
alter table public.businesses enable row level security;
alter table public.memberships enable row level security;
alter table public.products enable row level security;
alter table public.routes enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.payment_attempts enable row level security;
alter table public.payment_transactions enable row level security;
alter table public.webhook_events enable row level security;
alter table public.cash_entries enable row level security;
alter table public.settlements enable row level security;
alter table public.incidents enable row level security;
alter table public.audit_events enable row level security;

-- Funciones auxiliares para RLS (search_path fijo)
create or replace function public.rc_is_member(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.memberships m
    where m.user_id = auth.uid()
      and m.business_id = p_business_id
      and m.active = true
  );
$$;

create or replace function public.rc_is_admin(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.memberships m
    where m.user_id = auth.uid()
      and m.business_id = p_business_id
      and m.role = 'admin'
      and m.active = true
  );
$$;

create or replace function public.rc_is_route_driver(p_business_id uuid, p_route_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.routes r
    join public.memberships m
      on m.user_id = auth.uid()
     and m.business_id = r.business_id
     and m.active = true
    where r.id = p_route_id
      and r.business_id = p_business_id
      and r.driver_id = auth.uid()
  );
$$;

revoke all on function public.rc_is_member(uuid) from public;
revoke all on function public.rc_is_admin(uuid) from public;
revoke all on function public.rc_is_route_driver(uuid, uuid) from public;
grant execute on function public.rc_is_member(uuid) to authenticated;
grant execute on function public.rc_is_admin(uuid) to authenticated;
grant execute on function public.rc_is_route_driver(uuid, uuid) to authenticated;

-- Políticas SELECT (sin escrituras directas desde navegador en pagos/liquidaciones/webhooks)
create policy businesses_select on public.businesses
  for select to authenticated
  using (public.rc_is_member(id));

create policy memberships_select on public.memberships
  for select to authenticated
  using (user_id = auth.uid() or public.rc_is_admin(business_id));

create policy products_select on public.products
  for select to authenticated
  using (public.rc_is_member(business_id));

create policy routes_select on public.routes
  for select to authenticated
  using (public.rc_is_admin(business_id) or (driver_id = auth.uid() and public.rc_is_member(business_id)));

create policy orders_select on public.orders
  for select to authenticated
  using (
    public.rc_is_admin(business_id)
    or (route_id is not null and public.rc_is_route_driver(business_id, route_id))
  );

create policy order_items_select on public.order_items
  for select to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_items.order_id
        and o.business_id = order_items.business_id
        and (
          public.rc_is_admin(o.business_id)
          or (o.route_id is not null and public.rc_is_route_driver(o.business_id, o.route_id))
        )
    )
  );

create policy payment_attempts_select on public.payment_attempts
  for select to authenticated
  using (
    public.rc_is_admin(business_id)
    or exists (
      select 1 from public.orders o
      where o.id = payment_attempts.order_id
        and o.business_id = payment_attempts.business_id
        and o.route_id is not null
        and public.rc_is_route_driver(o.business_id, o.route_id)
    )
  );

create policy payment_transactions_select on public.payment_transactions
  for select to authenticated
  using (public.rc_is_admin(business_id));

create policy cash_entries_select on public.cash_entries
  for select to authenticated
  using (public.rc_is_admin(business_id) or (driver_id = auth.uid() and public.rc_is_member(business_id)));

create policy settlements_select on public.settlements
  for select to authenticated
  using (public.rc_is_admin(business_id));

create policy incidents_select on public.incidents
  for select to authenticated
  using (public.rc_is_admin(business_id));

create policy audit_events_select on public.audit_events
  for select to authenticated
  using (public.rc_is_admin(business_id));

-- webhook_events: SIN políticas para anon ni authenticated (solo service_role).
