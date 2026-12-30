-- Lo que el proveedor repone recorre de nuevo el circuito: llega, pasa por control de calidad y recién entonces es stock.
-- Definido con el contador el 30/12/2026.
alter table public.controles_calidad add column if not exists reposicion_por_revisar numeric(14,3) not null default 0 check (reposicion_por_revisar >= 0);
alter table public.controles_calidad add column if not exists reposicion_fecha date;
alter table public.controles_calidad drop constraint if exists controles_reposicion_tope;
alter table public.controles_calidad add constraint controles_reposicion_tope check (repuestas + reposicion_por_revisar <= rechazadas);

-- Mientras haya repuestas sin controlar, el reclamo no se cierra ni se corrige.
create or replace function public.reposicion_sin_controlar() returns trigger language plpgsql set search_path = public as $$
begin
  if new.reclamo is distinct from 'abierto' or new.rechazadas <> old.rechazadas then
    raise exception 'Hay unidades repuestas esperando control de calidad: controlalas primero.';
  end if;
  return new;
end $$;
drop trigger if exists reposicion_sin_controlar on public.controles_calidad;
create trigger reposicion_sin_controlar before update on public.controles_calidad
  for each row when (new.reposicion_por_revisar > 0) execute function public.reposicion_sin_controlar();

create or replace function public.resolver_reclamo(p_control uuid, p_resultado text, p_nota text default '', p_destino text default null,
  p_monto numeric default null, p_fecha date default null, p_medio text default '', p_envio numeric default 0, p_cantidad numeric default null) returns void
language plpgsql security definer set search_path = public as $$
declare c record; v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date; v_pend numeric; v_cant numeric;
begin
  select * into c from controles_calidad where id = p_control for update;
  if c.id is null or not puede_escribir(c.org_id) then raise exception 'No tenés permiso para este reclamo.'; end if;
  if c.reclamo is distinct from 'abierto' then raise exception 'Ese reclamo ya está cerrado.'; end if;
  if p_resultado not in ('repuesto','reintegrado','perdida') then raise exception 'Resultado inválido.'; end if;
  if exists (select 1 from pedidos_compra where id = c.pedido_id and estado = 'anulado') then raise exception 'El pedido está anulado.'; end if;
  if p_resultado <> 'repuesto' and c.reposicion_por_revisar > 0 then raise exception 'Hay unidades repuestas esperando control de calidad: controlalas primero.'; end if;
  if p_resultado = 'reintegrado' and p_destino is not null and coalesce(p_monto, 0) <= 0 then raise exception 'Cargá cuánto te devolvieron.'; end if;
  if p_fecha > v_hoy then raise exception 'La fecha de la devolución no puede ser futura.'; end if;
  v_pend := c.rechazadas - c.repuestas - c.reposicion_por_revisar;
  -- Solo la reposición puede ser parcial: el resto cierra todo lo que queda.
  v_cant := case when p_resultado = 'repuesto' then coalesce(p_cantidad, v_pend) else v_pend end;
  if v_cant <= 0 or v_cant > v_pend then raise exception 'Quedan % en reclamo.', trim_scale(v_pend); end if;
  update controles_calidad set
    reclamo = case when p_resultado = 'repuesto' then 'abierto' else p_resultado end,
    reclamo_nota = nullif(trim(p_nota), ''), resuelto_at = case when p_resultado <> 'repuesto' then now() end,
    reposicion_por_revisar = reposicion_por_revisar + case when p_resultado = 'repuesto' then v_cant else 0 end,
    reposicion_fecha = case when p_resultado = 'repuesto' then v_hoy else reposicion_fecha end,
    destino = p_destino, en_fallado = en_fallado + case when p_destino = 'fallado' then v_cant else 0 end,
    reintegro_monto = case when p_resultado = 'reintegrado' then p_monto end,
    reintegro_fecha = case when p_resultado = 'reintegrado' then coalesce(p_fecha, v_hoy) end,
    reintegro_medio = case when p_resultado = 'reintegrado' then nullif(left(trim(p_medio), 60), '') end,
    envio_devolucion = envio_devolucion + case when p_destino = 'devuelto' then greatest(coalesce(p_envio, 0), 0) else 0 end
  where id = c.id;
end $$;

-- El segundo control: lo aprobado entra al stock, lo fallado vuelve a quedar en el reclamo.
create or replace function public.controlar_reposicion(p_control uuid, p_aprobadas numeric, p_motivo text default '', p_fecha date default null, p_nota_fecha text default '') returns void
language plpgsql security definer set search_path = public as $$
declare c record; v_mal numeric; v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date; v_fecha date := coalesce(p_fecha, v_hoy);
  v_nota text := left(trim(coalesce(p_nota_fecha, '')), 400); v_cierra boolean;
begin
  select * into c from controles_calidad where id = p_control for update;
  if c.id is null or not puede_escribir(c.org_id) then raise exception 'No tenés permiso para este control.'; end if;
  if c.reposicion_por_revisar <= 0 then raise exception 'No hay unidades repuestas para controlar.'; end if;
  if exists (select 1 from pedidos_compra where id = c.pedido_id and estado = 'anulado') then raise exception 'El pedido está anulado.'; end if;
  if p_aprobadas is null or p_aprobadas < 0 or p_aprobadas > c.reposicion_por_revisar then raise exception 'La cantidad aprobada no es válida.'; end if;
  v_mal := c.reposicion_por_revisar - p_aprobadas;
  if v_mal > 0 and length(trim(coalesce(p_motivo, ''))) = 0 then raise exception 'Escribí qué tienen las falladas.'; end if;
  if p_aprobadas > 0 then
    if v_fecha > v_hoy then raise exception 'La fecha de stock no puede ser futura.'; end if;
    if v_fecha < c.reposicion_fecha and length(v_nota) < 5 then raise exception 'La fecha es anterior a la llegada: escribí la justificación.'; end if;
  end if;
  v_cierra := c.repuestas + p_aprobadas >= c.rechazadas;
  update controles_calidad set repuestas = repuestas + p_aprobadas, reposicion_por_revisar = 0,
    reclamo = case when v_cierra then 'repuesto' else 'abierto' end, resuelto_at = case when v_cierra then now() end,
    reclamo_nota = case when v_mal > 0 then left('Reposición fallada (' || trim_scale(v_mal) || '): ' || trim(p_motivo), 300) else reclamo_nota end,
    fecha_nota = case when p_aprobadas > 0 and v_fecha < c.reposicion_fecha then v_nota else fecha_nota end
  where id = c.id;
  if p_aprobadas > 0 then
    perform ingresar_item(c.pedido_item_id, p_aprobadas);
    if v_fecha < v_hoy then
      -- Solo el ingreso recién hecho (los anteriores conservan su fecha).
      update movimientos_stock set fecha = (v_fecha + time '12:00') at time zone 'America/Argentina/Buenos_Aires'
      where pedido_item_id = c.pedido_item_id and tipo = 'ingreso_compra' and fecha = now();
    end if;
  end if;
end $$;
revoke all on function public.controlar_reposicion(uuid, numeric, text, date, text), public.reposicion_sin_controlar() from public, anon;
grant execute on function public.controlar_reposicion(uuid, numeric, text, date, text) to authenticated;
