-- Reposición parcial de un reclamo y pase de lo fallado a un stock de liquidación (producto aparte, «2da selección»).
alter table public.controles_calidad add column if not exists repuestas numeric(14,3) not null default 0 check (repuestas >= 0);
alter table public.controles_calidad add column if not exists en_fallado numeric(14,3) not null default 0 check (en_fallado >= 0);
alter table public.controles_calidad drop constraint if exists controles_repuestas_tope;
alter table public.controles_calidad add constraint controles_repuestas_tope check (repuestas <= rechazadas);
update public.controles_calidad set repuestas = rechazadas where reclamo = 'repuesto' and repuestas = 0;
update public.controles_calidad set en_fallado = rechazadas where destino = 'fallado' and en_fallado = 0;

alter table public.productos add column if not exists liquidacion boolean not null default false;

alter table public.reclamo_salidas add column if not exists pedido_id uuid references public.pedidos_compra(id) on delete cascade;
alter table public.reclamo_salidas add column if not exists producto_id uuid references public.productos(id);
alter table public.reclamo_salidas drop constraint if exists reclamo_salidas_tipo_check;
alter table public.reclamo_salidas add constraint reclamo_salidas_tipo_check check (tipo in ('vendido','regalado','descartado','liquidacion'));
alter table public.reclamo_salidas drop constraint if exists reclamo_salidas_nota_check;
alter table public.reclamo_salidas add constraint reclamo_salidas_nota_check check (length(nota) <= 400);
update public.reclamo_salidas s set pedido_id = c.pedido_id from public.controles_calidad c where c.id = s.control_id and s.pedido_id is null;

drop function if exists public.resolver_reclamo(uuid, text, text, text, numeric, date, text, numeric);
create or replace function public.resolver_reclamo(p_control uuid, p_resultado text, p_nota text default '', p_destino text default null,
  p_monto numeric default null, p_fecha date default null, p_medio text default '', p_envio numeric default 0, p_cantidad numeric default null) returns void
language plpgsql security definer set search_path = public as $$
declare c record; v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date; v_pend numeric; v_cant numeric; v_cierra boolean;
begin
  select * into c from controles_calidad where id = p_control for update;
  if c.id is null or not puede_escribir(c.org_id) then raise exception 'No tenés permiso para este reclamo.'; end if;
  if c.reclamo is distinct from 'abierto' then raise exception 'Ese reclamo ya está cerrado.'; end if;
  if p_resultado not in ('repuesto','reintegrado','perdida') then raise exception 'Resultado inválido.'; end if;
  if exists (select 1 from pedidos_compra where id = c.pedido_id and estado = 'anulado') then raise exception 'El pedido está anulado.'; end if;
  if p_resultado = 'reintegrado' and p_destino is not null and coalesce(p_monto, 0) <= 0 then raise exception 'Cargá cuánto te devolvieron.'; end if;
  if p_fecha > v_hoy then raise exception 'La fecha de la devolución no puede ser futura.'; end if;
  v_pend := c.rechazadas - c.repuestas;
  -- Solo la reposición puede ser parcial: el resto cierra todo lo que queda.
  v_cant := case when p_resultado = 'repuesto' then coalesce(p_cantidad, v_pend) else v_pend end;
  if v_cant <= 0 or v_cant > v_pend then raise exception 'Quedan % en reclamo.', trim_scale(v_pend); end if;
  v_cierra := v_cant = v_pend;
  update controles_calidad set reclamo = case when v_cierra then p_resultado else 'abierto' end,
    reclamo_nota = nullif(trim(p_nota), ''), resuelto_at = case when v_cierra then now() end,
    repuestas = repuestas + case when p_resultado = 'repuesto' then v_cant else 0 end,
    destino = p_destino, en_fallado = en_fallado + case when p_destino = 'fallado' then v_cant else 0 end,
    reintegro_monto = case when p_resultado = 'reintegrado' then p_monto end,
    reintegro_fecha = case when p_resultado = 'reintegrado' then coalesce(p_fecha, v_hoy) end,
    reintegro_medio = case when p_resultado = 'reintegrado' then nullif(left(trim(p_medio), 60), '') end,
    envio_devolucion = envio_devolucion + case when p_destino = 'devuelto' then greatest(coalesce(p_envio, 0), 0) else 0 end
  where id = c.id;
  if p_resultado = 'repuesto' then perform ingresar_item(c.pedido_item_id, v_cant); end if;
end $$;

create or replace function public.salida_fallado(p_control uuid, p_tipo text, p_cantidad numeric, p_monto numeric default 0, p_fecha date default null, p_nota text default '') returns void
language plpgsql security definer set search_path = public as $$
declare c record; v_usado numeric; v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  select * into c from controles_calidad where id = p_control for update;
  if c.id is null or not puede_escribir(c.org_id) then raise exception 'No tenés permiso para este stock.'; end if;
  if p_tipo not in ('vendido','regalado','descartado') then raise exception 'Salida inválida.'; end if;
  select coalesce(sum(cantidad), 0) into v_usado from reclamo_salidas where control_id = c.id;
  if p_cantidad is null or p_cantidad <= 0 or p_cantidad > c.en_fallado - v_usado then raise exception 'Quedan % en fallado.', trim_scale(c.en_fallado - v_usado); end if;
  if p_tipo = 'vendido' and coalesce(p_monto, 0) <= 0 then raise exception 'Cargá por cuánto lo vendiste.'; end if;
  if p_fecha > v_hoy then raise exception 'La fecha no puede ser futura.'; end if;
  insert into reclamo_salidas (org_id, control_id, pedido_id, tipo, cantidad, monto, fecha, nota)
  values (c.org_id, c.id, c.pedido_id, p_tipo, p_cantidad, case when p_tipo = 'vendido' then p_monto else 0 end, coalesce(p_fecha, v_hoy), nullif(left(trim(p_nota), 200), ''));
