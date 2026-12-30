-- Saldo a favor unificado. Uso: sh supabase/tests/local.sh supabase/tests/saldo_favor.sql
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
declare pv uuid; s uuid; r uuid; a uuid; b uuid; ctl uuid; nc uuid; g numeric;
begin
  pv := pg_temp.prov('f');
  s := pg_temp.pedido(pv,10,1000); perform pg_temp.pagar(s); perform pg_temp.recibir(s,6);
  insert into r values ('F1','Pagado todo y llegó de menos: queda a favor', pg_temp.favor(pv,'sobrante')=4000, pg_temp.favor(pv)::text);
  r := pg_temp.pedido(pv,10,100); perform pg_temp.pagar(r); perform pg_temp.recibir(r,10); ctl := pg_temp.reclamo(r,2,200);
  insert into r values ('F2','El descuento de un reclamo es saldo a favor', pg_temp.favor(pv,'reclamo')=200, pg_temp.favor(pv)::text);
  a := pg_temp.pedido(pv,1,3000); b := pg_temp.pedido(pv,1,5000);
  g := aplicar_favor(pv, b);
  insert into r values ('F3','Se puede usar en un pedido puntual', pg_temp.deuda(b)=800 and pg_temp.deuda(a)=3000, format('a %s b %s', pg_temp.deuda(a), pg_temp.deuda(b)));
  g := aplicar_favor(pv);
  insert into r values ('F4','No se usa dos veces', g=0 and pg_temp.favor(pv)=0, format('%s y %s', g, pg_temp.favor(pv)));
  perform eliminar_pedido(s);
  insert into r values ('F5','Eliminar el pedido de origen: lo usado sigue pagado y el resto queda a favor', pg_temp.deuda(b)=800 and pg_temp.favor(pv,'sobrante')=6000, format('deuda %s favor %s', pg_temp.deuda(b), pg_temp.favor(pv,'sobrante')));
  update pedidos_compra set estado='anulado' where id=b;
  insert into r values ('F6','Anular el pedido que usó el saldo lo libera', pg_temp.favor(pv)=10200, pg_temp.favor(pv)::text);

  -- Nota de crédito por el mismo reclamo: cargada antes de usar el descuento.
  pv := pg_temp.prov('f2');
  r := pg_temp.pedido(pv,10,100); perform pg_temp.pagar(r); perform pg_temp.recibir(r,10); ctl := pg_temp.reclamo(r,2,200);
  a := pg_temp.pedido(pv,1,1000); nc := pg_temp.nc(pv,21,200);
  perform vincular_nota(nc,'reclamo',ctl);
  insert into r values ('F7','Nota y descuento del mismo reclamo cuentan una vez', pg_temp.deuda(a)=800 and pg_temp.favor(pv)=0, format('deuda %s favor %s', pg_temp.deuda(a), pg_temp.favor(pv)));
  delete from comprobantes where id=nc;
  insert into r values ('F8','Al borrar la nota vuelve el descuento', pg_temp.deuda(a)=1000 and pg_temp.favor(pv)=200, format('deuda %s favor %s', pg_temp.deuda(a), pg_temp.favor(pv)));
  -- Descuento ya usado y después llega la nota.
  g := aplicar_favor(pv); nc := pg_temp.nc(pv,22,200);
  perform vincular_nota(nc,'reclamo',ctl);
  insert into r values ('F9','Aunque ya se haya usado el descuento', pg_temp.deuda(a)=800 and pg_temp.favor(pv)=0, format('deuda %s favor %s', pg_temp.deuda(a), pg_temp.favor(pv)));
  -- Nota por lo que no llegó: el pedido ya se achicó, no puede descontar otra vez.
  pv := pg_temp.prov('f3');
  s := pg_temp.pedido(pv,10,100); perform pg_temp.recibir(s,6); nc := pg_temp.nc(pv,23,400);
  perform vincular_nota(nc,'faltante',s);
  insert into r values ('F10','Nota por faltante no descuenta dos veces', pg_temp.deuda(s)=600 and pg_temp.favor(pv)=0, format('deuda %s favor %s', pg_temp.deuda(s), pg_temp.favor(pv)));
  pv := pg_temp.prov('f4');
  s := pg_temp.pedido(pv,1,700); perform pg_temp.pagar(s); update pedidos_compra set estado='anulado' where id=s;
  insert into r values ('F11','Lo pagado en un pedido anulado queda a favor', pg_temp.favor(pv,'sobrante')=700, pg_temp.favor(pv)::text);
  pv := pg_temp.prov('f5');
  r := pg_temp.pedido(pv,10,100); perform pg_temp.pagar(r); perform pg_temp.recibir(r,10); ctl := pg_temp.reclamo(r,2,200);
  a := pg_temp.pedido(pv,1,500); perform aplicar_favor(pv);
  perform eliminar_pedido(r);
  insert into r values ('F12','Descuento usado y después se elimina su pedido: no se duplica', pg_temp.deuda(a)=300 and pg_temp.favor(pv)=800, format('deuda %s favor %s', pg_temp.deuda(a), pg_temp.favor(pv)));
  pv := pg_temp.prov('f6');
  r := pg_temp.pedido(pv,10,100); perform pg_temp.pagar(r); perform pg_temp.recibir(r,10); ctl := pg_temp.reclamo(r,2,200);
  a := pg_temp.pedido(pv,1,500); perform aplicar_favor(pv);
  delete from controles_calidad where id=ctl;
  insert into r values ('F13','Si el reclamo desaparece, la deuda vuelve', pg_temp.deuda(a)=500 and pg_temp.favor(pv)=0, format('deuda %s favor %s', pg_temp.deuda(a), pg_temp.favor(pv)));
end $$;
select n, case when ok then 'PASA' else 'NO PASA' end, prueba, detalle from r;
