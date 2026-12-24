-- Etiquetas de costos adicionales: 'Mano de obra' en vez de 'Mano De Obra'.
-- ───────────── Resumen del dashboard ─────────────
create or replace function public.dashboard_resumen(p_org uuid) returns jsonb
language plpgsql stable security invoker set search_path = public as $$
declare v jsonb; v_rec uuid;
begin
  if not puede_leer(p_org) then raise exception 'Sin acceso.'; end if;
  select id into v_rec from recetas where org_id = p_org and activa order by created_at limit 1;
  select jsonb_build_object(
    'compras_mes', coalesce((select sum(total) from pedidos_compra where org_id = p_org and estado in ('confirmado','en_camino','recibido')
                              and date_trunc('month', fecha) = date_trunc('month', current_date)), 0),
    'compras_mes_anterior', coalesce((select sum(total) from pedidos_compra where org_id = p_org and estado in ('confirmado','en_camino','recibido')
                              and date_trunc('month', fecha) = date_trunc('month', current_date) - interval '1 month'), 0),
    'deuda', coalesce((select sum(monto) from pagos where org_id = p_org and estado = 'pendiente'), 0),
    'vencen_semana', (select count(*) from pagos where org_id = p_org and estado = 'pendiente' and fecha_vencimiento <= current_date + 7),
    'serie', (select jsonb_agg(jsonb_build_object('mes', to_char(m, 'YYYY-MM'),
              'compras', coalesce((select sum(total) from pedidos_compra where org_id = p_org and estado in ('confirmado','en_camino','recibido') and date_trunc('month', fecha) = m), 0),
              'pagos', coalesce((select sum(monto) from pagos where org_id = p_org and estado = 'pagado' and date_trunc('month', fecha_pago) = m), 0)) order by m)
              from generate_series(date_trunc('month', current_date) - interval '11 months', date_trunc('month', current_date), interval '1 month') m),
    'receta', (select jsonb_build_object('id', r.id, 'nombre', r.nombre, 'producto', pr.nombre, 'precio_venta', pr.precio_venta,
                'costo_insumos', c.costo_insumos, 'costo_adicional', c.costo_adicional, 'costo_unitario', c.costo_unitario,
                'desglose', coalesce((select jsonb_agg(d order by (d->>'value')::numeric desc) from (
                    select jsonb_build_object('label', i.nombre, 'value', round(ri.cantidad_por_unidad * (1 + ri.merma_pct/100) * i.costo_actual, 2)) d
                    from receta_items ri join productos i on i.id = ri.insumo_id where ri.receta_id = r.id
                    union all
                    select jsonb_build_object('label', coalesce(rc.descripcion, upper(left(replace(rc.tipo, '_', ' '), 1)) || substr(replace(rc.tipo, '_', ' '), 2)), 'value', rc.monto_por_unidad)
                    from receta_costos rc where rc.receta_id = r.id) x), '[]'::jsonb))
               from recetas r join productos pr on pr.id = r.producto_id join v_costo_receta c on c.receta_id = r.id where r.id = v_rec),
    'proveedores', coalesce((select jsonb_agg(x) from (
        select jsonb_build_object('nombre', pv.nombre, 'total', sum(p.total)) x from pedidos_compra p join proveedores pv on pv.id = p.proveedor_id
        where p.org_id = p_org and p.estado in ('confirmado','en_camino','recibido') and p.fecha >= current_date - 365
        group by pv.nombre order by sum(p.total) desc limit 3) t), '[]'::jsonb),
    'pedidos', coalesce((select jsonb_agg(x) from (
        select jsonb_build_object('numero', p.numero, 'proveedor', pv.nombre, 'estado', p.estado) x from pedidos_compra p
        join proveedores pv on pv.id = p.proveedor_id where p.org_id = p_org order by p.created_at desc limit 3) t), '[]'::jsonb),
    'vencimientos', coalesce((select jsonb_agg(x) from (
        select jsonb_build_object('proveedor', pv.nombre, 'monto', g.monto, 'fecha', g.fecha_vencimiento, 'dias', g.fecha_vencimiento - current_date) x
        from pagos g join proveedores pv on pv.id = g.proveedor_id where g.org_id = p_org and g.estado = 'pendiente'
        order by g.fecha_vencimiento limit 4) t), '[]'::jsonb),
    'iva_credito_mes', coalesce((select sum(monto) from v_impuestos_mensual where org_id = p_org and tipo = 'iva' and recuperable and mes = date_trunc('month', current_date)::date), 0),
    'percepciones_mes', coalesce((select sum(monto) from v_impuestos_mensual where org_id = p_org and tipo <> 'iva' and mes = date_trunc('month', current_date)::date), 0)
  ) into v;
  return v;
end $$;
revoke all on function public.dashboard_resumen(uuid) from public, anon;
grant execute on function public.dashboard_resumen(uuid) to authenticated;
