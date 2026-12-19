-- Ejecutar sobre una base migrada. Los datos del escenario se revierten.
begin;
do $$
declare
  biz uuid := gen_random_uuid();
  foreign_biz uuid := gen_random_uuid();
  admin_id uuid := gen_random_uuid();
  driver_id uuid := gen_random_uuid();
  foreign_driver uuid := gen_random_uuid();
  product_a uuid := gen_random_uuid();
  product_b uuid := gen_random_uuid();
  foreign_product uuid := gen_random_uuid();
  route_a uuid := gen_random_uuid();
  route_b uuid := gen_random_uuid();
  order_id uuid := gen_random_uuid();
  lines jsonb;
begin
  if has_function_privilege('anon','public.rc_create_dispatch_order(uuid,uuid,uuid,text,text,uuid,jsonb)','execute')
    or has_function_privilege('authenticated','public.rc_assign_dispatch_order(uuid,uuid,uuid,uuid)','execute')
  then raise exception 'Una RPC de administración es accesible al cliente'; end if;

  insert into public.businesses (id,name) values (biz,'Fixture despacho'),(foreign_biz,'Fixture separado');
  insert into public.memberships (user_id,business_id,role) values
    (admin_id,biz,'admin'),(driver_id,biz,'driver'),(foreign_driver,foreign_biz,'driver');
  insert into public.products (id,business_id,name,unit_price_cents)
  values (foreign_product,foreign_biz,'Producto externo',5000);

  set local role service_role;
  begin
    perform public.rc_save_dispatch_product(biz,driver_id,product_a,'Agua',4000,true,true);
    raise exception 'El repartidor modificó el catálogo';
  exception when raise_exception then if sqlerrm <> 'DISPATCH_FORBIDDEN' then raise; end if;
  end;
  begin
    perform public.rc_create_dispatch_route(biz,admin_id,route_a,foreign_driver,current_date,'Ruta externa');
    raise exception 'La asignación cruzó negocios';
  exception when raise_exception then if sqlerrm <> 'DRIVER_UNAVAILABLE' then raise; end if;
  end;

  perform public.rc_save_dispatch_product(biz,admin_id,product_a,'Garrafón',4000,true,true);
  perform public.rc_save_dispatch_product(biz,admin_id,product_a,'Garrafón',4000,true,true);
  perform public.rc_save_dispatch_product(biz,admin_id,product_b,'Botella',1500,true,true);
  perform public.rc_create_dispatch_route(biz,admin_id,route_a,driver_id,current_date,'Ruta Norte');
  perform public.rc_create_dispatch_route(biz,admin_id,route_a,driver_id,current_date,'Ruta Norte');
  perform public.rc_create_dispatch_route(biz,admin_id,route_b,driver_id,current_date,'Ruta Sur');

  begin
    perform public.rc_create_dispatch_order(biz,admin_id,order_id,'Pedido','Dirección ficticia',null,
      jsonb_build_array(jsonb_build_object('productId',foreign_product,'quantity',1)));
    raise exception 'Se usó un producto de otro negocio';
  exception when raise_exception then if sqlerrm <> 'PRODUCT_UNAVAILABLE' then raise; end if;
  end;

  lines := jsonb_build_array(jsonb_build_object('productId',product_a,'quantity',2),
    jsonb_build_object('productId',product_b,'quantity',1));
  perform public.rc_create_dispatch_order(biz,admin_id,order_id,'La Esquina','Dirección ficticia',null,lines);
  perform public.rc_create_dispatch_order(biz,admin_id,order_id,'La Esquina','Dirección ficticia',null,lines);
  perform public.rc_save_dispatch_product(biz,admin_id,product_a,'Agua premium',6000,true,false);
  if (select o.total_cents from public.orders o where o.id=order_id) <> 9500
    or (select count(*) from public.order_items l where l.business_id=biz) <> 2
    or not exists (select 1 from public.order_items l where l.product_id=product_a
      and l.unit_price_cents=4000 and l.description_snapshot='Garrafón')
  then raise exception 'Las partidas duplicaron filas o perdieron la copia del precio y nombre'; end if;

  perform public.rc_assign_dispatch_order(biz,admin_id,order_id,route_a);
  perform public.rc_assign_dispatch_order(biz,admin_id,order_id,route_a);
  perform public.rc_assign_dispatch_order(biz,admin_id,order_id,route_b);
  perform public.rc_driver_order_action(biz,driver_id,order_id,'record_cash');
  begin
    perform public.rc_assign_dispatch_order(biz,admin_id,order_id,route_a);
    raise exception 'Se reasignó un pedido pagado';
  exception when raise_exception then if sqlerrm <> 'ORDER_NOT_ASSIGNABLE' then raise; end if;
  end;
  perform public.rc_driver_order_action(biz,driver_id,order_id,'deliver');
  perform public.rc_close_route(biz,admin_id,route_b,9500);

  reset role;
  if (select count(*) from public.audit_events a where a.business_id=biz and a.action='order.created') <> 1
    or (select count(*) from public.audit_events a where a.business_id=biz and a.action='order.assigned') <> 2
  then raise exception 'Se duplicó la auditoría del despacho'; end if;
end $$;
rollback;
