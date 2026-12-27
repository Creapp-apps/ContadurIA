-- Corregir un reclamo abierto (se contó mal). La diferencia entra al stock o sale de él.
create or replace function public.editar_reclamo(p_control uuid, p_rechazadas numeric, p_motivo text default '') returns void
language plpgsql security definer set search_path = public as $$
declare c record; v_dif numeric; v_prod uuid; v_costo numeric; v_stock numeric;
begin
  select * into c from controles_calidad where id = p_control for update;
  if c.id is null or not puede_escribir(c.org_id) then raise exception 'No tenés permiso para este reclamo.'; end if;
  if c.reclamo is distinct from 'abierto' then raise exception 'Ese reclamo ya está cerrado.'; end if;
  if exists (select 1 from pedidos_compra where id = c.pedido_id and estado = 'anulado') then raise exception 'El pedido está anulado.'; end if;
  if p_rechazadas is null or p_rechazadas < 0 or p_rechazadas > c.cantidad then raise exception 'La cantidad no es válida.'; end if;
  if p_rechazadas > 0 and length(trim(coalesce(p_motivo, ''))) = 0 then raise exception 'Escribí qué tienen las falladas.'; end if;

  v_dif := c.rechazadas - p_rechazadas;          -- positivo: vuelven al stock
  update controles_calidad set rechazadas = p_rechazadas, aprobadas = c.cantidad - p_rechazadas,
    motivo = case when p_rechazadas > 0 then trim(p_motivo) end, reclamo = case when p_rechazadas > 0 then 'abierto' end
  where id = c.id;

  if v_dif > 0 then
    perform ingresar_item(c.pedido_item_id, v_dif);
  elsif v_dif < 0 then
    select producto_id, costo_unitario into v_prod, v_costo from movimientos_stock
      where pedido_item_id = c.pedido_item_id and tipo = 'ingreso_compra' limit 1;
    select coalesce(sum(cantidad), 0) into v_stock from movimientos_stock where producto_id = v_prod;
    if v_prod is null or v_stock < -v_dif then raise exception 'Ya no quedan esas unidades en stock.'; end if;
    -- Mismo tipo y mismo ítem, en negativo: así eliminar el pedido sigue cuadrando.
    insert into movimientos_stock (org_id, producto_id, tipo, cantidad, costo_unitario, pedido_item_id, nota)
    values (c.org_id, v_prod, 'ingreso_compra', v_dif, v_costo, c.pedido_item_id, 'Corrección de reclamo');
  end if;
end $$;
revoke all on function public.editar_reclamo(uuid, numeric, text) from public, anon;
grant execute on function public.editar_reclamo(uuid, numeric, text) to authenticated;

-- "Pérdida": el proveedor no reconoce la falla. Se cierra el reclamo, no entra stock y queda anotado.
alter table public.controles_calidad drop constraint if exists controles_calidad_reclamo_check;
alter table public.controles_calidad add constraint controles_calidad_reclamo_check check (reclamo in ('abierto','repuesto','reintegrado','perdida'));

create or replace function public.resolver_reclamo(p_control uuid, p_resultado text, p_nota text default '') returns void
language plpgsql security definer set search_path = public as $$
declare c record;
begin
  select * into c from controles_calidad where id = p_control for update;
  if c.id is null or not puede_escribir(c.org_id) then raise exception 'No tenés permiso para este reclamo.'; end if;
  if c.reclamo is distinct from 'abierto' then raise exception 'Ese reclamo ya está cerrado.'; end if;
  if p_resultado not in ('repuesto','reintegrado','perdida') then raise exception 'Resultado inválido.'; end if;
  if exists (select 1 from pedidos_compra where id = c.pedido_id and estado = 'anulado') then raise exception 'El pedido está anulado.'; end if;
  update controles_calidad set reclamo = p_resultado, reclamo_nota = nullif(trim(p_nota), ''), resuelto_at = now() where id = c.id;
  if p_resultado = 'repuesto' then perform ingresar_item(c.pedido_item_id, c.rechazadas); end if;
end $$;
