-- El despacho nunca anterior al pedido. Base descartable; nunca contra la base real.
-- Uso: psql -v ON_ERROR_STOP=1 -v migracion=supabase/migrations/20261231000100_despacho_no_antes.sql -f supabase/tests/despacho_no_antes.sql
create table public.pedidos_compra (id int primary key, fecha date, fecha_despacho date, envio int default 0);
-- Dato viejo ya mal cargado (como el #00009): no tiene que trabar otras operaciones.
insert into public.pedidos_compra values (9, '2026-12-30', '2026-12-22');
\i :migracion
create function pg_temp.falla(consulta text, caso text) returns void language plpgsql as $$
begin
  begin execute consulta; exception when others then raise notice 'ok  %', caso; return; end;
  raise exception 'FALLA %: se aceptó', caso;
end $$;
insert into public.pedidos_compra values (1, '2026-12-30', null);
select pg_temp.falla($q$update public.pedidos_compra set fecha_despacho = '2026-12-29' where id = 1$q$, 'despacho anterior al pedido');
select pg_temp.falla($q$insert into public.pedidos_compra values (2, '2026-12-30', '2026-12-22')$q$, 'alta con despacho anterior');
update public.pedidos_compra set fecha_despacho = '2026-12-30' where id = 1;
select pg_temp.falla($q$update public.pedidos_compra set fecha = '2026-12-31' where id = 1$q$, 'correr el pedido después del despacho');
update public.pedidos_compra set envio = 5 where id = 9;
update public.pedidos_compra set fecha_despacho = null where id = 9;
update public.pedidos_compra set fecha_despacho = '2026-12-31' where id = 9;
do $$ begin raise notice 'ok  mismo día y posterior se aceptan; el dato viejo se puede operar y corregir'; end $$;
