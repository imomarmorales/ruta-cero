-- Ejecutar después de las migraciones en una base de pruebas. El escenario se revierte.
begin;

do $$
declare
  biz uuid := gen_random_uuid();
  other_biz uuid := gen_random_uuid();
  admin_id uuid := gen_random_uuid();
  driver_id uuid := gen_random_uuid();
  other_driver uuid := gen_random_uuid();
  route_id uuid := gen_random_uuid();
  cash_order uuid := gen_random_uuid();
  codi_order uuid := gen_random_uuid();
  attempt_id uuid := gen_random_uuid();
  incident_id uuid := gen_random_uuid();
  summary jsonb;
  receipt jsonb;
begin
  if has_function_privilege('authenticated', 'public.rc_close_route(uuid,uuid,uuid,bigint)', 'execute')
    or has_function_privilege('anon', 'public.rc_driver_order_action(uuid,uuid,uuid,text)', 'execute')
    or has_function_privilege('anon', 'public.rc_apply_verified_payment(text,text,text,text,bigint,timestamptz,text)', 'execute')
    or has_function_privilege('authenticated', 'public.rc_apply_verified_payment(text,text,text,text,bigint,timestamptz,text)', 'execute')
    or has_function_privilege('authenticated', 'public.rc_attach_provider_qr(uuid,uuid,text,text,text,timestamptz,text,text)', 'execute')
    or has_function_privilege('anon', 'public.rc_reserve_payment_attempt(uuid,uuid,uuid,text)', 'execute')
    or to_regprocedure('public.rc_is_admin(uuid)') is not null
    or not has_function_privilege('service_role', 'public.rc_driver_order_action(uuid,uuid,uuid,text)', 'execute')
  then raise exception 'Permisos incorrectos'; end if;

  insert into public.businesses (id, name) values (biz, 'Prueba Ruta Cero'), (other_biz, 'Otro negocio');
  insert into public.memberships (user_id, business_id, role) values
    (admin_id, biz, 'admin'), (driver_id, biz, 'driver'), (other_driver, biz, 'driver'),
    (admin_id, other_biz, 'admin');
  insert into public.routes (id, business_id, driver_id, status) values (route_id, biz, driver_id, 'active');
  insert into public.orders (id, business_id, route_id, customer_label, address_label, total_cents)
  values (cash_order, biz, route_id, 'Tienda de prueba', 'Dirección ficticia', 8000),
    (codi_order, biz, route_id, 'Café de prueba', 'Dirección ficticia', 12000);

  set local role service_role;
  begin
    perform public.rc_driver_order_action(biz, other_driver, cash_order, 'deliver');
    raise exception 'Se permitió a otro repartidor';
  exception when raise_exception then if sqlerrm <> 'ORDER_NOT_FOUND' then raise; end if;
  end;
  begin
    perform public.rc_driver_order_action(biz, driver_id, cash_order, 'deliver');
    raise exception 'Se entregó sin pago';
  exception when raise_exception then if sqlerrm <> 'PAYMENT_REQUIRED' then raise; end if;
  end;
  begin
    perform public.rc_close_route(other_biz, admin_id, route_id, 0);
    raise exception 'Se cruzaron negocios';
  exception when raise_exception then if sqlerrm <> 'ROUTE_NOT_FOUND' then raise; end if;
  end;
  begin
    perform public.rc_close_route(biz, driver_id, route_id, 0);
    raise exception 'Se permitió cerrar al repartidor';
  exception when raise_exception then if sqlerrm <> 'ROUTE_FORBIDDEN' then raise; end if;
  end;
  begin
    perform public.rc_close_route(biz, admin_id, route_id, 0);
    raise exception 'Se cerró una ruta con pedidos pendientes';
  exception when raise_exception then if sqlerrm <> 'ROUTE_HAS_PENDING_ORDERS' then raise; end if;
  end;

  perform public.rc_driver_order_action(biz, driver_id, cash_order, 'record_cash');
  perform public.rc_driver_order_action(biz, driver_id, cash_order, 'record_cash');
  summary := public.rc_route_settlement_summary(biz, route_id);
  if (summary->>'expectedCashCents')::int <> 0 then raise exception 'Se conciliaron pedidos sin entregar'; end if;
  perform public.rc_driver_order_action(biz, driver_id, cash_order, 'deliver');
  perform public.rc_driver_order_action(biz, driver_id, cash_order, 'deliver');

  select a.attempt_id into attempt_id
  from public.rc_reserve_payment_attempt(biz, codi_order, driver_id, 'fixture-codi') a;
  perform public.rc_attach_provider_qr(biz, attempt_id, 'fixture-qr', null, '1001', now() + interval '10 minutes', null);
  begin
    perform public.rc_driver_order_action(biz, driver_id, codi_order, 'record_cash');
    raise exception 'Se aceptó efectivo con un QR activo';
  exception when raise_exception then if sqlerrm <> 'CASH_NOT_ALLOWED' then raise; end if;
  end;
  if (public.rc_apply_verified_payment('fixture-event', 'fixture-transaction', 'fixture-qr', null, 12000, now(), null)->>'outcome') <> 'applied'
  then raise exception 'Falló el fixture de pago'; end if;
  if (select delivery_status from public.orders where id = codi_order) is distinct from 'assigned'
  then raise exception 'El webhook marcó la entrega'; end if;
  perform public.rc_driver_order_action(biz, driver_id, codi_order, 'deliver');

  insert into public.incidents (id, business_id, attempt_id, code) values (incident_id, biz, attempt_id, 'fixture_issue');
  begin
    perform public.rc_close_route(biz, admin_id, route_id, 8000);
    raise exception 'Se cerró con una incidencia abierta';
  exception when raise_exception then if sqlerrm <> 'ROUTE_HAS_INCIDENTS' then raise; end if;
  end;
  reset role;
  update public.incidents set status = 'resolved' where id = incident_id;
  set local role service_role;

  begin
    perform public.rc_close_route(biz, admin_id, route_id, 7000);
    raise exception 'Se cerró con diferencia de efectivo';
  exception when raise_exception then if sqlerrm <> 'CASH_DIFFERENCE' then raise; end if;
  end;
  receipt := public.rc_close_route(biz, admin_id, route_id, 8000);
  if receipt is distinct from public.rc_close_route(biz, admin_id, route_id, 8000)
  then raise exception 'El recibo cambió con el reintento'; end if;
  if (public.rc_apply_verified_payment('fixture-late-event', 'fixture-late-transaction', 'fixture-qr', null, 12000, now(), null)->>'outcome') <> 'review'
  then raise exception 'El cobro posterior no quedó en revisión'; end if;
  reset role;
  if (select count(*) from public.audit_events e where e.business_id = biz and e.action in ('cash.recorded', 'delivery.confirmed', 'route.closed')) <> 4
  then raise exception 'Auditoría duplicada'; end if;
  if not exists (
    select 1 from public.settlements s join public.routes r on r.id = s.route_id
    where s.business_id = biz and r.status = 'closed' and r.closed_at = s.closed_at
      and s.digital_cents = 12000 and s.received_cash_cents = 8000 and s.difference_cents = 0
  ) then raise exception 'El cierre persistido no coincide'; end if;
end $$;

rollback;
