-- Errores del cuarto grupo de la auditoría. Uso: sh supabase/tests/local.sh supabase/tests/auditoria_grupo4.sql
\set ON_ERROR_STOP 1
create table public.r(n text, prueba text, ok boolean, detalle text);
insert into auth.users(id,email) values ('00000000-0000-0000-0000-00000000000a','a@test');
select set_config('app.uid','00000000-0000-0000-0000-00000000000a', false);
select crear_organizacion('T') as org \gset
select set_config('t.org', :'org', false);
create function pg_temp.prov(nombre text, usd boolean default false) returns uuid language sql as
 $$ insert into proveedores(org_id,nombre,cotiza_usd,condicion_iva) values (current_setting('t.org')::uuid, nombre, usd, 'responsable_inscripto') returning id $$;
create function pg_temp.pedido(prov uuid, cant numeric, precio numeric, envio numeric default 0, estado text default 'confirmado', extra jsonb default '{}') returns uuid language plpgsql as $$
declare v uuid;
begin
  v := guardar_pedido(null, jsonb_build_object('org_id', current_setting('t.org'), 'proveedor_id', prov, 'fecha', current_date - 5, 'envio_proveedor', envio,
       'condicion_iva','responsable_inscripto', 'items', jsonb_build_array(jsonb_build_object('descripcion','Chaira','cantidad',cant,'precio_unitario',precio,'iva_alicuota',21,'iva_recuperable',true) || coalesce(extra->'item','{}'))) || (extra - 'item'));
  if estado <> 'borrador' then update pedidos_compra set estado='confirmado' where id=v; end if;
  return v;
end $$;
create function pg_temp.pagado(p uuid) returns numeric language sql as $$ select coalesce(sum(monto),0) from pagos where pedido_id=p and estado='pagado' $$;
create function pg_temp.deuda(p uuid) returns numeric language sql as $$ select coalesce(sum(monto),0) from pagos where pedido_id=p and estado='pendiente' $$;
create function pg_temp.stock(p uuid) returns numeric language sql as $$ select coalesce(sum(m.cantidad),0) from movimientos_stock m join pedido_items i on i.id=m.pedido_item_id where i.pedido_id=p $$;
create function pg_temp.falla(q text) returns text language plpgsql as $$ begin execute q; return null; exception when others then return sqlerrm; end $$;

do $$
declare pv uuid; p uuid; e text; x record;
begin
  pv := pg_temp.prov('proc'); p := pg_temp.pedido(pv,1,1000,0,'borrador');
  select estado into x from pedidos_compra where id=p;
  insert into r values ('PROC1','Un pedido «En proceso» ya es deuda', x.estado='confirmado' and pg_temp.deuda(p)=1000, format('%s, deuda %s', x.estado, pg_temp.deuda(p)));
  perform registrar_pago_pedido(p, 400, 'parcial');
  insert into r values ('PROC2','Lo que se paga se descuenta del pendiente', pg_temp.deuda(p)=600, pg_temp.deuda(p)::text);
  perform recibir_pedido(p);
  e := pg_temp.falla(format('update pedidos_compra set fecha_recepcion = fecha - 2 where id=%L', p));
  insert into r values ('REC1','Recibir antes del pedido exige justificación', e like '%justific%', coalesce(e,'se aceptó'));
  e := pg_temp.falla(format($q$update pedidos_compra set fecha_recepcion = fecha - 2, correccion='llegó antes, se cargó tarde el pedido', correcciones=correcciones+1 where id=%L$q$, p));
  insert into r values ('REC2','Con la justificación se guarda', e is null, coalesce(e,'ok'));
end $$;
select n, case when ok then 'PASA' else 'NO PASA' end, prueba, detalle from r;
