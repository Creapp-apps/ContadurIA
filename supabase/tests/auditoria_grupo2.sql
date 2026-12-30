-- Errores del segundo grupo de la auditoría. Uso: sh supabase/tests/local.sh supabase/tests/auditoria_grupo2.sql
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
declare pv uuid; pv2 uuid; p uuid; e record; a numeric; n int; t text; org uuid := current_setting('t.org')::uuid; comp uuid;
begin
  -- Borrar un pedido corregido inserta varios ajustes juntos: cuenta el total, no cada renglón
  insert into productos(org_id,sku,nombre) values (org,'S2','Insumo 2') returning id into pv;
  insert into movimientos_stock(org_id,producto_id,tipo,cantidad) values (org,pv,'ajuste',7);
  t := pg_temp.falla(format($q$insert into movimientos_stock(org_id,producto_id,tipo,cantidad) values (%1$L,%2$L,'ajuste',-10),(%1$L,%2$L,'ajuste',3)$q$, org, pv));
  insert into r values ('STK3','Varios ajustes juntos se miran por el total', t is null, coalesce(t,'ok'));
  -- Flete cargado después de pagar en US$
  pv := pg_temp.prov('usd', true);
  p := pg_temp.pedido(pv,1,100000,0,'confirmado','{"moneda":"USD","cotizacion":1000,"item":{"precio_usd":100}}');
  perform registrar_pago_pedido(p, 100000, 'total', 1000);
  update pedidos_compra set envio_proveedor=10000 where id=p; perform recalcular_pedido(p); perform sincronizar_saldo(p);
  select * into e from estado_usd(p);
  insert into r values ('USD1','El flete posterior se debe en pesos y no reabre los US$', e.saldo_usd=0 and e.resto_ars=10000 and pg_temp.deuda(p)=10000, format('US$%s, $%s, deuda %s',round(e.saldo_usd,2),e.resto_ars,pg_temp.deuda(p)));
  p := pg_temp.pedido(pv,1,100000,10000,'confirmado','{"moneda":"USD","cotizacion":1000,"item":{"precio_usd":100}}');
  perform registrar_pago_pedido(p, 60000, 'parcial', 1000);
  select * into e from estado_usd(p);
  insert into r values ('USD2','Con el flete ya cargado, el pago lo sigue cubriendo primero', round(e.saldo_usd,2)=50 and e.resto_ars=0, format('US$%s, $%s',round(e.saldo_usd,2),e.resto_ars));
  update pedidos_compra set envio_proveedor=0 where id=p; perform recalcular_pedido(p); perform sincronizar_saldo(p);
  select * into e from estado_usd(p);
  insert into r values ('USD3','Si se saca el flete, esa plata pasa a mercadería', round(e.saldo_usd,2)=40 and e.resto_ars=0, format('US$%s, $%s',round(e.saldo_usd,2),e.resto_ars));
  -- Borrar comprobante
  pv := pg_temp.prov('comp');
  perform guardar_comprobante(org, jsonb_build_object('proveedor_id',pv,'comprobante',jsonb_build_object('tipo','factura_a','punto_venta',1,'numero',7,'fecha',current_date,'total',500),'generar_deuda',true,'etiqueta','F 7','items','[]'::jsonb));
  delete from comprobantes where proveedor_id=pv;
  select coalesce(sum(monto),0) into a from pagos where proveedor_id=pv and estado='pendiente';
  insert into r values ('COMP','Borrar un comprobante saca su deuda impaga', a=0, a::text);
  -- Cambio de proveedor con pagos
  pv := pg_temp.prov('uno'); pv2 := pg_temp.prov('dos'); p := pg_temp.pedido(pv,10,100);
  perform registrar_pago_pedido(p, 300, 'seña');
  update pedidos_compra set proveedor_id=pv2 where id=p;
  select count(*) into n from pagos where pedido_id=p and proveedor_id<>pv2;
  insert into r values ('PROV','Cambiar de proveedor lleva los pagos', n=0, n||' pagos en el anterior');
  -- Sin factura válida no hay crédito
  pv := pg_temp.prov('x'); update proveedores set emite='factura_x' where id=pv;
  p := pg_temp.pedido(pv,1,121);
  select bool_or(iva_recuperable), max(costo_neto_unitario) into t, a from pedido_items where pedido_id=p;
  insert into r values ('CRED','Factura X no genera crédito fiscal', t='false' and a=121, format('recuperable %s, costo %s',t,round(a,2)));
  insert into r values ('API','La puerta que salteaba el control está cerrada', not has_function_privilege('authenticated','public.enviar_a_stock(uuid)','execute'), '');
end $$;
select n, case when ok then 'PASA' else 'NO PASA' end, prueba, detalle from r;
