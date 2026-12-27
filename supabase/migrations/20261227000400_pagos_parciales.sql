-- Pagos parciales por pedido: cada movimiento de plata es un pago "pagado" con su motivo,
-- y el pago pendiente del pedido pasa a ser el saldo (total − pagado).

create or replace function public.sincronizar_saldo(p_pedido uuid) returns void
language plpgsql security definer set search_path = public as $$
declare p record; v_saldo numeric(14,2);
begin
  select * into p from pedidos_compra where id = p_pedido;
  -- Sin deuda generada todavía (en proceso) o anulado: no hay saldo que mantener.
  if p.id is null or p.estado not in ('confirmado','en_camino','recibido') or p.total <= 0 then return; end if;
  v_saldo := p.total - coalesce((select sum(monto) from pagos where pedido_id = p.id and estado = 'pagado'), 0);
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

create or replace function public.trg_pedido_estado() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.estado = 'confirmado' and old.estado = 'borrador' then
    perform sincronizar_saldo(new.id);
  elsif new.estado = 'anulado' and old.estado <> 'anulado' then
    update pagos set estado = 'anulado' where pedido_id = new.id and estado = 'pendiente';
  end if;
  return new;
end $$;

create or replace function public.trg_pedido_pago() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform sincronizar_saldo(new.id);
  return new;
end $$;

-- Al registrar, marcar como pagado o anular un movimiento, el saldo se recalcula solo.
-- (Solo reacciona a filas "pagado", así no se llama a sí misma al tocar la pendiente.)
create or replace function public.trg_pago_saldo() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.pedido_id is not null and (new.estado = 'pagado' or (tg_op = 'UPDATE' and old.estado = 'pagado')) then
    perform sincronizar_saldo(new.pedido_id);
  end if;
  return new;
end $$;
revoke all on function public.trg_pago_saldo() from public, anon, authenticated;
drop trigger if exists pagos_saldo on public.pagos;
create trigger pagos_saldo after insert or update on public.pagos for each row execute function public.trg_pago_saldo();

create or replace function public.registrar_pago_pedido(p_pedido uuid, p_monto numeric, p_motivo text) returns void
language plpgsql security invoker set search_path = public as $$
declare p record; v_saldo numeric(14,2); v_monto numeric(14,2) := round(p_monto, 2);
begin
  -- El bloqueo evita que dos personas paguen el mismo saldo a la vez.
  select * into p from pedidos_compra where id = p_pedido for update;
  if p.id is null or not puede_escribir(p.org_id) then raise exception 'No tenés permiso para registrar pagos en este pedido.'; end if;
  if p.estado = 'anulado' then raise exception 'El pedido está anulado.'; end if;
  if v_monto is null or v_monto <= 0 then raise exception 'El monto tiene que ser mayor a cero.'; end if;
  if length(trim(coalesce(p_motivo, ''))) = 0 then raise exception 'Escribí el motivo del pago.'; end if;
  v_saldo := p.total - coalesce((select sum(monto) from pagos where pedido_id = p.id and estado = 'pagado'), 0);
  if v_monto > v_saldo then raise exception 'El monto supera el saldo del pedido ($ %).', v_saldo; end if;
  insert into pagos (org_id, proveedor_id, pedido_id, comprobante, monto, fecha_vencimiento, fecha_pago, estado, observaciones)
  values (p.org_id, p.proveedor_id, p.id, 'Pedido #' || p.numero, v_monto, current_date, current_date, 'pagado', trim(p_motivo));
end $$;
revoke all on function public.registrar_pago_pedido(uuid, numeric, text) from public, anon;
grant execute on function public.registrar_pago_pedido(uuid, numeric, text) to authenticated;

-- Recibir ya no pisa el pago pendiente con el total: el saldo lo mantiene sincronizar_saldo().
create or replace function public.recibir_pedido(p_pedido uuid, p_recibido jsonb default '{}'::jsonb) returns void
language plpgsql security invoker set search_path = public as $$
declare v_org uuid; v_estado text; v_mercaderia numeric(14,2);
begin
  select org_id, estado into v_org, v_estado from pedidos_compra where id = p_pedido for update;
  if v_org is null then raise exception 'Pedido inexistente o sin acceso.'; end if;
  if not puede_escribir(v_org) then raise exception 'No tenés permiso para recibir pedidos.'; end if;
  if v_estado not in ('confirmado','en_camino') then
    raise exception 'Solo se puede recibir un pedido confirmado o en camino (estado actual: %).', v_estado;
  end if;
  update pedido_items set cantidad_recibida = coalesce((p_recibido->>(id::text))::numeric, cantidad) where pedido_id = p_pedido;
  if not exists (select 1 from pedido_items where pedido_id = p_pedido and cantidad_recibida > 0) then
    raise exception 'No llegó ningún producto: anulá el pedido en lugar de recibirlo.';
  end if;
  select coalesce(sum(round(precio_unitario * cantidad_recibida, 2)), 0) into v_mercaderia from pedido_items where pedido_id = p_pedido;
  update pedidos_compra set total_pedido = total, subtotal_mercaderia = v_mercaderia,
         total = v_mercaderia + envio_proveedor + otros_cargos + impuestos_adicionales
   where id = p_pedido;
  insert into movimientos_stock (org_id, producto_id, tipo, cantidad, costo_unitario, pedido_item_id)
  select org_id, producto_id, 'ingreso_compra', cantidad, costo_unitario_real, item_id
  from v_pedido_items_costo_real where pedido_id = p_pedido and producto_id is not null and cantidad > 0;
  update productos pr set costo_actual = round(v.costo_unitario_real, 2)
  from v_pedido_items_costo_real v where v.pedido_id = p_pedido and v.producto_id = pr.id and v.cantidad > 0;
  -- Último paso: desde acá el pedido queda bloqueado.
  update pedidos_compra p set estado = 'recibido', fecha_recepcion = current_date,
         proveedor_nombre = pv.nombre, proveedor_cuit = pv.cuit
  from proveedores pv where p.id = p_pedido and pv.id = p.proveedor_id;
  -- El saldo (total recibido − pagado) lo recalcula el disparador de "total"; si no cambió, ya estaba bien.
end $$;

-- El disparador anterior era "update OF total": no saltaba al cambiar solo el envío u otros cargos,
-- porque ahí el total lo recalcula otro disparador y no figura en el UPDATE.
drop trigger if exists pedidos_pago on public.pedidos_compra;
create trigger pedidos_pago after update on public.pedidos_compra
  for each row when (new.estado in ('confirmado','en_camino','recibido') and new.total > 0
                     and (old.total is distinct from new.total or old.proveedor_id is distinct from new.proveedor_id))
  execute function public.trg_pedido_pago();

-- Deudas que hubieran quedado desfasadas por eso.
select public.sincronizar_saldo(id) from public.pedidos_compra where estado in ('confirmado','en_camino');
