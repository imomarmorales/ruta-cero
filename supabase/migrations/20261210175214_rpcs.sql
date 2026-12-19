-- Ruta Cero | Migración 0002: RPCs transaccionales (solo service_role)
-- Todas las funciones fijan search_path = public y validan pertenencia/estado en servidor.

-- 1. Reservar intento de cobro CoDi (idempotente por client_request_id, máximo un intento activo por pedido)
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
  from public.payment_attempts
  where order_id = p_order_id
    and business_id = p_business_id
    and status in ('creating', 'active')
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

-- 2. Asociar QR real de Pey al intento reservado (o marcar 'uncertain' si hubo timeout/5xx)
create or replace function public.rc_attach_provider_qr(
  p_business_id uuid,
  p_attempt_id uuid,
  p_provider_qr_id text,
  p_provider_key_id text,
  p_reference text,
  p_expires_at timestamptz,
  p_qr_string text,
  p_status text default 'active'
)
returns public.payment_attempts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_attempt public.payment_attempts%rowtype;
begin
  if p_status not in ('active', 'uncertain', 'expired') then
    raise exception 'INVALID_ATTEMPT_STATUS';
  end if;

  update public.payment_attempts
  set
    provider_qr_id = coalesce(p_provider_qr_id, provider_qr_id),
    provider_key_id = coalesce(p_provider_key_id, provider_key_id),
    reference = coalesce(p_reference, reference),
    expires_at = coalesce(p_expires_at, expires_at),
    qr_string = coalesce(p_qr_string, qr_string),
    status = case when status = 'confirmed' then 'confirmed' else p_status end,
    updated_at = now()
  where id = p_attempt_id and business_id = p_business_id
  returning * into v_attempt;

  if not found then
    raise exception 'ATTEMPT_NOT_FOUND';
  end if;

  return v_attempt;
end;
$$;

