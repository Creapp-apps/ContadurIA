-- Recepción con cantidades reales, compra recibida inmutable y pago pendiente sincronizado con el pedido.
alter table public.pedido_items add column if not exists cantidad_recibida numeric(14,3) check (cantidad_recibida >= 0);
alter table public.pedidos_compra
  add column if not exists total_pedido numeric(14,2),     -- lo pedido; al recibir, "total" pasa a ser lo recibido
  add column if not exists proveedor_nombre text,          -- foto del proveedor al momento de recibir
  add column if not exists proveedor_cuit text;

-- Datos previos a esta migración: se consideran recibidos completos (antes de crear los bloqueos).
update public.pedido_items i set cantidad_recibida = i.cantidad
  from public.pedidos_compra p where p.id = i.pedido_id and p.estado = 'recibido' and i.cantidad_recibida is null;
update public.pedidos_compra p set total_pedido = p.total, proveedor_nombre = pv.nombre, proveedor_cuit = pv.cuit
  from public.proveedores pv where pv.id = p.proveedor_id and p.estado = 'recibido' and p.total_pedido is null;

-- El costo real usa lo que llegó.
create or replace view public.v_pedido_items_costo_real with (security_invoker = true) as
select i.id as item_id, i.org_id, i.pedido_id, i.producto_id,
       coalesce(i.cantidad_recibida, i.cantidad)::numeric(14,3) as cantidad,
       i.costo_neto_unitario,
       i.costo_neto_unitario + case
         when coalesce(i.cantidad_recibida, i.cantidad) > 0 and p.subtotal_mercaderia > 0
         then ((p.envio_proveedor + p.otros_cargos + coalesce(x.no_recuperable, 0))
               * (round(i.precio_unitario * coalesce(i.cantidad_recibida, i.cantidad), 2) / p.subtotal_mercaderia))
              / coalesce(i.cantidad_recibida, i.cantidad)
         else 0 end as costo_unitario_real
from public.pedido_items i
join public.pedidos_compra p on p.id = i.pedido_id
left join lateral (select sum(monto) as no_recuperable from public.impuestos_pedido t
                   where t.pedido_id = p.id and not t.recuperable) x on true;

-- El pago pendiente sigue al pedido: total y proveedor.
create or replace function public.trg_pedido_pago() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update pagos set monto = new.total, proveedor_id = new.proveedor_id where pedido_id = new.id and estado = 'pendiente';
  return new;
end $$;
revoke all on function public.trg_pedido_pago() from public, anon, authenticated;
drop trigger if exists pedidos_pago on public.pedidos_compra;
-- total > 0: al guardar un pedido los ítems se reemplazan y el total pasa por 0 un instante.
create trigger pedidos_pago after update of total, proveedor_id on public.pedidos_compra
  for each row when (new.estado in ('confirmado','en_camino','recibido') and new.total > 0
                     and (old.total is distinct from new.total or old.proveedor_id is distinct from new.proveedor_id))
  execute function public.trg_pedido_pago();

-- Recibir: se informa lo que llegó de cada ítem ({item_id: cantidad}); sin informar = llegó completo.
drop function if exists public.recibir_pedido(uuid);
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
  update pagos set monto = (select total from pedidos_compra where id = p_pedido)
   where pedido_id = p_pedido and estado = 'pendiente' and (select total from pedidos_compra where id = p_pedido) > 0;
end $$;
revoke all on function public.recibir_pedido(uuid, jsonb) from public, anon;
grant execute on function public.recibir_pedido(uuid, jsonb) to authenticated;

-- Una compra recibida es un registro contable: no se modifica ni se borra.
-- Excepción: el borrado en cascada de la empresa entera.
create or replace function public.trg_bloquear_recibido() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_fila record; v_bloqueado boolean;
begin
  if tg_op = 'DELETE' then v_fila := old; else v_fila := new; end if;
  if tg_table_name = 'pedidos_compra' then
    v_bloqueado := old.estado = 'recibido';
  else
    v_bloqueado := exists (select 1 from pedidos_compra where id = v_fila.pedido_id and estado = 'recibido')
                or (tg_op = 'UPDATE' and exists (select 1 from pedidos_compra where id = old.pedido_id and estado = 'recibido'));
  end if;
  if v_bloqueado and exists (select 1 from organizations where id = v_fila.org_id) then
    raise exception 'El pedido ya fue recibido: no se puede modificar ni borrar.';
  end if;
  return v_fila;
end $$;
revoke all on function public.trg_bloquear_recibido() from public, anon, authenticated;
drop trigger if exists bloquear_recibido on public.pedidos_compra;
create trigger bloquear_recibido before update or delete on public.pedidos_compra
  for each row execute function public.trg_bloquear_recibido();
drop trigger if exists bloquear_recibido on public.pedido_items;
create trigger bloquear_recibido before insert or update or delete on public.pedido_items
  for each row execute function public.trg_bloquear_recibido();
drop trigger if exists bloquear_recibido on public.impuestos_pedido;
create trigger bloquear_recibido before insert or update or delete on public.impuestos_pedido
  for each row execute function public.trg_bloquear_recibido();

-- Pagos pendientes que ya hubieran quedado desfasados.
update public.pagos g set monto = p.total, proveedor_id = p.proveedor_id from public.pedidos_compra p
 where p.id = g.pedido_id and g.estado = 'pendiente' and p.estado in ('confirmado','en_camino') and p.total > 0
   and (g.monto <> p.total or g.proveedor_id <> p.proveedor_id);
