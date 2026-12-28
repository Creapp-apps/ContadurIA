-- Proveedores que cotizan en dólares y cobran en pesos al blue vendedor del día de cada pago.
-- Las columnas de importes siguen SIEMPRE en pesos (así costos, stock, informes y deuda no cambian):
-- pedido_items.precio_usd guarda el precio original y precio_unitario se revalúa con cada pago.

alter table public.proveedores add column if not exists cotiza_usd boolean not null default false;
alter table public.pedidos_compra add column if not exists moneda text not null default 'ARS' check (moneda in ('ARS','USD'));
alter table public.pedidos_compra add column if not exists cotizacion numeric(12,2) check (cotizacion > 0);
alter table public.pedido_items add column if not exists precio_usd numeric(14,2) check (precio_usd >= 0);
alter table public.pagos add column if not exists cotizacion numeric(12,2) check (cotizacion > 0);

-- Cuenta de un pedido en dólares. Cada pago cubre primero lo que está en pesos (envío, otros, percepciones)
-- y el resto compra dólares de mercadería a la cotización de ese pago.
create or replace function public.estado_usd(p_pedido uuid,
  out total_usd numeric, out pagado_usd numeric, out saldo_usd numeric,
  out resto_ars numeric, out pagado_mercaderia numeric, out cot_ref numeric)
language plpgsql stable security invoker set search_path = public as $$
declare p record; g record; a numeric;
begin
  select * into p from pedidos_compra where id = p_pedido;
  select coalesce(sum(round(precio_usd * coalesce(cantidad_recibida, cantidad), 2)), 0) into total_usd
    from pedido_items where pedido_id = p_pedido;
  resto_ars := p.envio_proveedor + p.otros_cargos + p.impuestos_adicionales;
  pagado_usd := 0; pagado_mercaderia := 0; cot_ref := p.cotizacion;
  for g in select monto, cotizacion from pagos where pedido_id = p_pedido and estado = 'pagado' order by fecha_pago, updated_at, id loop  -- orden en que se pagó, no en que nació la deuda
    a := least(g.monto, resto_ars);
    resto_ars := resto_ars - a;
    pagado_mercaderia := pagado_mercaderia + (g.monto - a);
    pagado_usd := pagado_usd + (g.monto - a) / coalesce(g.cotizacion, p.cotizacion);
    cot_ref := coalesce(g.cotizacion, cot_ref);
  end loop;
  saldo_usd := greatest(total_usd - pagado_usd, 0);
  if saldo_usd < 0.01 then saldo_usd := 0; end if;
end $$;
revoke all on function public.estado_usd(uuid) from public, anon;
grant execute on function public.estado_usd(uuid) to authenticated;

-- Excepción al bloqueo de compras recibidas: revaluar en pesos cuando se paga.
create or replace function public.trg_bloquear_recibido() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_fila record; v_bloqueado boolean;
begin
  if tg_op = 'DELETE' then v_fila := old; else v_fila := new; end if;
  if tg_table_name = 'pedidos_compra' then
    v_bloqueado := old.estado = 'recibido';
    if tg_op = 'UPDATE' and new.estado = 'anulado' and current_setting('app.eliminando_pedido', true) = old.id::text then
      v_bloqueado := false;
    end if;
    if tg_op = 'UPDATE' and new.estado = old.estado and current_setting('app.revaluando', true) = old.id::text then
      v_bloqueado := false;
    end if;
  else
    v_bloqueado := exists (select 1 from pedidos_compra where id = v_fila.pedido_id and estado = 'recibido')
                or (tg_op = 'UPDATE' and exists (select 1 from pedidos_compra where id = old.pedido_id and estado = 'recibido'));
    if tg_op = 'UPDATE' and new.pedido_id = old.pedido_id and current_setting('app.revaluando', true) = old.pedido_id::text then
      v_bloqueado := false;
    end if;
  end if;
  if v_bloqueado and exists (select 1 from organizations where id = v_fila.org_id) then
    raise exception 'El pedido ya fue recibido: no se puede modificar ni borrar.';
  end if;
  return v_fila;
end $$;

