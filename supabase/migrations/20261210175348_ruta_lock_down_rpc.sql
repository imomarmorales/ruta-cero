-- Supabase puede conceder EXECUTE explícito a anon y authenticated por defecto.
-- Mantener los pagos accesibles solo para el backend que verifica la firma.
revoke execute on function public.rc_reserve_payment_attempt(uuid, uuid, uuid, text) from public, anon, authenticated;
revoke execute on function public.rc_attach_provider_qr(uuid, uuid, text, text, text, timestamptz, text, text) from public, anon, authenticated;
revoke execute on function public.rc_apply_verified_payment(text, text, text, text, bigint, timestamptz, text) from public, anon, authenticated;

grant select, insert, update on public.payment_attempts, public.webhook_events to service_role;
grant select, insert on public.payment_transactions to service_role;
grant insert on public.incidents to service_role;

alter function public.rc_reserve_payment_attempt(uuid, uuid, uuid, text) security invoker;
alter function public.rc_attach_provider_qr(uuid, uuid, text, text, text, timestamptz, text, text) security invoker;
alter function public.rc_apply_verified_payment(text, text, text, text, bigint, timestamptz, text) security invoker;

-- Las políticas existentes conservan su referencia a las funciones por OID.
create schema ruta_private;
revoke all on schema ruta_private from public, anon, authenticated;
grant usage on schema ruta_private to authenticated;

alter function public.rc_is_member(uuid) set schema ruta_private;
alter function public.rc_is_admin(uuid) set schema ruta_private;
alter function public.rc_is_route_driver(uuid, uuid) set schema ruta_private;

alter function ruta_private.rc_is_member(uuid) set search_path = '';
alter function ruta_private.rc_is_admin(uuid) set search_path = '';
alter function ruta_private.rc_is_route_driver(uuid, uuid) set search_path = '';

revoke execute on function ruta_private.rc_is_member(uuid) from public, anon;
revoke execute on function ruta_private.rc_is_admin(uuid) from public, anon;
revoke execute on function ruta_private.rc_is_route_driver(uuid, uuid) from public, anon;
