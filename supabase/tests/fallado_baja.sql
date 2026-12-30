-- Dar de baja lo que figura como no vendible, sin tocar el stock. Uso: sh supabase/tests/local.sh supabase/tests/fallado_baja.sql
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
create function pg_temp.pagar(p uuid) returns void language sql as $$ update pagos set estado='pagado', fecha_pago=current_date where pedido_id=p and estado='pendiente' $$;
create function pg_temp.recibir(p uuid, n numeric) returns void language plpgsql as $$
begin perform recibir_pedido(p, (select jsonb_build_object(id::text, n) from pedido_items where pedido_id=p)); end $$;
create function pg_temp.favor(pv uuid, t text default null) returns numeric language sql as
 $$ select coalesce(sum(disponible),0) from v_saldos_a_favor where proveedor_id=pv and (t is null or tipo=t) $$;
create function pg_temp.reclamo(p uuid, fallan numeric, devuelven numeric) returns uuid language plpgsql as $$
declare c uuid; n numeric;
begin
  perform enviar_a_control(p);
  select id, cantidad into c, n from controles_calidad where pedido_id=p;
  perform controlar_item(c, n - fallan, 'rotas');
  perform resolver_reclamo(c, 'reintegrado', '', 'devuelto', devuelven, current_date, 'Descuento en otra compra', 0, null);
  return c;
end $$;
do $$
declare p uuid; c uuid; prod uuid; s uuid; o uuid;
begin
  p := pg_temp.pedido(pg_temp.prov('f'),100,1000); perform pg_temp.recibir(p,100);
  perform enviar_a_control(p);
  select id, org_id into c, o from controles_calidad where pedido_id=p;
  perform controlar_item(c, 50, 'rotas');
  perform resolver_reclamo(c, 'repuesto', '', 'fallado', null, null, '', 0, null);
  select producto_id into prod from movimientos_stock limit 1;
  insert into r values ('B1','La baja pide una leyenda', pg_temp.falla(format('select salida_fallado(%L, %L, 30)', c, 'baja')) like '%leyenda%', null);
  insert into r values ('B2','Se da de baja con su leyenda', pg_temp.falla(format('select salida_fallado(%L, %L, 30, 0, null, %L)', c, 'baja', 'Ya estaban contadas en el stock')) is null, null);
  insert into r values ('B3','No suma ni resta stock', (select sum(cantidad)=50 from movimientos_stock where producto_id=prod), (select sum(cantidad)::text from movimientos_stock where producto_id=prod));
  insert into r values ('B4','Ya no se puede pasar a stock', pg_temp.falla(format('select salida_fallado(%L, %L, 1)', c, 'stock')) like 'Salida inválida%', null);
  -- Lo que quedó cargado como «Fue a stock» se puede deshacer y el stock vuelve.
  insert into movimientos_stock (org_id, producto_id, tipo, cantidad, costo_unitario) values (o, prod, 'ajuste', 20, 0);
  insert into reclamo_salidas (org_id, control_id, pedido_id, producto_id, tipo, cantidad, fecha) values (o, c, p, prod, 'stock', 20, current_date) returning id into s;
  perform borrar_salida_fallado(s);
  insert into r values ('B5','Borrar un «Fue a stock» viejo resta lo que había sumado', (select sum(cantidad)=50 from movimientos_stock where producto_id=prod), (select sum(cantidad)::text from movimientos_stock where producto_id=prod));
end $$;
select n, case when ok then 'ok' else 'FALLA' end, prueba, detalle from r order by n;
