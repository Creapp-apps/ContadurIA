-- Primer grupo de correcciones de la auditoría del 30/12/2026.

-- 1. IVA del mes sobre lo que llegó, no sobre lo pedido.
create or replace view public.v_impuestos_mensual with (security_invoker = true) as
select t.org_id, date_trunc('month', p.fecha)::date as mes, t.tipo, t.recuperable, sum(t.monto) as monto
from public.impuestos_pedido t join public.pedidos_compra p on p.id = t.pedido_id
where p.estado not in ('borrador','anulado') group by 1,2,3,4
union all
select i.org_id, date_trunc('month', p.fecha)::date, 'iva', i.iva_recuperable,
       sum((i.precio_unitario - i.precio_unitario / (1 + i.iva_alicuota / 100)) * coalesce(i.cantidad_recibida, i.cantidad))
from public.pedido_items i join public.pedidos_compra p on p.id = i.pedido_id
where p.estado not in ('borrador','anulado') and i.iva_alicuota > 0 group by 1,2,4;

-- 2. Un ajuste manual no puede dejar stock negativo.
create or replace function public.ajuste_sin_negativo() returns trigger language plpgsql set search_path = public as $$
declare v_hay numeric;
begin
  perform 1 from productos where id = new.producto_id for update; -- dos ajustes a la vez no leen el mismo stock
  select coalesce(sum(cantidad), 0) into v_hay from movimientos_stock where producto_id = new.producto_id;
  if v_hay + new.cantidad < 0 then raise exception 'Hay % en stock: no se pueden restar %.', trim_scale(v_hay), trim_scale(-new.cantidad); end if;
  return new;
end $$;
drop trigger if exists ajuste_sin_negativo on public.movimientos_stock;
create trigger ajuste_sin_negativo before insert on public.movimientos_stock
  for each row when (new.tipo = 'ajuste' and new.cantidad < 0) execute function public.ajuste_sin_negativo();

-- 3. La base cuenta los días como en Argentina: después de las 21 h ya no anota la fecha de mañana.
do $$ begin execute format('alter database %I set timezone = %L', current_database(), 'America/Argentina/Buenos_Aires'); end $$;

-- 4. La factura de un pedido no duplica su deuda.
create or replace function public.guardar_comprobante(p_org uuid, p jsonb) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare
  v_prov uuid := nullif(p->>'proveedor_id', '')::uuid;
  v_nuevo boolean := false;
  c jsonb := p->'comprobante';
  v_comp uuid;
  v_pago uuid;
begin
  if not puede_escribir(p_org) then raise exception 'No tenés permiso para cargar comprobantes.'; end if;
  if v_prov is null then
    insert into proveedores (org_id, nombre, cuit, condicion_iva, direccion)
    values (p_org, trim(p#>>'{proveedor,nombre}'), nullif(p#>>'{proveedor,cuit}', ''),
            nullif(p#>>'{proveedor,condicion_iva}', ''), nullif(p#>>'{proveedor,direccion}', ''))
    returning id into v_prov;
    v_nuevo := true;
  elsif not exists (select 1 from proveedores where id = v_prov and org_id = p_org) then
    raise exception 'El proveedor no existe.';
  end if;

  -- La deuda de un pedido ya está en Pagos: su factura no la suma otra vez, salvo que confirmen que es otra compra.
  if coalesce((p->>'generar_deuda')::boolean, false) and not coalesce((p->>'otra_compra')::boolean, false)
     and exists (select 1 from pagos g where g.org_id = p_org and g.proveedor_id = v_prov and g.estado = 'pendiente' and g.pedido_id is not null) then
    raise exception 'Este proveedor tiene pedidos impagos: esa deuda ya está cargada.';
  end if;

  insert into comprobantes (org_id, proveedor_id, tipo, punto_venta, numero, fecha, fecha_vencimiento, cae,
                            neto, iva, percepciones, otros, total, observaciones)
  values (p_org, v_prov, c->>'tipo', (c->>'punto_venta')::int, (c->>'numero')::bigint, (c->>'fecha')::date,
          (c->>'fecha_vencimiento')::date, c->>'cae', (c->>'neto')::numeric, (c->>'iva')::numeric,
          (c->>'percepciones')::numeric, (c->>'otros')::numeric, (c->>'total')::numeric, c->>'observaciones')
  returning id into v_comp;

  insert into comprobante_items (org_id, comprobante_id, orden, codigo, descripcion, cantidad, unidad, precio_unitario, alicuota_iva, importe)
  select p_org, v_comp, t.ord, t.i->>'codigo', t.i->>'descripcion', (t.i->>'cantidad')::numeric, t.i->>'unidad',
         (t.i->>'precio_unitario')::numeric, (t.i->>'alicuota_iva')::numeric, (t.i->>'importe')::numeric
  from jsonb_array_elements(coalesce(p->'items', '[]'::jsonb)) with ordinality as t(i, ord);

  if coalesce((p->>'generar_deuda')::boolean, false) then
    insert into pagos (org_id, proveedor_id, comprobante, monto, fecha_vencimiento)
    values (p_org, v_prov, p->>'etiqueta', (c->>'total')::numeric,
            coalesce((c->>'fecha_vencimiento')::date, (c->>'fecha')::date))
    returning id into v_pago;
    update comprobantes set pago_id = v_pago where id = v_comp;
  end if;

  return jsonb_build_object('comprobante_id', v_comp, 'proveedor_id', v_prov, 'proveedor_nuevo', v_nuevo);
end $$;
