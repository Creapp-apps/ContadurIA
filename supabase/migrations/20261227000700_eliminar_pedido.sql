-- Eliminar un pedido = anularlo. No se destruye nada: quedan los pagos hechos y el historial.
-- Si ya estaba recibido, además se descuenta del stock lo que había entrado.

-- Única excepción al bloqueo de compras recibidas: anularlas desde eliminar_pedido().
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
  else
    v_bloqueado := exists (select 1 from pedidos_compra where id = v_fila.pedido_id and estado = 'recibido')
                or (tg_op = 'UPDATE' and exists (select 1 from pedidos_compra where id = old.pedido_id and estado = 'recibido'));
  end if;
  if v_bloqueado and exists (select 1 from organizations where id = v_fila.org_id) then
    raise exception 'El pedido ya fue recibido: no se puede modificar ni borrar.';
  end if;
  return v_fila;
end $$;

create or replace function public.eliminar_pedido(p_pedido uuid) returns void
language plpgsql security definer set search_path = public as $$
declare p record;
begin
  select * into p from pedidos_compra where id = p_pedido for update;
  if p.id is null or not puede_escribir(p.org_id) then raise exception 'No tenés permiso para eliminar este pedido.'; end if;
  if p.estado = 'anulado' then return; end if;

  insert into movimientos_stock (org_id, producto_id, tipo, cantidad, costo_unitario, nota)
  select m.org_id, m.producto_id, 'ajuste', -m.cantidad, m.costo_unitario, 'Pedido #' || lpad(p.numero::text, 5, '0') || ' eliminado'
  from movimientos_stock m join pedido_items i on i.id = m.pedido_item_id
  where i.pedido_id = p.id and m.tipo = 'ingreso_compra';

  perform set_config('app.eliminando_pedido', p.id::text, true);
  update pedidos_compra set estado = 'anulado' where id = p.id;  -- el disparador anula la deuda pendiente
  perform set_config('app.eliminando_pedido', '', true);
end $$;
revoke all on function public.eliminar_pedido(uuid) from public, anon;
grant execute on function public.eliminar_pedido(uuid) to authenticated;