-- Lleva los pesos de la mercadería a la cotización efectiva: lo pagado a su valor, el saldo a la última cotización.
create or replace function public.revaluar_pedido(p_pedido uuid) returns void
language plpgsql security definer set search_path = public as $$
declare e record; v_cot numeric; v_merc numeric(14,2); v_estado text; v_antes jsonb;
begin
  select * into e from estado_usd(p_pedido);
  if coalesce(e.total_usd, 0) = 0 or e.cot_ref is null then return; end if;
  -- Pagado a lo que costó, saldo a la última cotización. Si se pagó de más (llegó menos), se prorratea.
  v_merc := case when e.saldo_usd > 0 then e.pagado_mercaderia + round(e.saldo_usd * e.cot_ref, 2)
                 when e.pagado_usd > e.total_usd + 0.01 then round(e.pagado_mercaderia * e.total_usd / e.pagado_usd, 2)
                 else e.pagado_mercaderia end;
  v_cot := v_merc / e.total_usd;
  select estado into v_estado from pedidos_compra where id = p_pedido;
  select coalesce(jsonb_object_agg(item_id, round(costo_unitario_real, 4)), '{}') into v_antes
    from v_pedido_items_costo_real where pedido_id = p_pedido;

  perform set_config('app.revaluando', p_pedido::text, true);
  update pedido_items set precio_unitario = round(precio_usd * v_cot, 2)
   where pedido_id = p_pedido and precio_usd is not null and precio_unitario is distinct from round(precio_usd * v_cot, 2);
  -- El recálculo automático usa lo pedido: acá manda lo recibido. El total sale de los pagos, sin centavos sueltos.
  update pedidos_compra p set subtotal_mercaderia = v_merc,
    total = v_merc + p.envio_proveedor + p.otros_cargos + p.impuestos_adicionales
  where p.id = p_pedido;
  perform set_config('app.revaluando', '', true);

  if v_estado = 'recibido' then
    -- El costo vigente del producto solo se toca si nadie lo cambió a mano después de la compra.
    update productos pr set costo_actual = round(v.costo_unitario_real, 2)
    from v_pedido_items_costo_real v
    where v.pedido_id = p_pedido and v.producto_id = pr.id and pr.costo_actual = round((v_antes->>v.item_id::text)::numeric, 2);
    update movimientos_stock m set costo_unitario = v.costo_unitario_real
    from v_pedido_items_costo_real v
    where v.pedido_id = p_pedido and v.item_id = m.pedido_item_id and m.tipo = 'ingreso_compra';
  end if;
end $$;
revoke all on function public.revaluar_pedido(uuid) from public, anon, authenticated;

create or replace function public.sincronizar_saldo(p_pedido uuid) returns void
language plpgsql security definer set search_path = public as $$
declare p record; e record; v_saldo numeric(14,2);
begin
  -- La revaluación cambia el total y eso vuelve a llamar acá.
  if current_setting('app.revaluando', true) = p_pedido::text then return; end if;
  select * into p from pedidos_compra where id = p_pedido;
  if p.id is null or p.estado not in ('confirmado','en_camino','recibido') or p.total <= 0 then return; end if;
  if p.moneda = 'USD' then
    perform revaluar_pedido(p.id);
    select * into e from estado_usd(p.id);
    v_saldo := e.resto_ars + round(e.saldo_usd * e.cot_ref, 2);
  else
    v_saldo := p.total - coalesce((select sum(monto) from pagos where pedido_id = p.id and estado = 'pagado'), 0);
  end if;
  if v_saldo <= 0 then
    update pagos set estado = 'anulado' where pedido_id = p.id and estado = 'pendiente';
    return;
  end if;
  update pagos set monto = v_saldo, proveedor_id = p.proveedor_id where pedido_id = p.id and estado = 'pendiente';
  if not found then
    insert into pagos (org_id, proveedor_id, pedido_id, comprobante, monto, fecha_vencimiento)
    select p.org_id, p.proveedor_id, p.id, 'Pedido #' || p.numero, v_saldo, p.fecha + coalesce(pv.plazo_pago_dias, 0)
    from proveedores pv where pv.id = p.proveedor_id;
  end if;
