-- Entrega y cierre usan el mismo bloqueo de ruta y no modifican pagos CoDi.
grant select on public.businesses, public.memberships, public.routes, public.orders,
  public.order_items, public.payment_attempts, public.payment_transactions, public.cash_entries,
  public.settlements, public.incidents to service_role;
grant update on public.memberships, public.routes, public.orders to service_role;
grant insert on public.cash_entries, public.settlements, public.audit_events to service_role;

create function public.rc_driver_order_action(
  p_business_id uuid, p_actor_id uuid, p_order_id uuid, p_action text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_route public.routes%rowtype;
  v_order public.orders%rowtype;
begin
  perform 1 from public.memberships
  where business_id = p_business_id and user_id = p_actor_id and active and role = 'driver'
  for share;
  if not found then raise exception 'ROUTE_FORBIDDEN'; end if;

  select r.* into v_route from public.routes r
  join public.orders o on o.route_id = r.id and o.business_id = r.business_id
  where r.business_id = p_business_id and r.driver_id = p_actor_id and o.id = p_order_id
  for update of r;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;

  select * into v_order from public.orders
  where id = p_order_id and business_id = p_business_id and route_id = v_route.id for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;

  if p_action is null or p_action not in ('record_cash', 'deliver') then
    raise exception 'INVALID_ORDER_ACTION';
  end if;

  if not (
    (p_action = 'record_cash' and v_order.payment_status = 'cash_recorded')
    or (p_action = 'deliver' and v_order.delivery_status = 'delivered')
  ) then
    if v_route.status not in ('active', 'closing') then raise exception 'ROUTE_NOT_OPEN'; end if;
    if v_order.delivery_status not in ('assigned', 'in_transit') then
      raise exception 'DELIVERY_NOT_PENDING';
    end if;

    if p_action = 'record_cash' then
      if v_order.payment_status <> 'unpaid' or exists (
        select 1 from public.payment_attempts a
        where a.business_id = p_business_id and a.order_id = p_order_id
          and a.status in ('creating', 'active', 'uncertain', 'review')
      ) then raise exception 'CASH_NOT_ALLOWED'; end if;

      insert into public.cash_entries (business_id, order_id, driver_id, amount_cents)
      values (p_business_id, p_order_id, p_actor_id, v_order.total_cents);
      update public.orders set payment_status = 'cash_recorded', version = version + 1
      where id = p_order_id returning * into v_order;
    else
      if v_order.payment_status not in ('codi_paid', 'cash_recorded') then
        raise exception 'PAYMENT_REQUIRED';
      end if;
      update public.orders set delivery_status = 'delivered', delivered_at = now(), version = version + 1
      where id = p_order_id returning * into v_order;
    end if;

    insert into public.audit_events (business_id, actor_id, action, entity_id)
    values (
      p_business_id, p_actor_id,
      case when p_action = 'record_cash' then 'cash.recorded' else 'delivery.confirmed' end,
      p_order_id
    );
  end if;

  return jsonb_build_object('paymentStatus', v_order.payment_status, 'deliveryStatus', v_order.delivery_status);
end;
$$;

create function public.rc_route_settlement_summary(p_business_id uuid, p_route_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with orders_on_route as (
    select id, customer_label, delivery_status, payment_status, total_cents
    from public.orders where business_id = p_business_id and route_id = p_route_id
  ), delivered as (
    select o.*,
      case o.payment_status
        when 'cash_recorded' then c.amount_cents
        when 'codi_paid' then (
          select sum(t.amount_cents)
          from public.payment_attempts a
          join public.payment_transactions t on t.attempt_id = a.id and t.business_id = a.business_id
          where a.business_id = p_business_id and a.order_id = o.id and t.status = 'applied'
        )
      end as confirmed_cents
    from orders_on_route o
    left join public.cash_entries c on c.order_id = o.id and c.business_id = p_business_id
    where o.delivery_status = 'delivered'
  ), confirmed as (
    select * from delivered where confirmed_cents = total_cents
  )
  select jsonb_build_object(
    'digitalCents', coalesce((select sum(confirmed_cents) from confirmed where payment_status = 'codi_paid'), 0),
    'expectedCashCents', coalesce((select sum(confirmed_cents) from confirmed where payment_status = 'cash_recorded'), 0),
    'orderCount', (select count(*) from orders_on_route),
    'pendingCount', (
      select count(*) from orders_on_route
      where delivery_status in ('assigned', 'in_transit')
         or payment_status in ('awaiting', 'review')
         or (delivery_status in ('failed', 'cancelled') and payment_status in ('codi_paid', 'cash_recorded'))
    ) + (select count(*) from delivered where confirmed_cents is distinct from total_cents),
    'openIncidents', (
      select count(*) from public.incidents i
      where i.business_id = p_business_id and i.status = 'open' and (
        exists (select 1 from orders_on_route o where o.id = i.order_id)
        or exists (
          select 1 from public.payment_attempts a
          join orders_on_route o on o.id = a.order_id
          where a.business_id = p_business_id and a.id = i.attempt_id
        )
      )
    ),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'customerLabel', customer_label, 'paymentStatus', payment_status, 'totalCents', confirmed_cents
      ) order by id) from confirmed
    ), '[]'::jsonb)
  );
