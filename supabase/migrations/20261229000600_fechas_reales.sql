-- Fecha real en que el proveedor despachó. La de llegada ya existía (fecha_recepcion) y ahora se puede corregir.
alter table public.pedidos_compra add column if not exists fecha_despacho date;
alter table public.pedidos_compra drop constraint if exists pedidos_fechas_en_orden;
alter table public.pedidos_compra add constraint pedidos_fechas_en_orden
  check (fecha_despacho is null or fecha_recepcion is null or fecha_recepcion >= fecha_despacho);

-- Una compra recibida sigue bloqueada, salvo para corregir esas dos fechas (queda en la auditoría).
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
    if tg_op = 'UPDATE' then
      if (to_jsonb(new) - array['fecha_despacho','fecha_recepcion','updated_at']) = (to_jsonb(old) - array['fecha_despacho','fecha_recepcion','updated_at']) then
        v_bloqueado := false;
      end if;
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