end $$;
revoke all on function public.sincronizar_saldo(uuid) from public, anon, authenticated;

drop function if exists public.registrar_pago_pedido(uuid, numeric, text);
create or replace function public.registrar_pago_pedido(p_pedido uuid, p_monto numeric, p_motivo text, p_cotizacion numeric default null) returns void
language plpgsql security invoker set search_path = public as $$
declare p record; e record; v_saldo numeric(14,2); v_monto numeric(14,2) := round(p_monto, 2); v_tolerancia numeric := 0;
begin
  -- El bloqueo evita que dos personas paguen el mismo saldo a la vez.
  select * into p from pedidos_compra where id = p_pedido for update;
  if p.id is null or not puede_escribir(p.org_id) then raise exception 'No tenés permiso para registrar pagos en este pedido.'; end if;
  if p.estado = 'anulado' then raise exception 'El pedido está anulado.'; end if;
  if v_monto is null or v_monto <= 0 then raise exception 'El monto tiene que ser mayor a cero.'; end if;
  if length(trim(coalesce(p_motivo, ''))) = 0 then raise exception 'Escribí el motivo del pago.'; end if;
  if p.moneda = 'USD' then
    if p_cotizacion is null or p_cotizacion <= 0 then raise exception 'Falta la cotización del dólar del día.'; end if;
    select * into e from estado_usd(p.id);
    v_saldo := e.resto_ars + round(e.saldo_usd * p_cotizacion, 2);
    v_tolerancia := 1;
  else
    v_saldo := p.total - coalesce((select sum(monto) from pagos where pedido_id = p.id and estado = 'pagado'), 0);
  end if;
  if v_monto > v_saldo + v_tolerancia then raise exception 'El monto supera el saldo del pedido ($ %).', v_saldo; end if;
  insert into pagos (org_id, proveedor_id, pedido_id, comprobante, monto, fecha_vencimiento, fecha_pago, estado, observaciones, cotizacion)
  values (p.org_id, p.proveedor_id, p.id, 'Pedido #' || p.numero, v_monto, current_date, current_date, 'pagado', trim(p_motivo),
          case when p.moneda = 'USD' then p_cotizacion end);
end $$;
revoke all on function public.registrar_pago_pedido(uuid, numeric, text, numeric) from public, anon;
grant execute on function public.registrar_pago_pedido(uuid, numeric, text, numeric) to authenticated;

drop function if exists public.marcar_pago(uuid, date, text);
create or replace function public.marcar_pago(p_id uuid, p_fecha date, p_medio text, p_cotizacion numeric default null) returns void
language plpgsql security invoker set search_path = public as $$
declare g record; e record; v_usd boolean;
begin
  select * into g from pagos where id = p_id and estado = 'pendiente' for update;
  if g.id is null then raise exception 'El pago no existe o ya no está pendiente.'; end if;
  v_usd := exists (select 1 from pedidos_compra where id = g.pedido_id and moneda = 'USD');
  if v_usd then
    if p_cotizacion is null or p_cotizacion <= 0 then raise exception 'Falta la cotización del dólar del día.'; end if;
    select * into e from estado_usd(g.pedido_id);
  end if;
  update pagos set estado = 'pagado', fecha_pago = coalesce(p_fecha, current_date), medio = nullif(p_medio, ''),
    monto = case when v_usd then e.resto_ars + round(e.saldo_usd * p_cotizacion, 2) else monto end,
    cotizacion = case when v_usd then p_cotizacion end
  where id = p_id;
end $$;
revoke all on function public.marcar_pago(uuid, date, text, numeric) from public, anon;
grant execute on function public.marcar_pago(uuid, date, text, numeric) to authenticated;

drop view if exists public.v_pagos;
create view public.v_pagos with (security_invoker = true) as
select g.*, pv.nombre as proveedor_nombre, pv.codigo as proveedor_codigo,
       (g.fecha_vencimiento - current_date) as dias,
       e.saldo_usd, e.resto_ars
from public.pagos g
join public.proveedores pv on pv.id = g.proveedor_id
left join public.pedidos_compra pd on pd.id = g.pedido_id and pd.moneda = 'USD' and g.estado = 'pendiente'
left join lateral public.estado_usd(pd.id) e on pd.id is not null;
grant select on public.v_pagos to authenticated;

