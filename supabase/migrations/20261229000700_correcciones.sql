-- Se puede volver atrás y cargar fechas fuera de orden, siempre con justificación. Cada una queda en la auditoría.
alter table public.pedidos_compra add column if not exists correccion text check (length(correccion) <= 400);
alter table public.pedidos_compra add column if not exists correcciones integer not null default 0;
alter table public.pedidos_compra drop constraint if exists pedidos_fechas_en_orden;

create or replace function public.trg_bloquear_recibido() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_fila record; v_bloqueado boolean;
  v_libres text[] := array['fecha_despacho','fecha_recepcion','correccion','correcciones','updated_at'];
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
    if tg_op = 'UPDATE' and current_setting('app.corrigiendo', true) = old.id::text then
      v_bloqueado := false;
    end if;
    if tg_op = 'UPDATE' then
      if (to_jsonb(new) - v_libres) = (to_jsonb(old) - v_libres) then v_bloqueado := false; end if;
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

-- Un paso atrás: «En camino» vuelve a «En proceso», y «Recibido» a «En camino» si nada salió hacia control o stock.
create or replace function public.volver_pedido(p_pedido uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare p record; v_motivo text := left(trim(coalesce(p_motivo, '')), 400);
begin
  select * into p from pedidos_compra where id = p_pedido for update;
  if p.id is null or not puede_escribir(p.org_id) then raise exception 'No tenés permiso para corregir este pedido.'; end if;
  if length(v_motivo) < 5 then raise exception 'Escribí por qué volvés atrás.'; end if;
  if p.estado = 'en_camino' then
    update pedidos_compra set estado = 'confirmado', fecha_despacho = null, correccion = v_motivo, correcciones = correcciones + 1 where id = p.id;
  elsif p.estado = 'recibido' then
    if exists (select 1 from controles_calidad where pedido_id = p.id)
       or exists (select 1 from movimientos_stock m join pedido_items i on i.id = m.pedido_item_id where i.pedido_id = p.id) then
      raise exception 'Ya se envió a control o a stock: no se puede volver atrás.';
    end if;
    perform set_config('app.corrigiendo', p.id::text, true);
    update pedidos_compra set estado = 'en_camino', fecha_recepcion = null, motivo_saldo = null, total_pedido = null,
      correccion = v_motivo, correcciones = correcciones + 1 where id = p.id;
    -- Al borrar lo recibido, los totales y la deuda se recalculan sobre lo pedido.
    update pedido_items set cantidad_recibida = null where pedido_id = p.id;
    perform set_config('app.corrigiendo', '', true);
  else
    raise exception 'Este pedido no tiene un paso anterior al que volver.';
  end if;
end $$;
revoke all on function public.volver_pedido(uuid, text) from public, anon;
grant execute on function public.volver_pedido(uuid, text) to authenticated;
