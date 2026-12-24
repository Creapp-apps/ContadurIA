-- Producir: consume insumos (con merma) y da de alta el producto terminado a su costo real.
create or replace function public.producir(p_receta uuid, p_cantidad numeric) returns uuid
language plpgsql security invoker set search_path = public as $$
declare r recetas%rowtype; v_orden uuid; v_unit numeric; v_falta text; it record;
begin
  if p_cantidad is null or p_cantidad <= 0 then raise exception 'La cantidad a producir debe ser mayor a cero.'; end if;
  select * into r from recetas where id = p_receta;
  if not found then raise exception 'La receta no existe.'; end if;
  if not r.activa then raise exception 'La receta está inactiva.'; end if;

  select string_agg(i.nombre || ' (faltan ' || round(ri.cantidad_por_unidad * (1 + ri.merma_pct / 100) * p_cantidad - coalesce(s.stock, 0), 2) || ' ' || i.unidad || ')', ', ')
    into v_falta
  from receta_items ri join productos i on i.id = ri.insumo_id left join v_stock_actual s on s.producto_id = i.id
  where ri.receta_id = p_receta and coalesce(s.stock, 0) < ri.cantidad_por_unidad * (1 + ri.merma_pct / 100) * p_cantidad;
  if v_falta is not null then raise exception 'Stock insuficiente: %', v_falta; end if;

  select costo_unitario into v_unit from v_costo_receta where receta_id = p_receta;
  insert into ordenes_produccion (org_id, receta_id, cantidad, costo_unitario, costo_total, estado)
  values (r.org_id, p_receta, p_cantidad, v_unit, round(v_unit * p_cantidad, 2), 'terminada') returning id into v_orden;

  for it in select ri.insumo_id, ri.cantidad_por_unidad * (1 + ri.merma_pct / 100) * p_cantidad as qty, i.costo_actual
            from receta_items ri join productos i on i.id = ri.insumo_id where ri.receta_id = p_receta loop
    insert into movimientos_stock (org_id, producto_id, tipo, cantidad, costo_unitario, orden_produccion_id, nota)
    values (r.org_id, it.insumo_id, 'consumo_produccion', -it.qty, it.costo_actual, v_orden, 'Producción ' || r.nombre);
  end loop;
  insert into movimientos_stock (org_id, producto_id, tipo, cantidad, costo_unitario, orden_produccion_id, nota)
  values (r.org_id, r.producto_id, 'ingreso_produccion', p_cantidad, v_unit, v_orden, 'Producción ' || r.nombre);
  update productos set costo_actual = round(v_unit, 4) where id = r.producto_id;
  return v_orden;
end $$;
revoke all on function public.producir(uuid, numeric) from public, anon;
grant execute on function public.producir(uuid, numeric) to authenticated;