-- Igual que antes, sumando moneda, cotización y precio en dólares.
create or replace function public.guardar_pedido(p_id uuid, p_data jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_org uuid := (p_data->>'org_id')::uuid;
        v_id uuid := p_id; v_estado text; it jsonb; im jsonb;
        v_prov uuid := (p_data->>'proveedor_id')::uuid;
begin
  if v_org is null or not puede_escribir(v_org) then raise exception 'No tenés permiso para cargar pedidos.'; end if;
  if not exists (select 1 from proveedores where id = v_prov and org_id = v_org) then
    raise exception 'El proveedor no existe en tu empresa.';
  end if;

  if v_id is null then
    insert into pedidos_compra (org_id, proveedor_id, fecha, condicion_iva, envio_proveedor, otros_cargos, observaciones, moneda, cotizacion)
    values (v_org, v_prov, coalesce((p_data->>'fecha')::date, current_date), nullif(p_data->>'condicion_iva',''),
            coalesce((p_data->>'envio_proveedor')::numeric, 0), coalesce((p_data->>'otros_cargos')::numeric, 0),
            nullif(p_data->>'observaciones',''), coalesce(p_data->>'moneda','ARS'), (p_data->>'cotizacion')::numeric)
    returning id into v_id;
  else
    select estado into v_estado from pedidos_compra where id = v_id and org_id = v_org for update;
    if v_estado is null then raise exception 'El pedido no existe.'; end if;
    if v_estado in ('recibido','anulado') then raise exception 'Un pedido % no se puede modificar.', v_estado; end if;
    update pedidos_compra set proveedor_id = v_prov,
      fecha = coalesce((p_data->>'fecha')::date, fecha), condicion_iva = nullif(p_data->>'condicion_iva',''),
      envio_proveedor = coalesce((p_data->>'envio_proveedor')::numeric, 0),
      otros_cargos = coalesce((p_data->>'otros_cargos')::numeric, 0),
      observaciones = nullif(p_data->>'observaciones',''),
      moneda = coalesce(p_data->>'moneda','ARS'), cotizacion = (p_data->>'cotizacion')::numeric
    where id = v_id;
    delete from pedido_items where pedido_id = v_id;
    delete from impuestos_pedido where pedido_id = v_id;
  end if;

  if coalesce(p_data->>'moneda','ARS') = 'USD' and (p_data->>'cotizacion') is null then
    raise exception 'Falta la cotización del dólar.';
  end if;

  for it in select * from jsonb_array_elements(coalesce(p_data->'items', '[]'::jsonb)) loop
    insert into pedido_items (org_id, pedido_id, producto_id, codigo_proveedor, descripcion, color,
                              precio_unitario, cantidad, iva_alicuota, iva_recuperable, precio_usd)
    values (v_org, v_id,
            (select id from productos where id = nullif(it->>'producto_id','')::uuid and org_id = v_org),
            nullif(it->>'codigo_proveedor',''), it->>'descripcion', nullif(it->>'color',''),
            (it->>'precio_unitario')::numeric, (it->>'cantidad')::numeric,
            coalesce((it->>'iva_alicuota')::numeric, 0), coalesce((it->>'iva_recuperable')::boolean, true), (it->>'precio_usd')::numeric);
  end loop;

  for im in select * from jsonb_array_elements(coalesce(p_data->'impuestos', '[]'::jsonb)) loop
    insert into impuestos_pedido (org_id, pedido_id, tipo, descripcion, monto, recuperable, incluido_en_precio)
    values (v_org, v_id, im->>'tipo', nullif(im->>'descripcion',''), (im->>'monto')::numeric,
            coalesce((im->>'recuperable')::boolean, false), false);
  end loop;

  perform recalcular_pedido(v_id);
  -- Con pagos ya hechos, los pesos vuelven a la cotización efectiva.
  perform sincronizar_saldo(v_id);
  return v_id;
end $$;
revoke all on function public.guardar_pedido(uuid, jsonb) from public, anon;
grant execute on function public.guardar_pedido(uuid, jsonb) to authenticated;

