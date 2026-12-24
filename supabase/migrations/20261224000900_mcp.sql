-- Conexión MCP: agentes de IA (Claude, ChatGPT, Cursor, Codex…) que consultan ContadurIA con la identidad de una persona.
--
-- Diseño sin service_role: el agente no tiene sesión de Supabase. Su token (opaco, se guarda solo el hash)
-- identifica una conexión; las funciones mcp_* (security definer) validan el token y consultan ÚNICAMENTE la
-- empresa de esa conexión, con el rol vigente de la persona. Esta primera versión es de solo lectura.

alter table organizations
  add column if not exists mcp_activo boolean not null default false,
  add column if not exists mcp_activado_por uuid,
  add column if not exists mcp_activado_at timestamptz,
  add column if not exists mcp_aviso_version text;

create table if not exists mcp_connections (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  user_id uuid not null,
  kind text not null check (kind in ('oauth', 'token')),
  label text not null check (char_length(label) between 1 and 60),
  client_name text,
  status text not null default 'pendiente' check (status in ('pendiente', 'activa', 'revocada', 'vencida')),
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  pending_expires_at timestamptz,
  authorized_at timestamptz,
  expires_at timestamptz,
  consent_version text,
  auth_ip text,
  auth_user_agent text,
  last_used_at timestamptz,
  last_used_ip text,
  last_client text,
  request_count integer not null default 0,
  ended_at timestamptz,
  end_reason text check (end_reason is null or end_reason in ('manual', 'admin', 'desactivado', 'vida_maxima', 'inactividad', 'rol')),
  ended_by uuid
);
create index if not exists mcp_connections_org_idx on mcp_connections (org_id, status, created_at desc);
create index if not exists mcp_connections_user_idx on mcp_connections (user_id, status);

create table if not exists mcp_audit (
  id bigint generated always as identity primary key,
  org_id uuid not null references organizations(id) on delete cascade,
  connection_id uuid not null references mcp_connections(id) on delete cascade,
  user_id uuid not null,
  tool text not null,
  args_summary jsonb not null default '{}'::jsonb,
  result text not null check (result in ('ok', 'error')),
  row_count integer not null default 0,
  duration_ms integer not null default 0,
  ip text,
  at timestamptz not null default now()
);
create index if not exists mcp_audit_org_idx on mcp_audit (org_id, at desc);

alter table mcp_connections enable row level security;
alter table mcp_audit enable row level security;
create policy leer on mcp_connections for select using (user_id = auth.uid() or es_admin(org_id));
create policy leer on mcp_audit for select using (user_id = auth.uid() or es_admin(org_id));

-- Las tablas solo se leen (y sin el hash del token); todo cambio pasa por las funciones de abajo.
revoke all on mcp_connections, mcp_audit from anon, authenticated, public;
grant select (id, org_id, user_id, kind, label, client_name, status, created_at, authorized_at, expires_at, consent_version,
  last_used_at, last_used_ip, last_client, request_count, ended_at, end_reason, ended_by) on mcp_connections to authenticated;
grant select on mcp_audit to authenticated;

-- ---------------------------------------------------------------------------------------------------------
-- Alta de conexiones (con la sesión de la persona)
-- ---------------------------------------------------------------------------------------------------------
create or replace function mcp_org_de(p_user uuid) returns uuid language sql stable security definer set search_path = public as $$
  select org_id from memberships where user_id = p_user order by created_at limit 1
$$;
revoke execute on function mcp_org_de(uuid) from public, anon, authenticated;