-- 3. Aplicar pago verificado por webhook firmado (atómico, idempotente, con inbox para eventos tempranos)
create or replace function public.rc_apply_verified_payment(
  p_event_id text,
  p_provider_transaction_id text,
  p_provider_qr_id text,
  p_provider_key_id text,
  p_amount_cents bigint,
  p_paid_at timestamptz,
  p_expected_api_key_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing_event public.webhook_events%rowtype;
  v_attempt public.payment_attempts%rowtype;
  v_order public.orders%rowtype;
  v_route public.routes%rowtype;
  v_reason text := null;
begin
  -- Paso 1: Deduplicar por event_id (P07)
  select * into v_existing_event
  from public.webhook_events
  where event_id = p_event_id;

  if found and v_existing_event.processing_status <> 'inbox_unmatched' then
    return jsonb_build_object('outcome', 'duplicate_event', 'status', v_existing_event.processing_status);
  end if;

  -- Paso 2: Deduplicar por provider_transaction_id (P07: nuevo event_id mismo transactionId)
  if exists (
    select 1 from public.payment_transactions where provider_transaction_id = p_provider_transaction_id
  ) then
    insert into public.webhook_events (
      event_id, provider_transaction_id, provider_qr_id, amount_cents, provider_key_id, paid_at, processing_status
    ) values (
      p_event_id, p_provider_transaction_id, p_provider_qr_id, p_amount_cents, p_provider_key_id, p_paid_at, 'duplicate_transaction'
    ) on conflict (event_id) do update set processing_status = 'duplicate_transaction';

    return jsonb_build_object('outcome', 'duplicate_transaction');
  end if;

  -- Paso 3: Buscar intento por provider_qr_id con bloqueo
  select * into v_attempt
  from public.payment_attempts
  where provider_qr_id = p_provider_qr_id
  for update;

  -- P10: Evento llegó antes de persistir IDC -> guardar en inbox durable
  if not found then
    insert into public.webhook_events (
      event_id, provider_transaction_id, provider_qr_id, amount_cents, provider_key_id, paid_at, processing_status
    ) values (
      p_event_id, p_provider_transaction_id, p_provider_qr_id, p_amount_cents, p_provider_key_id, p_paid_at, 'inbox_unmatched'
    ) on conflict (event_id) do nothing;

    return jsonb_build_object('outcome', 'inbox_unmatched');
  end if;

  -- Bloquear pedido asociado
  select * into v_order
  from public.orders
  where id = v_attempt.order_id and business_id = v_attempt.business_id
  for update;

  if v_order.route_id is not null then
    select * into v_route
    from public.routes
    where id = v_order.route_id and business_id = v_attempt.business_id;
  end if;

  -- Validaciones de seguridad e integridad (P08, P09)
  if p_expected_api_key_id is not null and p_expected_api_key_id <> '' and p_provider_key_id is distinct from p_expected_api_key_id then
    v_reason := 'api_key_mismatch';
  elsif v_attempt.status = 'confirmed' or v_order.payment_status = 'codi_paid' then
    -- P08: Segundo transactionId distinto para mismo QR -> sobrepago
    v_reason := 'overpayment_second_tx';
  elsif p_amount_cents <> v_attempt.expected_cents then
    v_reason := 'amount_mismatch';
  elsif v_order.delivery_status = 'cancelled' then
    v_reason := 'order_cancelled';
  elsif v_route.id is not null and v_route.status = 'closed' then
    v_reason := 'route_already_closed';
  elsif v_attempt.status = 'expired' or (v_attempt.expires_at is not null and p_paid_at > v_attempt.expires_at) then
    v_reason := 'late_payment';
  elsif v_order.payment_status = 'cash_recorded' then
    v_reason := 'cash_already_recorded';
  end if;

  if v_reason is not null then
    insert into public.payment_transactions (
      business_id, attempt_id, provider_transaction_id, amount_cents, paid_at, status, reason
    ) values (
      v_attempt.business_id, v_attempt.id, p_provider_transaction_id, p_amount_cents, p_paid_at, 'review', v_reason
    );

    insert into public.incidents (business_id, order_id, attempt_id, code, status)
    values (v_attempt.business_id, v_order.id, v_attempt.id, v_reason, 'open');

    -- No retroceder un pedido ya confirmado
    if v_order.payment_status not in ('codi_paid', 'cash_recorded') then
      update public.orders set payment_status = 'review', version = version + 1 where id = v_order.id;
    end if;

    insert into public.webhook_events (
      event_id, provider_transaction_id, provider_qr_id, amount_cents, provider_key_id, paid_at, processing_status
    ) values (
      p_event_id, p_provider_transaction_id, p_provider_qr_id, p_amount_cents, p_provider_key_id, p_paid_at, 'review'
    ) on conflict (event_id) do update set processing_status = 'review';

    insert into public.audit_events (business_id, actor_id, action, entity_id, details_minimal)
    values (v_attempt.business_id, null, 'payment.review_flagged', v_attempt.id, jsonb_build_object('reason', v_reason, 'order_id', v_order.id));

    return jsonb_build_object('outcome', 'review', 'reason', v_reason, 'attempt_id', v_attempt.id);
  end if;

  -- Primer pago válido: aplicar atómicamente (P06). NO marcar entregado.
  insert into public.payment_transactions (
    business_id, attempt_id, provider_transaction_id, amount_cents, paid_at, status
  ) values (
    v_attempt.business_id, v_attempt.id, p_provider_transaction_id, p_amount_cents, p_paid_at, 'applied'
  );

  update public.payment_attempts
  set status = 'confirmed', updated_at = now()
  where id = v_attempt.id;

  update public.orders
  set payment_status = 'codi_paid', version = version + 1
  where id = v_order.id;

  insert into public.webhook_events (
    event_id, provider_transaction_id, provider_qr_id, amount_cents, provider_key_id, paid_at, processing_status
  ) values (
    p_event_id, p_provider_transaction_id, p_provider_qr_id, p_amount_cents, p_provider_key_id, p_paid_at, 'applied'
  ) on conflict (event_id) do update set processing_status = 'applied';

  insert into public.audit_events (business_id, actor_id, action, entity_id, details_minimal)
  values (v_attempt.business_id, null, 'payment.confirmed', v_attempt.id, jsonb_build_object('order_id', v_order.id, 'amount_cents', p_amount_cents));

  return jsonb_build_object(
    'outcome', 'applied',
    'attempt_id', v_attempt.id,
    'order_id', v_order.id,
    'amount_cents', p_amount_cents
  );
end;
$$;

-- Revocar de PUBLIC y restringir exclusivamente a service_role
revoke all on function public.rc_reserve_payment_attempt(uuid, uuid, uuid, text) from public;
revoke all on function public.rc_attach_provider_qr(uuid, uuid, text, text, text, timestamptz, text, text) from public;
revoke all on function public.rc_apply_verified_payment(text, text, text, text, bigint, timestamptz, text) from public;

grant execute on function public.rc_reserve_payment_attempt(uuid, uuid, uuid, text) to service_role;
grant execute on function public.rc_attach_provider_qr(uuid, uuid, text, text, text, timestamptz, text, text) to service_role;
grant execute on function public.rc_apply_verified_payment(text, text, text, text, bigint, timestamptz, text) to service_role;
