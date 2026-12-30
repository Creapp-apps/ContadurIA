-- Errores del tercer grupo de la auditoría. Uso: sh supabase/tests/local.sh supabase/tests/auditoria_grupo3.sql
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
declare pv uuid; p uuid; it uuid; c uuid; x record; e text; pr uuid; org uuid := current_setting('t.org')::uuid;
  stock constant text := 'select coalesce(sum(cantidad),0) from movimientos_stock where pedido_item_id=$1';
  s numeric;
begin
  pv := pg_temp.prov('rep'); p := pg_temp.pedido(pv,10,1000); select id into it from pedido_items where pedido_id=p;
  perform recibir_pedido(p); perform registrar_pago_pedido(p, 10000, 'total'); perform enviar_a_control(p);
  select id into c from controles_calidad where pedido_id=p; perform controlar_item(c, 7, 'rotas');
  perform resolver_reclamo(c,'repuesto','', 'fallado', null, null, '', 0, 3);
  execute stock into s using it; select * into x from controles_calidad where id=c;
  insert into r values ('REP1','Lo repuesto espera control, no entra al stock', s=7 and x.reposicion_por_revisar=3 and x.reclamo='abierto' and x.repuestas=0, format('stock %s, por revisar %s, %s',s,x.reposicion_por_revisar,x.reclamo));
  e := pg_temp.falla(format($q$select resolver_reclamo(%L,'perdida','','devuelto')$q$, c));
  insert into r values ('REP2','No se cierra con unidades sin controlar', e like '%control%', coalesce(e,'se aceptó'));
  e := pg_temp.falla(format($q$select resolver_reclamo(%L,'repuesto','','fallado',null,null,'',0,1)$q$, c));
  insert into r values ('REP3','No se repone dos veces lo mismo', e is not null, coalesce(e,'se aceptó'));
  e := pg_temp.falla(format($q$select controlar_reposicion(%L, 2, '')$q$, c));
  insert into r values ('REP4','Una repuesta fallada pide el detalle', e like '%falladas%', coalesce(e,'se aceptó'));
  perform controlar_reposicion(c, 2, 'vino rayada');
  execute stock into s using it; select * into x from controles_calidad where id=c;
  insert into r values ('REP5','Lo aprobado entra y lo fallado sigue en reclamo', s=9 and x.repuestas=2 and x.reposicion_por_revisar=0 and x.reclamo='abierto', format('stock %s, repuestas %s, %s',s,x.repuestas,x.reclamo));
  perform resolver_reclamo(c,'repuesto','', 'fallado', null, null, '', 0, 1); perform controlar_reposicion(c, 1);
  execute stock into s using it; select * into x from controles_calidad where id=c;
  insert into r values ('REP6','Todo repuesto y aprobado cierra el reclamo', s=10 and x.reclamo='repuesto' and x.resuelto_at is not null and pg_temp.deuda(p)=0, format('stock %s, %s',s,x.reclamo));
end $$;
select n, case when ok then 'PASA' else 'NO PASA' end, prueba, detalle from r;
