-- Definido con el contador el 30/12/2026.

-- 1. Un pedido «En proceso» ya está confirmado puertas adentro: es deuda desde que se crea y lo pagado se descuenta.
--    No había forma en pantalla de confirmarlo: quedaba en borrador hasta el despacho, sin figurar en Pagos ni en Cuentas.
create or replace function public.pedido_nace_confirmado() returns trigger language plpgsql set search_path = public as $$
begin
  new.estado := 'confirmado';
  return new;
end $$;
drop trigger if exists pedido_nace_confirmado on public.pedidos_compra;
create trigger pedido_nace_confirmado before insert on public.pedidos_compra
  for each row when (new.estado = 'borrador') execute function public.pedido_nace_confirmado();
update public.pedidos_compra set estado = 'confirmado' where estado = 'borrador';

-- 2. Una recepción anterior al pedido se admite, pero con la justificación escrita (queda para auditar).
create or replace function public.recepcion_justificada() returns trigger language plpgsql set search_path = public as $$
begin
  if new.correcciones <= old.correcciones or length(trim(coalesce(new.correccion, ''))) < 5 then
    raise exception 'La llegada es anterior al pedido: escribí la justificación.';
  end if;
  return new;
end $$;
drop trigger if exists recepcion_justificada on public.pedidos_compra;
create trigger recepcion_justificada before update on public.pedidos_compra
  for each row when (new.fecha_recepcion < new.fecha and new.fecha_recepcion <> current_date
                     and new.fecha_recepcion is distinct from old.fecha_recepcion)
  execute function public.recepcion_justificada();
revoke all on function public.pedido_nace_confirmado(), public.recepcion_justificada() from public, anon, authenticated;
