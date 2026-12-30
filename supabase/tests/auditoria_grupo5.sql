-- Errores del quinto grupo de la auditoría. Uso: sh supabase/tests/local.sh supabase/tests/auditoria_grupo5.sql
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

create or replace function pg_temp.nc(pv uuid, n int, monto numeric) returns uuid language plpgsql as $$
declare c uuid;
begin
  perform guardar_comprobante(current_setting('t.org')::uuid, jsonb_build_object('proveedor_id',pv,'comprobante',jsonb_build_object('tipo','nota_credito','punto_venta',1,'numero',n,'fecha',current_date,'total',monto),'generar_deuda',false,'etiqueta','Nota de crédito 1-'||n,'items','[]'::jsonb));
  select id into c from comprobantes where proveedor_id=pv and numero=n; return c;
end $$;
do $$
declare pv uuid; a uuid; b uuid; c uuid; g numeric; t text; org uuid := current_setting('t.org')::uuid;
begin
  pv := pg_temp.prov('nc'); a := pg_temp.pedido(pv,1,3000); b := pg_temp.pedido(pv,1,4000);
  c := pg_temp.nc(pv, 1, 5000);
  select observaciones into t from pagos where pedido_id=b and estado='pagado';
  insert into r values ('NC1','La nota de crédito baja la deuda, primero la más vieja', pg_temp.deuda(a)=0 and pg_temp.deuda(b)=2000, format('%s y %s', pg_temp.deuda(a), pg_temp.deuda(b)));
  insert into r values ('NC2','La baja dice de qué comprobante es', t = 'Nota de crédito 1-1', coalesce(t,'nada'));
  delete from comprobantes where id=c;
  insert into r values ('NC3','Borrar la nota devuelve la deuda', pg_temp.deuda(a)=3000 and pg_temp.deuda(b)=4000, format('%s y %s', pg_temp.deuda(a), pg_temp.deuda(b)));
  c := pg_temp.nc(pv, 2, 10000);
  select coalesce(sum(monto),0) into g from pagos where nota_credito_id=c and estado='pagado';
  insert into r values ('NC4','Lo que sobra queda a favor', g=7000, 'aplicado '||g);
  a := pg_temp.pedido(pv,1,1000);
  perform aplicar_nota_credito(c);
  insert into r values ('NC5','El saldo se puede usar en una compra nueva', pg_temp.deuda(a)=0, pg_temp.deuda(a)::text);
  perform aplicar_nota_credito(c);
  select coalesce(sum(monto),0) into g from pagos where nota_credito_id=c and estado='pagado';
  insert into r values ('NC6','No se usa dos veces', g=8000, g::text);
  pv := pg_temp.prov('nc2');
  insert into pagos(org_id,proveedor_id,comprobante,monto,fecha_vencimiento) values (org,pv,'Gasto suelto',900,current_date);
  c := pg_temp.nc(pv, 3, 400);
  select coalesce(sum(monto),0) into g from pagos where proveedor_id=pv and estado='pendiente';
  insert into r values ('NC7','También baja una deuda sin pedido', g=500, g::text);
  delete from comprobantes where id=c;
  select coalesce(sum(monto),0) into g from pagos where proveedor_id=pv and estado='pendiente';
  insert into r values ('NC8','Y al borrarla vuelve', g=900, g::text);
end $$;
select n, case when ok then 'PASA' else 'NO PASA' end, prueba, detalle from r;
