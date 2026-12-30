-- Comprobante de despacho (papel del transporte): lo leído del documento manda sobre lo cargado a mano.
alter table public.pedidos_compra add column if not exists despacho_doc_id uuid references public.proveedor_documentos(id) on delete restrict;
-- {fecha, bultos, costo, transporte, guia, leido: lo que devolvió la IA, para ajustar el reconocimiento}
alter table public.pedidos_compra add column if not exists despacho_comprobante jsonb;

create or replace function public.despacho_segun_papel() returns trigger language plpgsql set search_path = '' as $$
declare f date := (new.despacho_comprobante->>'fecha')::date;
begin
  if f is null then return new; end if;
  if new.despacho_comprobante is distinct from old.despacho_comprobante and f < new.fecha then
    raise exception 'El comprobante tiene una fecha anterior a la del pedido.';
  end if;
  -- En proceso todavía no hay despacho; desde «En camino», la fecha es la del papel.
  if new.estado in ('en_camino', 'recibido') then new.fecha_despacho := f; end if;
  return new;
end $$;

drop trigger if exists despacho_segun_papel on public.pedidos_compra;
create trigger despacho_segun_papel before update on public.pedidos_compra
  for each row execute function public.despacho_segun_papel();

-- Un pedido recibido sigue bloqueado, salvo fechas y ahora el comprobante de despacho.
create or replace function public.trg_bloquear_recibido() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_fila record; v_bloqueado boolean;
  v_libres text[] := array['fecha_despacho','fecha_recepcion','despacho_doc_id','despacho_comprobante','correccion','correcciones','updated_at'];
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
