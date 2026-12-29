-- Qué día quedó la mercadería en stock (góndola). controlado_at sigue siendo el momento en que se cargó en el sistema.
alter table public.controles_calidad add column if not exists fecha_stock date;
alter table public.controles_calidad add column if not exists fecha_nota text check (length(fecha_nota) <= 400);

drop function if exists public.controlar_item(uuid, numeric, text);
create or replace function public.controlar_item(p_control uuid, p_aprobadas numeric, p_motivo text default '', p_fecha date default null, p_nota_fecha text default '') returns void
language plpgsql security definer set search_path = public as $$
declare c record; v_mal numeric; v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date; v_fecha date; v_desde date;
  v_nota text := left(trim(coalesce(p_nota_fecha, '')), 400);
begin
  -- El bloqueo evita que dos personas controlen lo mismo y se cargue dos veces.
  select * into c from controles_calidad where id = p_control for update;
  if c.id is null or not puede_escribir(c.org_id) then raise exception 'No tenés permiso para este control.'; end if;
  if c.aprobadas is not null then raise exception 'Ese producto ya fue controlado.'; end if;
  if exists (select 1 from pedidos_compra where id = c.pedido_id and estado = 'anulado') then raise exception 'El pedido está anulado.'; end if;
  if p_aprobadas is null or p_aprobadas < 0 or p_aprobadas > c.cantidad then raise exception 'La cantidad aprobada no es válida.'; end if;
  v_mal := c.cantidad - p_aprobadas;
  if v_mal > 0 and length(trim(coalesce(p_motivo, ''))) = 0 then raise exception 'Escribí qué tienen las falladas.'; end if;
  if p_aprobadas > 0 then
    v_fecha := coalesce(p_fecha, v_hoy);
    if v_fecha > v_hoy then raise exception 'La fecha de stock no puede ser futura.'; end if;
    select coalesce(fecha_recepcion, fecha) into v_desde from pedidos_compra where id = c.pedido_id;
    if v_fecha < v_desde and length(v_nota) < 5 then raise exception 'La fecha es anterior a la llegada: escribí la justificación.'; end if;
  end if;
  update controles_calidad set aprobadas = p_aprobadas, rechazadas = v_mal, controlado_at = now(),
    fecha_stock = v_fecha, fecha_nota = case when v_fecha < v_desde then v_nota end,
    motivo = case when v_mal > 0 then trim(p_motivo) end, reclamo = case when v_mal > 0 then 'abierto' end
  where id = c.id;
  if p_aprobadas > 0 then
    perform ingresar_item(c.pedido_item_id, p_aprobadas);
    -- El ingreso lleva la fecha elegida (al mediodía, para que no cambie de día por el huso).
    if v_fecha < v_hoy then
      update movimientos_stock set fecha = (v_fecha + time '12:00') at time zone 'America/Argentina/Buenos_Aires'
      where pedido_item_id = c.pedido_item_id and tipo = 'ingreso_compra';
    end if;
  end if;
end $$;
revoke all on function public.controlar_item(uuid, numeric, text, date, text) from public, anon;
grant execute on function public.controlar_item(uuid, numeric, text, date, text) to authenticated;
