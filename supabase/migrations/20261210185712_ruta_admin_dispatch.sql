alter table public.routes add column label text
  check (label is null or char_length(btrim(label)) between 1 and 100);
alter table public.memberships add column display_name text
  check (display_name is null or char_length(btrim(display_name)) between 1 and 100);

grant select, insert, update on public.products to service_role;
grant insert on public.routes, public.orders, public.order_items to service_role;
grant usage on schema ruta_private to service_role;

create function ruta_private.rc_require_dispatch_admin(p_business uuid, p_actor uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform 1 from public.memberships
  where business_id = p_business and user_id = p_actor and role = 'admin' and active for share;
  if not found then raise exception 'DISPATCH_FORBIDDEN'; end if;
end;
$$;

create function public.rc_save_dispatch_product(
  p_business uuid, p_actor uuid, p_product uuid, p_name text, p_unit_cents bigint,
  p_active boolean, p_create boolean
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare v_id uuid;
begin
  perform ruta_private.rc_require_dispatch_admin(p_business, p_actor);
  if p_product is null or p_name is null or char_length(btrim(p_name)) not between 1 and 120
    or p_unit_cents is null or p_unit_cents not between 0 and 9007199254740991
    or p_active is null or p_create is null then raise exception 'INVALID_PRODUCT'; end if;

  if p_create then
    insert into public.products (id, business_id, name, unit_price_cents, active)
    values (p_product, p_business, btrim(p_name), p_unit_cents, p_active)
    on conflict (id) do nothing returning id into v_id;
    if not found then
      select id into v_id from public.products where id = p_product and business_id = p_business;
      if not found then raise exception 'PRODUCT_UNAVAILABLE'; end if;
      return v_id;
    end if;
  else
    update public.products set name = btrim(p_name), unit_price_cents = p_unit_cents, active = p_active
    where id = p_product and business_id = p_business returning id into v_id;
    if not found then raise exception 'PRODUCT_UNAVAILABLE'; end if;
  end if;

  insert into public.audit_events (business_id, actor_id, action, entity_id)
  values (p_business, p_actor, case when p_create then 'product.created' else 'product.updated' end, v_id);
  return v_id;
end;
$$;

create function public.rc_create_dispatch_route(
  p_business uuid, p_actor uuid, p_route uuid, p_driver uuid, p_date date, p_label text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare v_id uuid;
begin
  perform ruta_private.rc_require_dispatch_admin(p_business, p_actor);
  if p_route is null or p_date is null or p_label is null
    or char_length(btrim(p_label)) not between 1 and 100 then raise exception 'INVALID_DISPATCH_ROUTE'; end if;

  select id into v_id from public.routes where id = p_route and business_id = p_business;
  if found then return v_id; end if;

  perform 1 from public.memberships
  where user_id = p_driver and business_id = p_business and role = 'driver' and active for share;
  if not found then raise exception 'DRIVER_UNAVAILABLE'; end if;

  insert into public.routes (id, business_id, driver_id, service_date, label, status)
  values (p_route, p_business, p_driver, p_date, btrim(p_label), 'active')
  on conflict (id) do nothing returning id into v_id;
  if not found then
    select id into v_id from public.routes where id = p_route and business_id = p_business;
    if not found then raise exception 'ROUTE_NOT_FOUND'; end if;
    return v_id;
  end if;

  insert into public.audit_events (business_id, actor_id, action, entity_id)
  values (p_business, p_actor, 'route.created', v_id);
  return v_id;
end;
$$;

create function public.rc_create_dispatch_order(
  p_business uuid, p_actor uuid, p_order uuid, p_customer text, p_address text,
  p_route uuid, p_lines jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
  v_status text;
  v_total numeric;
  v_lines jsonb;
begin
  perform ruta_private.rc_require_dispatch_admin(p_business, p_actor);
  if p_order is null or p_customer is null or char_length(btrim(p_customer)) not between 1 and 120
    or p_address is null or char_length(btrim(p_address)) not between 1 and 240
    or jsonb_typeof(p_lines) is distinct from 'array' then raise exception 'INVALID_ORDER'; end if;
  if jsonb_array_length(p_lines) not between 1 and 20 then raise exception 'INVALID_ORDER'; end if;
  if exists (
    select 1 from jsonb_to_recordset(p_lines) as l("productId" uuid, quantity int)
    where l."productId" is null or l.quantity is null or l.quantity not between 1 and 99
  ) or (select count(distinct l."productId") from jsonb_to_recordset(p_lines) as l("productId" uuid))
    <> jsonb_array_length(p_lines) then raise exception 'INVALID_ORDER'; end if;

  select id into v_id from public.orders where id = p_order and business_id = p_business;
  if found then return v_id; end if;

  if p_route is not null then
    select r.status into v_status from public.routes r where r.id = p_route and r.business_id = p_business for update;
    if not found then raise exception 'ROUTE_NOT_FOUND'; end if;
    if v_status <> 'active' then raise exception 'ROUTE_NOT_OPEN'; end if;
  end if;

  -- Congela el precio y el nombre de cada partida en una sola transacción.
  perform 1 from public.products p
  join jsonb_to_recordset(p_lines) as l("productId" uuid) on l."productId" = p.id
  where p.business_id = p_business order by p.id for share of p;

  select sum(p.unit_price_cents::numeric * l.quantity), jsonb_agg(jsonb_build_object(
    'product_id', p.id, 'description_snapshot', p.name, 'quantity', l.quantity, 'unit_price_cents', p.unit_price_cents
  ))
  into v_total, v_lines
  from public.products p join jsonb_to_recordset(p_lines) as l("productId" uuid, quantity int) on l."productId" = p.id
  where p.business_id = p_business and p.active;

  if v_lines is null or jsonb_array_length(v_lines) <> jsonb_array_length(p_lines) then
    raise exception 'PRODUCT_UNAVAILABLE';
  end if;
  if v_total not between 1 and 9007199254740991 then raise exception 'INVALID_ORDER_TOTAL'; end if;

  insert into public.orders (id, business_id, route_id, customer_label, address_label, total_cents)
  values (p_order, p_business, p_route, btrim(p_customer), btrim(p_address), v_total::bigint)
  on conflict (id) do nothing returning id into v_id;
  if not found then
    select id into v_id from public.orders where id = p_order and business_id = p_business;
    if not found then raise exception 'ORDER_NOT_FOUND'; end if;
    return v_id;
  end if;

  insert into public.order_items (business_id, order_id, product_id, description_snapshot, quantity, unit_price_cents)
  select p_business, v_id, l.product_id, l.description_snapshot, l.quantity, l.unit_price_cents
  from jsonb_to_recordset(v_lines) as l(product_id uuid, description_snapshot text, quantity int, unit_price_cents bigint);

  insert into public.audit_events (business_id, actor_id, action, entity_id)
  values (p_business, p_actor, 'order.created', v_id);
  return v_id;
end;
$$;

create function public.rc_assign_dispatch_order(p_business uuid, p_actor uuid, p_order uuid, p_route uuid)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_previous uuid;
  v_order public.orders%rowtype;
  v_target text;
  v_old_status text;
begin
  perform ruta_private.rc_require_dispatch_admin(p_business, p_actor);

  select route_id into v_previous from public.orders where id = p_order and business_id = p_business;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;

  -- Cierre, entrega y asignación bloquean primero la ruta y luego los pedidos.
  perform 1 from public.routes where business_id = p_business and id in (v_previous, p_route)
  order by id for update;
  select * into v_order from public.orders where id = p_order and business_id = p_business for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  if p_route is null then raise exception 'ROUTE_NOT_FOUND'; end if;
  if v_order.route_id = p_route then return p_order; end if;
  if v_order.route_id is distinct from v_previous then raise exception 'ORDER_CHANGED'; end if;
  if v_order.payment_status <> 'unpaid' or v_order.delivery_status <> 'assigned' then
    raise exception 'ORDER_NOT_ASSIGNABLE';
  end if;

  select status into v_target from public.routes where business_id = p_business and id = p_route;
  if not found then raise exception 'ROUTE_NOT_FOUND'; end if;
  select status into v_old_status from public.routes where business_id = p_business and id = v_previous;
  if v_target <> 'active' or (v_previous is not null and v_old_status is distinct from 'active') then
    raise exception 'ROUTE_NOT_OPEN';
  end if;

  update public.orders set route_id = p_route, version = version + 1 where id = p_order and business_id = p_business;
  insert into public.audit_events (business_id, actor_id, action, entity_id, details_minimal)
  values (p_business, p_actor, 'order.assigned', p_order, jsonb_build_object('route_id', p_route));
  return p_order;
end;
$$;

revoke all on function ruta_private.rc_require_dispatch_admin(uuid, uuid) from public, anon, authenticated;
revoke all on function public.rc_save_dispatch_product(uuid, uuid, uuid, text, bigint, boolean, boolean) from public, anon, authenticated;
revoke all on function public.rc_create_dispatch_route(uuid, uuid, uuid, uuid, date, text) from public, anon, authenticated;
revoke all on function public.rc_create_dispatch_order(uuid, uuid, uuid, text, text, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.rc_assign_dispatch_order(uuid, uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function ruta_private.rc_require_dispatch_admin(uuid, uuid) to service_role;
grant execute on function public.rc_save_dispatch_product(uuid, uuid, uuid, text, bigint, boolean, boolean) to service_role;
grant execute on function public.rc_create_dispatch_route(uuid, uuid, uuid, uuid, date, text) to service_role;
grant execute on function public.rc_create_dispatch_order(uuid, uuid, uuid, text, text, uuid, jsonb) to service_role;
grant execute on function public.rc_assign_dispatch_order(uuid, uuid, uuid, uuid) to service_role;

create function public.rc_dispatch_overview(p_business uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'totalOrders', (select count(*) from public.orders where business_id = p_business),
    'deliveredOrders', (select count(*) from public.orders where business_id = p_business and delivery_status = 'delivered'),
    'openIncidents', (select count(*) from public.incidents where business_id = p_business and status = 'open'),
    'digitalCents', coalesce((select sum(amount_cents) from public.payment_transactions where business_id = p_business and status = 'applied'), 0),
    'cashCents', coalesce((
      select sum(c.amount_cents) from public.cash_entries c
      join public.orders o on o.id = c.order_id and o.business_id = c.business_id
      join public.routes r on r.id = o.route_id and r.business_id = c.business_id
      where c.business_id = p_business and r.status <> 'closed'
    ), 0)
  );
$$;
revoke all on function public.rc_dispatch_overview(uuid) from public, anon, authenticated;
grant execute on function public.rc_dispatch_overview(uuid) to service_role;