create or replace function mcp_crear_conexion(p_label text, p_client_name text, p_token_hash text, p_consent text, p_ip text, p_ua text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_org uuid := mcp_org_de(auth.uid()); v_id uuid;
begin
  if auth.uid() is null or v_org is null then raise exception 'sin_sesion'; end if;
  if not (select mcp_activo from organizations where id = v_org) then raise exception 'mcp_apagado'; end if;
  if (select count(*) from mcp_connections where user_id = auth.uid() and status in ('pendiente', 'activa')
        and (expires_at is null or expires_at > now())) >= 10 then raise exception 'demasiadas'; end if;
  insert into mcp_connections (org_id, user_id, kind, label, client_name, token_hash, pending_expires_at, consent_version, auth_ip, auth_user_agent)
  values (v_org, auth.uid(), 'oauth', left(coalesce(nullif(trim(p_label), ''), 'Agente'), 60), left(p_client_name, 60), p_token_hash,
          now() + interval '2 minutes', p_consent, left(p_ip, 80), left(p_ua, 300))
  returning id into v_id;
  return v_id;
end $$;

-- Activa una conexión pendiente al canjear el código OAuth. Solo sirve con el token correcto, y una sola vez.
create or replace function mcp_activar(p_token text) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid;
begin
  update mcp_connections set status = 'activa', authorized_at = now(), expires_at = now() + interval '30 days', pending_expires_at = null
   where token_hash = encode(digest(p_token, 'sha256'), 'hex') and status = 'pendiente' and pending_expires_at > now()
  returning id into v_id;
  if v_id is null then return jsonb_build_object('ok', false); end if;
  return jsonb_build_object('ok', true, 'expires_in', 30 * 86400);
end $$;

-- Token personal, para clientes que no hacen OAuth: se genera acá, se devuelve una sola vez y queda activo de inmediato.
create or replace function mcp_crear_token(p_label text, p_consent text, p_ip text, p_ua text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_org uuid := mcp_org_de(auth.uid()); v_tok text; v_id uuid;
begin
  if auth.uid() is null or v_org is null then raise exception 'sin_sesion'; end if;
  if not (select mcp_activo from organizations where id = v_org) then raise exception 'mcp_apagado'; end if;
  if (select count(*) from mcp_connections where user_id = auth.uid() and status in ('pendiente', 'activa')
        and (expires_at is null or expires_at > now())) >= 10 then raise exception 'demasiadas'; end if;
  v_tok := 'cmcp_' || encode(gen_random_bytes(32), 'hex');
  insert into mcp_connections (org_id, user_id, kind, label, token_hash, status, authorized_at, expires_at, consent_version, auth_ip, auth_user_agent)
  values (v_org, auth.uid(), 'token', left(coalesce(nullif(trim(p_label), ''), 'Token personal'), 60), encode(digest(v_tok, 'sha256'), 'hex'),
          'activa', now(), now() + interval '30 days', p_consent, left(p_ip, 80), left(p_ua, 300))
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'token', v_tok);
end $$;

-- ---------------------------------------------------------------------------------------------------------
-- Revocación y encendido
-- ---------------------------------------------------------------------------------------------------------
create or replace function mcp_revocar(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare c mcp_connections;
begin
  select * into c from mcp_connections where id = p_id;
  if not found then raise exception 'no_encontrada'; end if;
  if c.user_id <> auth.uid() and not es_admin(c.org_id) then raise exception 'sin_permiso'; end if;
  update mcp_connections set status = 'revocada', ended_at = now(), ended_by = auth.uid(),
    end_reason = case when c.user_id = auth.uid() then 'manual' else 'admin' end
   where id = p_id and status in ('pendiente', 'activa');
end $$;

create or replace function mcp_revocar_todas(p_solo_mias boolean) returns integer language plpgsql security definer set search_path = public as $$
declare v_org uuid := mcp_org_de(auth.uid()); n integer;
begin
  if auth.uid() is null or v_org is null then raise exception 'sin_sesion'; end if;
  if not p_solo_mias and not es_admin(v_org) then raise exception 'sin_permiso'; end if;
  update mcp_connections set status = 'revocada', ended_at = now(), ended_by = auth.uid(), end_reason = case when p_solo_mias then 'manual' else 'admin' end
   where org_id = v_org and status in ('pendiente', 'activa') and (not p_solo_mias or user_id = auth.uid());
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function mcp_configurar(p_activo boolean, p_aviso text) returns void language plpgsql security definer set search_path = public as $$
declare v_org uuid := mcp_org_de(auth.uid());
begin
  if auth.uid() is null or v_org is null or not es_admin(v_org) then raise exception 'sin_permiso'; end if;
  if p_activo and coalesce(p_aviso, '') = '' then raise exception 'falta_aceptar'; end if;
  update organizations set mcp_activo = p_activo, mcp_activado_por = case when p_activo then auth.uid() else mcp_activado_por end,
    mcp_activado_at = case when p_activo then now() else mcp_activado_at end, mcp_aviso_version = case when p_activo then p_aviso else mcp_aviso_version end
   where id = v_org;
  if not p_activo then
    update mcp_connections set status = 'revocada', ended_at = now(), ended_by = auth.uid(), end_reason = 'desactivado'
     where org_id = v_org and status in ('pendiente', 'activa');
  end if;
end $$;

-- ---------------------------------------------------------------------------------------------------------
-- Herramientas de lectura. Siempre filtradas por la empresa de la conexión.
-- ---------------------------------------------------------------------------------------------------------
create or replace function mcp_herramienta(p_org uuid, p_tool text, p_args jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  lim int := least(greatest(coalesce(nullif(p_args->>'limite', '')::int, 25), 1), 100);
  buscar text := nullif(trim(coalesce(p_args->>'buscar', '')), '');
  r jsonb;
begin
  case p_tool
  when 'resumen_general' then
    select jsonb_build_object(
      'fecha', hoy,
      'proveedores_activos', (select count(*) from proveedores where org_id = p_org and estado = 'activo'),
      'pedidos_por_estado', coalesce((select jsonb_object_agg(estado, n) from (select estado, count(*) n from pedidos_compra where org_id = p_org group by estado) x), '{}'),
      'deuda_pendiente', coalesce((select sum(monto) from pagos where org_id = p_org and estado = 'pendiente'), 0),
      'pagos_vencidos', (select jsonb_build_object('cantidad', count(*), 'monto', coalesce(sum(monto), 0)) from pagos where org_id = p_org and estado = 'pendiente' and fecha_vencimiento < hoy),
      'vencen_en_7_dias', (select jsonb_build_object('cantidad', count(*), 'monto', coalesce(sum(monto), 0)) from pagos where org_id = p_org and estado = 'pendiente' and fecha_vencimiento between hoy and hoy + 7),
      'valor_inventario', coalesce((select sum(stock * costo_actual) from v_stock_actual where org_id = p_org), 0),
      'productos_bajo_minimo', (select count(*) from v_stock_actual where org_id = p_org and bajo_minimo),
      'producciones_ultimos_30_dias', (select jsonb_build_object('ordenes', count(*), 'unidades', coalesce(sum(cantidad), 0), 'costo_total', coalesce(sum(costo_total), 0)) from ordenes_produccion where org_id = p_org and fecha >= hoy - 30)
    ) into r;
  when 'listar_proveedores' then
    select coalesce(jsonb_agg(x order by x.codigo), '[]') into r from (
      select p.codigo, p.nombre, p.cuit, p.rubro, p.tipo, p.condicion_iva, p.estado, p.nombre_contacto, p.email, p.telefono, p.condicion_pago, p.plazo_pago_dias,
             coalesce((select sum(g.monto) from pagos g where g.proveedor_id = p.id and g.estado = 'pendiente'), 0) as deuda
        from proveedores p
       where p.org_id = p_org and (p_args->>'estado' is null or p.estado = p_args->>'estado')
         and (buscar is null or p.nombre ilike '%' || buscar || '%' or p.cuit ilike '%' || buscar || '%' or p.rubro ilike '%' || buscar || '%')
       order by p.codigo limit lim) x;
  when 'ver_proveedor' then
    select jsonb_build_object(
      'proveedor', to_jsonb(p) - 'id' - 'org_id',
      'deuda', coalesce((select sum(monto) from pagos where proveedor_id = p.id and estado = 'pendiente'), 0),
      'ultimos_pedidos', coalesce((select jsonb_agg(jsonb_build_object('numero', numero, 'fecha', fecha, 'estado', estado, 'total', total) order by numero desc) from (select * from pedidos_compra where proveedor_id = p.id order by numero desc limit 10) q), '[]'),
      'pagos_pendientes', coalesce((select jsonb_agg(jsonb_build_object('comprobante', comprobante, 'monto', monto, 'vence', fecha_vencimiento) order by fecha_vencimiento) from pagos where proveedor_id = p.id and estado = 'pendiente'), '[]')
    ) into r from proveedores p
     where p.org_id = p_org and ((p_args->>'codigo') is not null and p.codigo = (p_args->>'codigo')::bigint or (p_args->>'nombre') is not null and p.nombre ilike '%' || (p_args->>'nombre') || '%')
     order by p.codigo limit 1;
    if r is null then raise exception 'no_encontrado'; end if;
  when 'listar_pedidos' then
    select coalesce(jsonb_agg(x order by x.numero desc), '[]') into r from (
      select c.numero, c.fecha, c.estado, v.nombre as proveedor, c.subtotal_mercaderia, c.envio_proveedor, c.otros_cargos, c.impuestos_adicionales, c.total, c.fecha_recepcion
        from pedidos_compra c join proveedores v on v.id = c.proveedor_id
       where c.org_id = p_org and (p_args->>'estado' is null or c.estado = p_args->>'estado')
         and (p_args->>'desde' is null or c.fecha >= (p_args->>'desde')::date) and (p_args->>'hasta' is null or c.fecha <= (p_args->>'hasta')::date)
         and (buscar is null or v.nombre ilike '%' || buscar || '%')
       order by c.numero desc limit lim) x;
  when 'ver_pedido' then
    select jsonb_build_object(
      'pedido', to_jsonb(c) - 'id' - 'org_id' - 'proveedor_id' - 'created_by',
      'proveedor', (select nombre from proveedores where id = c.proveedor_id),
      'items', coalesce((select jsonb_agg(jsonb_build_object('descripcion', i.descripcion, 'cantidad', i.cantidad, 'precio_unitario', i.precio_unitario, 'iva_alicuota', i.iva_alicuota,
                   'iva_recuperable', i.iva_recuperable, 'subtotal', i.subtotal, 'costo_neto_unitario', i.costo_neto_unitario, 'costo_unitario_real', k.costo_unitario_real))
                   from pedido_items i left join v_pedido_items_costo_real k on k.item_id = i.id where i.pedido_id = c.id), '[]'),
      'impuestos', coalesce((select jsonb_agg(jsonb_build_object('tipo', tipo, 'descripcion', descripcion, 'base', base, 'alicuota', alicuota, 'monto', monto, 'recuperable', recuperable)) from impuestos_pedido where pedido_id = c.id), '[]'),
      'pagos', coalesce((select jsonb_agg(jsonb_build_object('comprobante', comprobante, 'monto', monto, 'estado', estado, 'vence', fecha_vencimiento, 'pagado', fecha_pago)) from pagos where pedido_id = c.id), '[]')
    ) into r from pedidos_compra c where c.org_id = p_org and c.numero = (p_args->>'numero')::bigint;
    if r is null then raise exception 'no_encontrado'; end if;
  when 'stock' then
    select coalesce(jsonb_agg(x order by x.nombre), '[]') into r from (
      select sku, nombre, unidad, stock, stock_minimo, bajo_minimo, costo_actual, round(stock * costo_actual, 2) as valor
        from v_stock_actual where org_id = p_org and (buscar is null or nombre ilike '%' || buscar || '%' or sku ilike '%' || buscar || '%')
         and (coalesce((p_args->>'solo_bajo_minimo')::boolean, false) is false or bajo_minimo)
       order by nombre limit lim) x;
  when 'costo_recetas' then
    select coalesce(jsonb_agg(jsonb_build_object('receta', k.nombre, 'costo_insumos', k.costo_insumos, 'costo_adicional', k.costo_adicional, 'costo_unitario', k.costo_unitario,
        'precio_venta', pr.precio_venta, 'margen_unitario', pr.precio_venta - k.costo_unitario,
        'insumos', (select coalesce(jsonb_agg(jsonb_build_object('insumo', ins.nombre, 'cantidad_por_unidad', ri.cantidad_por_unidad, 'merma_pct', ri.merma_pct, 'costo_actual', ins.costo_actual)), '[]')
                      from receta_items ri join productos ins on ins.id = ri.insumo_id where ri.receta_id = k.receta_id),
        'otros_costos', (select coalesce(jsonb_agg(jsonb_build_object('tipo', tipo, 'descripcion', descripcion, 'monto_por_unidad', monto_por_unidad)), '[]') from receta_costos where receta_id = k.receta_id))
      order by k.nombre), '[]') into r
      from v_costo_receta k left join productos pr on pr.id = k.producto_id
     where k.org_id = p_org and (buscar is null or k.nombre ilike '%' || buscar || '%');
  when 'listar_pagos' then
    select coalesce(jsonb_agg(x order by x.vence nulls last), '[]') into r from (
      select proveedor_nombre as proveedor, comprobante, monto, estado, fecha_vencimiento as vence, fecha_pago as pagado, medio, dias
        from v_pagos where org_id = p_org and (p_args->>'estado' is null or estado = p_args->>'estado')
         and (p_args->>'vencen_en_dias' is null or (estado = 'pendiente' and fecha_vencimiento <= hoy + (p_args->>'vencen_en_dias')::int))
         and (buscar is null or proveedor_nombre ilike '%' || buscar || '%')
       order by fecha_vencimiento nulls last limit lim) x;
  when 'impuestos_por_mes' then
    select coalesce(jsonb_agg(x order by x.mes desc, x.tipo), '[]') into r from (
      select to_char(mes, 'YYYY-MM') as mes, tipo, recuperable, monto from v_impuestos_mensual
       where org_id = p_org and (p_args->>'desde' is null or mes >= date_trunc('month', (p_args->>'desde')::date)) order by mes desc, tipo limit 240) x;
  when 'producciones_recientes' then
    select coalesce(jsonb_agg(x order by x.fecha desc), '[]') into r from (
      select o.fecha, rc.nombre as receta, o.cantidad, o.costo_unitario, o.costo_total, o.estado
        from ordenes_produccion o join recetas rc on rc.id = o.receta_id where o.org_id = p_org order by o.fecha desc, o.created_at desc limit lim) x;
  when 'historial_cambios' then
    select coalesce(jsonb_agg(x order by x.cuando desc), '[]') into r from (
      select created_at as cuando, tabla, operacion, cambios from auditoria
       where org_id = p_org and (p_args->>'tabla' is null or tabla = p_args->>'tabla') order by created_at desc limit least(lim, 50)) x;
  else
    raise exception 'herramienta_desconocida';
  end case;
  return r;
end $$;
revoke execute on function mcp_herramienta(uuid, text, jsonb) from public, anon, authenticated;

-- Punto de entrada del agente (sin sesión de Supabase): valida el token, el estado de la conexión, el interruptor de la empresa
-- y la membresía vigente; ejecuta la herramienta y deja el registro de auditoría.
create or replace function mcp_ejecutar(p_token text, p_tool text, p_args jsonb default '{}'::jsonb, p_ip text default null, p_client text default null)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  c mcp_connections; t0 timestamptz := clock_timestamp(); v_data jsonb; v_rows int := 0; v_sql text;
  v_args jsonb := case when jsonb_typeof(p_args) = 'object' then p_args else '{}'::jsonb end;
begin
  select * into c from mcp_connections where token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex');
  if not found or c.status <> 'activa' then return jsonb_build_object('ok', false, 'error', 'no_autorizado'); end if;
  if c.expires_at < now() or coalesce(c.last_used_at, c.authorized_at) < now() - interval '7 days' then
    update mcp_connections set status = 'vencida', ended_at = now(), end_reason = case when c.expires_at < now() then 'vida_maxima' else 'inactividad' end where id = c.id;
    return jsonb_build_object('ok', false, 'error', 'no_autorizado');
  end if;
  if not (select mcp_activo from organizations where id = c.org_id) then return jsonb_build_object('ok', false, 'error', 'mcp_apagado'); end if;
  if not exists (select 1 from memberships where org_id = c.org_id and user_id = c.user_id) then
    update mcp_connections set status = 'revocada', ended_at = now(), end_reason = 'rol' where id = c.id;
    return jsonb_build_object('ok', false, 'error', 'no_autorizado');
  end if;
  if p_tool = '__validar' then return jsonb_build_object('ok', true); end if;

  begin
    v_data := mcp_herramienta(c.org_id, p_tool, v_args);
    v_rows := case jsonb_typeof(v_data) when 'array' then jsonb_array_length(v_data) else 1 end;
  exception when others then
    get stacked diagnostics v_sql = returned_sqlstate;
    insert into mcp_audit (org_id, connection_id, user_id, tool, args_summary, result, duration_ms, ip)
    values (c.org_id, c.id, c.user_id, left(p_tool, 60), v_args, 'error', (extract(milliseconds from clock_timestamp() - t0))::int, left(p_ip, 80));
    update mcp_connections set last_used_at = now(), last_used_ip = left(p_ip, 80), last_client = left(p_client, 80), request_count = request_count + 1 where id = c.id;
    return jsonb_build_object('ok', false, 'error',
      case when sqlerrm = 'herramienta_desconocida' then 'herramienta_desconocida' when sqlerrm = 'no_encontrado' then 'no_encontrado'
           when v_sql like '22%' or v_sql like '42804' then 'argumentos_invalidos' else 'error_interno' end);
  end;

  insert into mcp_audit (org_id, connection_id, user_id, tool, args_summary, result, row_count, duration_ms, ip)
  values (c.org_id, c.id, c.user_id, left(p_tool, 60), v_args, 'ok', v_rows, (extract(milliseconds from clock_timestamp() - t0))::int, left(p_ip, 80));
  update mcp_connections set last_used_at = now(), last_used_ip = left(p_ip, 80), last_client = left(p_client, 80), request_count = request_count + 1 where id = c.id;
  return jsonb_build_object('ok', true, 'data', v_data);
end $$;

-- Permisos: nada público por defecto.
revoke execute on function mcp_crear_conexion(text, text, text, text, text, text), mcp_crear_token(text, text, text, text), mcp_revocar(uuid),
  mcp_revocar_todas(boolean), mcp_configurar(boolean, text), mcp_activar(text), mcp_ejecutar(text, text, jsonb, text, text) from public, anon, authenticated;
grant execute on function mcp_crear_conexion(text, text, text, text, text, text), mcp_crear_token(text, text, text, text), mcp_revocar(uuid),
  mcp_revocar_todas(boolean), mcp_configurar(boolean, text) to authenticated;
grant execute on function mcp_activar(text), mcp_ejecutar(text, text, jsonb, text, text) to anon, authenticated;
