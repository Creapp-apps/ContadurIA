-- Errores del primer grupo de la auditoría. Uso: sh supabase/tests/local.sh supabase/tests/auditoria_grupo1.sql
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
declare pv uuid; p uuid; it uuid; a numeric; e text; pr uuid; n int; org uuid := current_setting('t.org')::uuid; comp jsonb;
begin
  -- IVA del mes: sobre lo que llegó
  pv := pg_temp.prov('iva');
  p := pg_temp.pedido(pv,10,121); select id into it from pedido_items where pedido_id=p; perform recibir_pedido(p, jsonb_build_object(it::text,5));
  select sum(monto) into a from v_impuestos_mensual where org_id=org and tipo='iva';
  insert into r values ('IVA','El IVA del mes es el de lo recibido (105)', round(a,2)=105, round(a,2)::text);
  -- Deuda duplicada
  pv := pg_temp.prov('dup'); p := pg_temp.pedido(pv,1,1000);
  comp := jsonb_build_object('proveedor_id',pv,'comprobante',jsonb_build_object('tipo','factura_a','punto_venta',1,'numero',1,'fecha',current_date,'total',1000),'generar_deuda',true,'etiqueta','Factura A 1-1','items','[]'::jsonb);
  e := pg_temp.falla(format('select guardar_comprobante(%L, %L)', org, comp));
  insert into r values ('DUP1','Con un pedido impago, la factura no suma deuda sola', e is not null and pg_temp.deuda(p)=1000 and (select count(*) from comprobantes where proveedor_id=pv)=0, coalesce(e,'se aceptó'));
  e := pg_temp.falla(format('select guardar_comprobante(%L, %L)', org, comp || '{"otra_compra":true}'));
  select sum(monto) into a from pagos where proveedor_id=pv and estado='pendiente';
  insert into r values ('DUP2','Si es otra compra y se confirma, se suma', e is null and a=2000, coalesce(e, a::text));
  pv := pg_temp.prov('sinpedido'); comp := jsonb_set(comp,'{proveedor_id}',to_jsonb(pv));
  e := pg_temp.falla(format('select guardar_comprobante(%L, %L)', org, comp));
  insert into r values ('DUP3','Sin pedidos impagos funciona como siempre', e is null, coalesce(e,'ok'));
  -- Stock negativo
  insert into productos(org_id,sku,nombre) values (org,'S1','Insumo') returning id into pr;
  insert into movimientos_stock(org_id,producto_id,tipo,cantidad) values (org,pr,'ajuste',5);
  e := pg_temp.falla(format($q$insert into movimientos_stock(org_id,producto_id,tipo,cantidad) values (%L,%L,'ajuste',-100)$q$, org, pr));
  insert into r values ('STK1','Un ajuste no deja stock negativo', e is not null, coalesce(e,'se aceptó'));
  e := pg_temp.falla(format($q$insert into movimientos_stock(org_id,producto_id,tipo,cantidad) values (%L,%L,'ajuste',-5)$q$, org, pr));
  insert into r values ('STK2','Se puede dejar en cero', e is null, coalesce(e,'ok'));
end $$;
\connect
insert into r values ('TZ','La fecha del sistema es la de Argentina', current_setting('TimeZone')='America/Argentina/Buenos_Aires', current_setting('TimeZone'));
select n, case when ok then 'PASA' else 'NO PASA' end, prueba, detalle from r;
