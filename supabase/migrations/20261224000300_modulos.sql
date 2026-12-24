-- Funciones y vistas para pedidos, recetas, impuestos, miembros, auditoría y dashboard.

-- ───────────── Guardar pedido completo (atómico) ─────────────
create or replace function public.guardar_pedido(p_id uuid, p_data jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_org uuid := (p_data->>'org_id')::uuid;
        v_id uuid := p_id; v_estado text; it jsonb; im jsonb;
        v_prov uuid := (p_data->>'proveedor_id')::uuid;
begin
  if v_org is null or not puede_escribir(v_org) then raise exception 'No tenés permiso para cargar pedidos.'; end if;
  if not exists (select 1 from proveedores where id = v_prov and org_id = v_org) then
    raise exception 'El proveedor no existe en tu empresa.';
  end if;

  if v_id is null then
    insert into pedidos_compra (org_id, proveedor_id, fecha, condicion_iva, envio_proveedor, otros_cargos, observaciones)
    values (v_org, v_prov, coalesce((p_data->>'fecha')::date, current_date), nullif(p_data->>'condicion_iva',''),
            coalesce((p_data->>'envio_proveedor')::numeric, 0), coalesce((p_data->>'otros_cargos')::numeric, 0),
            nullif(p_data->>'observaciones',''))
    returning id into v_id;
  else
    select estado into v_estado from pedidos_compra where id = v_id and org_id = v_org for update;
    if v_estado is null then raise exception 'El pedido no existe.'; end if;
    if v_estado in ('recibido','anulado') then raise exception 'Un pedido % no se puede modificar.', v_estado; end if;
    update pedidos_compra set proveedor_id = v_prov,
      fecha = coalesce((p_data->>'fecha')::date, fecha), condicion_iva = nullif(p_data->>'condicion_iva',''),
      envio_proveedor = coalesce((p_data->>'envio_proveedor')::numeric, 0),
      otros_cargos = coalesce((p_data->>'otros_cargos')::numeric, 0),
      observaciones = nullif(p_data->>'observaciones','')
    where id = v_id;
    delete from pedido_items where pedido_id = v_id;
    delete from impuestos_pedido where pedido_id = v_id;
  end if;

  for it in select * from jsonb_array_elements(coalesce(p_data->'items', '[]'::jsonb)) loop
    insert into pedido_items (org_id, pedido_id, producto_id, codigo_proveedor, descripcion, color,
                              precio_unitario, cantidad, iva_alicuota, iva_recuperable)
    values (v_org, v_id,
            (select id from productos where id = nullif(it->>'producto_id','')::uuid and org_id = v_org),
            nullif(it->>'codigo_proveedor',''), it->>'descripcion', nullif(it->>'color',''),
            (it->>'precio_unitario')::numeric, (it->>'cantidad')::numeric,
            coalesce((it->>'iva_alicuota')::numeric, 0), coalesce((it->>'iva_recuperable')::boolean, true));
  end loop;

  for im in select * from jsonb_array_elements(coalesce(p_data->'impuestos', '[]'::jsonb)) loop
    insert into impuestos_pedido (org_id, pedido_id, tipo, descripcion, monto, recuperable, incluido_en_precio)
    values (v_org, v_id, im->>'tipo', nullif(im->>'descripcion',''), (im->>'monto')::numeric,
            coalesce((im->>'recuperable')::boolean, false), false);
  end loop;

  perform recalcular_pedido(v_id);
  return v_id;
end $$;
revoke all on function public.guardar_pedido(uuid, jsonb) from public, anon;
grant execute on function public.guardar_pedido(uuid, jsonb) to authenticated;

-- Al confirmar un pedido se genera el pago pendiente; al anularlo se anulan los pagos pendientes.
create or replace function public.trg_pedido_estado() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_plazo int;
begin
  if new.estado = 'confirmado' and old.estado = 'borrador' then
    select coalesce(plazo_pago_dias, 0) into v_plazo from proveedores where id = new.proveedor_id;
    if not exists (select 1 from pagos where pedido_id = new.id and estado <> 'anulado') then
      insert into pagos (org_id, proveedor_id, pedido_id, comprobante, monto, fecha_vencimiento)
      values (new.org_id, new.proveedor_id, new.id, 'Pedido #' || new.numero, new.total, new.fecha + coalesce(v_plazo, 0));
    end if;
  elsif new.estado = 'anulado' and old.estado <> 'anulado' then
    update pagos set estado = 'anulado' where pedido_id = new.id and estado = 'pendiente';
  end if;
  return new;
end $$;
create trigger pedidos_estado after update of estado on public.pedidos_compra
  for each row when (old.estado is distinct from new.estado) execute function public.trg_pedido_estado();

-- ───────────── Guardar receta completa (atómico, respeta RLS) ─────────────
create or replace function public.guardar_receta(p_id uuid, p_data jsonb) returns uuid
language plpgsql security invoker set search_path = public as $$
declare v_org uuid := (p_data->>'org_id')::uuid; v_id uuid := p_id; r jsonb;
begin
  if v_id is null then
    insert into recetas (org_id, producto_id, nombre, activa)
    values (v_org, (p_data->>'producto_id')::uuid, p_data->>'nombre', coalesce((p_data->>'activa')::boolean, true))
    returning id into v_id;
  else
    update recetas set producto_id = (p_data->>'producto_id')::uuid, nombre = p_data->>'nombre',
           activa = coalesce((p_data->>'activa')::boolean, true)
    where id = v_id and org_id = v_org;
    if not found then raise exception 'La receta no existe.'; end if;
    delete from receta_items where receta_id = v_id;
    delete from receta_costos where receta_id = v_id;
  end if;
  for r in select * from jsonb_array_elements(coalesce(p_data->'items', '[]'::jsonb)) loop
    insert into receta_items (org_id, receta_id, insumo_id, cantidad_por_unidad, merma_pct)
    values (v_org, v_id, (r->>'insumo_id')::uuid, (r->>'cantidad_por_unidad')::numeric, coalesce((r->>'merma_pct')::numeric, 0));
  end loop;
  for r in select * from jsonb_array_elements(coalesce(p_data->'costos', '[]'::jsonb)) loop
    insert into receta_costos (org_id, receta_id, tipo, descripcion, monto_por_unidad)
    values (v_org, v_id, r->>'tipo', nullif(r->>'descripcion',''), (r->>'monto_por_unidad')::numeric);
  end loop;
  return v_id;
end $$;
revoke all on function public.guardar_receta(uuid, jsonb) from public, anon;
grant execute on function public.guardar_receta(uuid, jsonb) to authenticated;

-- ───────────── Impuestos por mes ─────────────
create view public.v_impuestos_mensual with (security_invoker = true) as
select t.org_id, date_trunc('month', p.fecha)::date as mes, t.tipo, t.recuperable, sum(t.monto) as monto
from public.impuestos_pedido t join public.pedidos_compra p on p.id = t.pedido_id
where p.estado not in ('borrador','anulado') group by 1,2,3,4
union all
select i.org_id, date_trunc('month', p.fecha)::date, 'iva', i.iva_recuperable,
       sum((i.precio_unitario - i.precio_unitario / (1 + i.iva_alicuota / 100)) * i.cantidad)
from public.pedido_items i join public.pedidos_compra p on p.id = i.pedido_id
where p.estado not in ('borrador','anulado') and i.iva_alicuota > 0 group by 1,2,4;
grant select on public.v_impuestos_mensual to authenticated;

-- ───────────── Miembros ─────────────
create or replace function public.miembros_de(p_org uuid)
returns table (user_id uuid, email text, nombre text, rol text)
language sql stable security definer set search_path = public as $$
  select m.user_id, u.email::text, pr.nombre_completo, m.rol
  from memberships m join auth.users u on u.id = m.user_id left join profiles pr on pr.id = m.user_id
  where m.org_id = p_org and puede_leer(p_org) order by m.created_at $$;
revoke all on function public.miembros_de(uuid) from public, anon;
grant execute on function public.miembros_de(uuid) to authenticated;

create or replace function public.agregar_miembro(p_org uuid, p_email text, p_rol text) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid;
begin
  if not es_admin(p_org) then raise exception 'Solo los administradores pueden agregar miembros.'; end if;
  if p_rol not in ('admin','operator','viewer') then raise exception 'Rol inválido.'; end if;
  select id into v_uid from auth.users where lower(email) = lower(trim(p_email));
  if v_uid is null then raise exception 'No existe una cuenta con ese email. Pedile que se registre primero.'; end if;
  insert into memberships (org_id, user_id, rol) values (p_org, v_uid, p_rol)
  on conflict (org_id, user_id) do update set rol = excluded.rol where memberships.rol <> 'owner';
end $$;
revoke all on function public.agregar_miembro(uuid, text, text) from public, anon;
grant execute on function public.agregar_miembro(uuid, text, text) to authenticated;

-- ───────────── Auditoría con autor ─────────────
create or replace function public.auditoria_reciente(p_org uuid, p_tabla text default null, p_limite int default 200)
returns table (id bigint, created_at timestamptz, autor text, tabla text, operacion text, registro_id uuid, cambios jsonb, posterior jsonb, anterior jsonb)
language sql stable security definer set search_path = public as $$
  select a.id, a.created_at, coalesce(pr.nombre_completo, u.email::text, 'Sistema'), a.tabla, a.operacion, a.registro_id,
         a.cambios, a.posterior, a.anterior
  from auditoria a left join auth.users u on u.id = a.user_id left join profiles pr on pr.id = a.user_id
  where a.org_id = p_org and puede_leer(p_org) and (p_tabla is null or a.tabla = p_tabla)
  order by a.id desc limit least(p_limite, 500) $$;
revoke all on function public.auditoria_reciente(uuid, text, int) from public, anon;
grant execute on function public.auditoria_reciente(uuid, text, int) to authenticated;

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
                    select jsonb_build_object('label', coalesce(rc.descripcion, initcap(replace(rc.tipo, '_', ' '))), 'value', rc.monto_por_unidad)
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