end $$;

-- Lo fallado que se va a vender igual entra a un producto aparte: el stock sano no se mezcla.
create or replace function public.pasar_a_liquidacion(p_control uuid, p_cantidad numeric, p_motivo text, p_precio numeric default null) returns void
language plpgsql security definer set search_path = public as $$
declare c record; v_usado numeric; v_motivo text := left(trim(coalesce(p_motivo, '')), 400); v_nombre text; v_color text; v_prod uuid; v_num integer;
begin
  select * into c from controles_calidad where id = p_control for update;
  if c.id is null or not puede_escribir(c.org_id) then raise exception 'No tenés permiso para este stock.'; end if;
  if length(v_motivo) < 10 then raise exception 'Escribí el detalle del motivo (al menos 10 letras).'; end if;
  select coalesce(sum(cantidad), 0) into v_usado from reclamo_salidas where control_id = c.id;
  if p_cantidad is null or p_cantidad <= 0 or p_cantidad > c.en_fallado - v_usado then raise exception 'Quedan % en fallado.', trim_scale(c.en_fallado - v_usado); end if;
  select color into v_color from pedido_items where id = c.pedido_item_id;
  select numero into v_num from pedidos_compra where id = c.pedido_id;
  v_nombre := trim(c.descripcion) || ' (2da selección)';
  select id into v_prod from productos where org_id = c.org_id and liquidacion and lower(trim(nombre)) = lower(v_nombre)
    and coalesce(lower(trim(color)), '') = coalesce(lower(trim(v_color)), '') limit 1;
  if v_prod is null then
    insert into productos (org_id, sku, nombre, color, tipo, liquidacion) values (c.org_id, 'LIQ', v_nombre, v_color, 'producto_terminado', true) returning id into v_prod;
  end if;
  update productos set activo = true, precio_venta = coalesce(nullif(p_precio, 0), precio_venta) where id = v_prod;
  -- Costo cero: esas unidades ya se contaron como pérdida o el proveedor devolvió la plata.
  insert into movimientos_stock (org_id, producto_id, tipo, cantidad, costo_unitario, nota)
  values (c.org_id, v_prod, 'ajuste', p_cantidad, 0, 'Liquidación · Pedido #' || lpad(v_num::text, 5, '0') || ': ' || v_motivo);
  insert into reclamo_salidas (org_id, control_id, pedido_id, producto_id, tipo, cantidad, fecha, nota)
  values (c.org_id, c.id, c.pedido_id, v_prod, 'liquidacion', p_cantidad, (now() at time zone 'America/Argentina/Buenos_Aires')::date, v_motivo);
end $$;

create or replace function public.borrar_salida_fallado(p_salida uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s record; v_stock numeric;
begin
  select * into s from reclamo_salidas where id = p_salida for update;
  if s.id is null or not puede_escribir(s.org_id) then raise exception 'No tenés permiso para borrar esta salida.'; end if;
  if s.tipo = 'liquidacion' then
    perform 1 from productos where id = s.producto_id for update;
    select coalesce(sum(cantidad), 0) into v_stock from movimientos_stock where producto_id = s.producto_id;
    if v_stock < s.cantidad then raise exception 'Ya no quedan esas unidades en liquidación (se vendieron).'; end if;
    insert into movimientos_stock (org_id, producto_id, tipo, cantidad, costo_unitario, nota)
    values (s.org_id, s.producto_id, 'ajuste', -s.cantidad, 0, 'Se deshizo un pase a liquidación');
  end if;
  delete from reclamo_salidas where id = s.id;
end $$;

-- Un pedido con unidades en liquidación no se elimina sin deshacer antes ese pase.
create or replace function public.trg_pedido_con_liquidacion() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from reclamo_salidas where pedido_id = new.id and tipo = 'liquidacion') then
    raise exception 'Tiene unidades en liquidación: deshacé ese pase antes de eliminarlo.';
  end if;
  return new;
end $$;
revoke all on function public.trg_pedido_con_liquidacion() from public, anon, authenticated;
drop trigger if exists pedido_con_liquidacion on public.pedidos_compra;
create trigger pedido_con_liquidacion before update of estado on public.pedidos_compra
  for each row when (new.estado = 'anulado' and old.estado is distinct from 'anulado') execute function public.trg_pedido_con_liquidacion();

revoke all on function public.resolver_reclamo(uuid, text, text, text, numeric, date, text, numeric, numeric), public.pasar_a_liquidacion(uuid, numeric, text, numeric) from public, anon;
grant execute on function public.resolver_reclamo(uuid, text, text, text, numeric, date, text, numeric, numeric), public.pasar_a_liquidacion(uuid, numeric, text, numeric) to authenticated;