$$;

create function public.rc_close_route(
  p_business_id uuid, p_actor_id uuid, p_route_id uuid, p_received_cash_cents bigint
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_route public.routes%rowtype;
  v_settlement public.settlements%rowtype;
  v_summary jsonb;
  v_expected bigint;
  v_digital bigint;
begin
  perform 1 from public.memberships
  where business_id = p_business_id and user_id = p_actor_id and active and role = 'admin'
  for share;
  if not found then raise exception 'ROUTE_FORBIDDEN'; end if;
  if p_received_cash_cents is null or p_received_cash_cents < 0 then
    raise exception 'INVALID_CASH';
  end if;

  select * into v_route from public.routes
  where id = p_route_id and business_id = p_business_id for update;
  if not found then raise exception 'ROUTE_NOT_FOUND'; end if;

  if v_route.status = 'closed' then
    select * into v_settlement from public.settlements
    where route_id = p_route_id and business_id = p_business_id;
    if found and v_settlement.received_cash_cents = p_received_cash_cents then
      return jsonb_build_object('closedAt', v_settlement.closed_at);
    end if;
    raise exception 'ROUTE_ALREADY_CLOSED';
  end if;
  if v_route.status not in ('active', 'closing') then raise exception 'ROUTE_NOT_OPEN'; end if;

  -- El webhook y la reserva de QR serializan sus cambios en la fila del pedido.
  perform 1 from public.orders
  where route_id = p_route_id and business_id = p_business_id order by id for update;
  v_summary := public.rc_route_settlement_summary(p_business_id, p_route_id);
  if (v_summary->>'openIncidents')::bigint > 0 then raise exception 'ROUTE_HAS_INCIDENTS'; end if;
  if (v_summary->>'orderCount')::bigint = 0 or (v_summary->>'pendingCount')::bigint > 0 then
    raise exception 'ROUTE_HAS_PENDING_ORDERS';
  end if;

  v_expected := (v_summary->>'expectedCashCents')::bigint;
  v_digital := (v_summary->>'digitalCents')::bigint;
  if p_received_cash_cents <> v_expected then raise exception 'CASH_DIFFERENCE'; end if;

  insert into public.settlements (
    business_id, route_id, expected_cash_cents, received_cash_cents, digital_cents, difference_cents, closed_by
  ) values (p_business_id, p_route_id, v_expected, p_received_cash_cents, v_digital, 0, p_actor_id)
  returning * into v_settlement;

  update public.routes set status = 'closed', closed_at = v_settlement.closed_at
  where id = p_route_id and business_id = p_business_id;

  insert into public.audit_events (business_id, actor_id, action, entity_id, details_minimal)
  values (p_business_id, p_actor_id, 'route.closed', p_route_id, jsonb_build_object('settlement_id', v_settlement.id));

  return jsonb_build_object('closedAt', v_settlement.closed_at);
end;
$$;

revoke all on function public.rc_driver_order_action(uuid, uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.rc_route_settlement_summary(uuid, uuid) from public, anon, authenticated;
revoke all on function public.rc_close_route(uuid, uuid, uuid, bigint) from public, anon, authenticated;
grant execute on function public.rc_driver_order_action(uuid, uuid, uuid, text) to service_role;
grant execute on function public.rc_route_settlement_summary(uuid, uuid) to service_role;
grant execute on function public.rc_close_route(uuid, uuid, uuid, bigint) to service_role;

-- Calificar las columnas que también son nombres de salida de esta RPC.
create or replace function public.rc_reserve_payment_attempt(
  p_business_id uuid,
  p_order_id uuid,
  p_actor_id uuid,
  p_client_request_id text
)
returns table (
  attempt_id uuid,
  order_id uuid,
  expected_cents bigint,
  status text,
  provider_qr_id text,
  qr_string text,
  expires_at timestamptz,
  reference text,
  reused boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_route public.routes%rowtype;
  v_existing public.payment_attempts%rowtype;
  v_active public.payment_attempts%rowtype;
  v_new public.payment_attempts%rowtype;
begin
  -- Bloquear pedido primero para serializar intentos concurrentes (P02)
  select * into v_order
  from public.orders
  where id = p_order_id and business_id = p_business_id
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND';
  end if;

  -- Verificar idempotencia por client_request_id
  select * into v_existing
  from public.payment_attempts
  where business_id = p_business_id
    and actor_id = p_actor_id
    and client_request_id = p_client_request_id;

  if found then
    return query select
      v_existing.id, v_existing.order_id, v_existing.expected_cents, v_existing.status,
      v_existing.provider_qr_id, v_existing.qr_string, v_existing.expires_at, v_existing.reference, true;
    return;
  end if;

  -- Si la ruta ya está cerrada, bloquear nuevos cobros
  if v_order.route_id is not null then
    select * into v_route from public.routes where id = v_order.route_id and business_id = p_business_id;
    if found and v_route.status in ('closing', 'closed') then
      raise exception 'ROUTE_CLOSED';
    end if;
  end if;

  -- Validar estado del pedido
  if v_order.delivery_status = 'cancelled' then
    raise exception 'ORDER_CANCELLED';
  end if;

  if v_order.payment_status in ('codi_paid', 'cash_recorded') then
    raise exception 'ORDER_ALREADY_PAID';
  end if;

  -- Si ya existe un intento activo o en creación, devolverlo o rechazar duplicado
  select * into v_active
  from public.payment_attempts a
  where a.order_id = p_order_id
    and a.business_id = p_business_id
    and a.status in ('creating', 'active')
  limit 1;

  if found then
    -- Si ya expiró localmente pero aún está 'active', marcarlo 'expired' solo si expiró;
    -- de lo contrario impedir nuevo QR mientras siga vigente.
    if v_active.status = 'active' and v_active.expires_at is not null and v_active.expires_at <= now() then
      update public.payment_attempts
      set status = 'expired', updated_at = now()
      where id = v_active.id;
    else
      return query select
        v_active.id, v_active.order_id, v_active.expected_cents, v_active.status,
        v_active.provider_qr_id, v_active.qr_string, v_active.expires_at, v_active.reference, true;
      return;
    end if;
  end if;

  -- Crear intento en estado 'creating' con precio derivado exclusivamente del servidor (P01)
  insert into public.payment_attempts (
    business_id, order_id, actor_id, client_request_id, expected_cents, status
  ) values (
    p_business_id, p_order_id, p_actor_id, p_client_request_id, v_order.total_cents, 'creating'
  )
  returning * into v_new;

  update public.orders
  set payment_status = 'awaiting', version = version + 1
  where id = p_order_id and business_id = p_business_id and payment_status = 'unpaid';

  insert into public.audit_events (business_id, actor_id, action, entity_id, details_minimal)
  values (p_business_id, p_actor_id, 'payment_attempt.reserved', v_new.id, jsonb_build_object('order_id', p_order_id, 'expected_cents', v_order.total_cents));

  return query select
    v_new.id, v_new.order_id, v_new.expected_cents, v_new.status,
    v_new.provider_qr_id, v_new.qr_string, v_new.expires_at, v_new.reference, false;
end;
$$;
