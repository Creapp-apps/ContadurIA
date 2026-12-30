-- «Papelito mata manual». Base descartable con lo mínimo; nunca contra la base real.
-- Uso: psql -v ON_ERROR_STOP=1 -v migracion=supabase/migrations/20261231000000_despacho_comprobante.sql -f supabase/tests/despacho_comprobante.sql
create table public.organizations (id int primary key);
create table public.proveedor_documentos (id uuid primary key);
create table public.pedidos_compra (id int primary key, org_id int, estado text, fecha date, fecha_despacho date, fecha_recepcion date,
  envio_proveedor numeric default 0, correccion text, correcciones int default 0, updated_at timestamptz);
\i :migracion
create trigger bloquear_recibido before update or delete on public.pedidos_compra for each row execute function public.trg_bloquear_recibido();
insert into public.organizations values (1);
insert into public.proveedor_documentos values ('00000000-0000-0000-0000-000000000001');
insert into public.pedidos_compra (id, org_id, estado, fecha) values (1,1,'confirmado','2026-12-20'), (2,1,'recibido','2026-12-20');

create function pg_temp.ver(n int, esperado date, caso text) returns void language plpgsql as $$
declare f date;
begin
  select fecha_despacho into f from public.pedidos_compra where id = n;
  if f is distinct from esperado then raise exception 'FALLA %: fecha_despacho=%', caso, f; end if;
  raise notice 'ok  %', caso;
end $$;
create function pg_temp.falla(consulta text, caso text) returns void language plpgsql as $$
begin
  begin execute consulta; exception when others then raise notice 'ok  %', caso; return; end;
  raise exception 'FALLA %: se aceptó', caso;
end $$;

update public.pedidos_compra set despacho_doc_id = '00000000-0000-0000-0000-000000000001', despacho_comprobante = '{"fecha":"2026-12-22"}' where id = 1;
select pg_temp.ver(1, null, 'en proceso el papel queda guardado y todavía no hay despacho');
update public.pedidos_compra set estado = 'en_camino', fecha_despacho = '2026-12-28' where id = 1;
select pg_temp.ver(1, '2026-12-22', 'al despachar manda la fecha del papel, no la tipeada');
update public.pedidos_compra set fecha_despacho = '2026-12-29' where id = 1;
select pg_temp.ver(1, '2026-12-22', 'no se puede pisar a mano');
update public.pedidos_compra set estado = 'confirmado', fecha_despacho = null where id = 1;
select pg_temp.ver(1, null, 'volver atrás sigue funcionando');
select pg_temp.falla($q$update public.pedidos_compra set despacho_comprobante = '{"fecha":"2026-12-19"}' where id = 1$q$, 'un papel anterior al pedido no se acepta');
update public.pedidos_compra set despacho_doc_id = null, despacho_comprobante = null, estado = 'en_camino', fecha_despacho = '2026-12-28' where id = 1;
select pg_temp.ver(1, '2026-12-28', 'sin papel vale lo manual');
update public.pedidos_compra set despacho_doc_id = '00000000-0000-0000-0000-000000000001', despacho_comprobante = '{"fecha":"2026-12-23"}' where id = 2;
select pg_temp.ver(2, '2026-12-23', 'en un pedido ya recibido se puede sumar el papel');
select pg_temp.falla($q$update public.pedidos_compra set envio_proveedor = 5 where id = 2$q$, 'un recibido sigue bloqueado para lo demás');
select pg_temp.falla($q$delete from public.proveedor_documentos$q$, 'el archivo que respalda un despacho no se puede borrar');
