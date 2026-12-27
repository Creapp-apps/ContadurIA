-- Control de calidad: lo recibido no entra al stock hasta que alguien lo revise.
-- Lo aprobado pasa al stock; lo fallado queda como reclamo al proveedor y no se puede vender.
create table if not exists public.controles_calidad (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  pedido_id uuid not null references public.pedidos_compra(id) on delete cascade,
  pedido_item_id uuid not null unique references public.pedido_items(id) on delete cascade,
  descripcion text not null,
  cantidad numeric(14,3) not null check (cantidad > 0),
  aprobadas numeric(14,3) check (aprobadas >= 0),          -- null = todavía sin revisar
  rechazadas numeric(14,3) not null default 0 check (rechazadas >= 0),
  motivo text check (length(motivo) <= 300),
  reclamo text check (reclamo in ('abierto','repuesto','reintegrado')),
  reclamo_nota text check (length(reclamo_nota) <= 300),
  controlado_at timestamptz,
  resuelto_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists controles_calidad_org on public.controles_calidad (org_id, pedido_id);
alter table public.controles_calidad enable row level security;
-- Solo lectura desde la app: se escribe únicamente con las funciones de abajo.
drop policy if exists "leer" on public.controles_calidad;
create policy "leer" on public.controles_calidad for select to authenticated using (public.puede_leer(org_id));
revoke all on public.controles_calidad from anon, authenticated;
grant select on public.controles_calidad to authenticated;
drop trigger if exists audit_controles_calidad on public.controles_calidad;
create trigger audit_controles_calidad after insert or update or delete on public.controles_calidad
  for each row execute function public.audit_row();

-- Ingresa al stock una cantidad de un ítem; crea el producto si no existe.
create or replace function public.ingresar_item(p_item uuid, p_cantidad numeric) returns void
language plpgsql security definer set search_path = public as $$
declare i record; v_prod uuid; v_sku text;
begin
  select it.*, v.costo_unitario_real, p.numero into i from pedido_items it
    join v_pedido_items_costo_real v on v.item_id = it.id join pedidos_compra p on p.id = it.pedido_id where it.id = p_item;
  v_prod := i.producto_id;
  if v_prod is null then
    select id into v_prod from productos where org_id = i.org_id and lower(trim(nombre)) = lower(trim(i.descripcion))
      and coalesce(lower(trim(color)), '') = coalesce(lower(trim(i.color)), '') order by activo desc, created_at limit 1;
  end if;
  if v_prod is null then
    v_sku := coalesce(nullif(trim(i.codigo_proveedor), ''), 'P' || i.numero || '-' || left(i.id::text, 4));
    while exists (select 1 from productos where org_id = i.org_id and sku = v_sku) loop v_sku := v_sku || '-' || i.numero; end loop;
    insert into productos (org_id, sku, nombre, color) values (i.org_id, v_sku, trim(i.descripcion), i.color) returning id into v_prod;
  end if;
  insert into movimientos_stock (org_id, producto_id, tipo, cantidad, costo_unitario, pedido_item_id)
  values (i.org_id, v_prod, 'ingreso_compra', p_cantidad, i.costo_unitario_real, i.id);
  update productos set costo_actual = round(i.costo_unitario_real, 2), activo = true where id = v_prod;
end $$;
revoke all on function public.ingresar_item(uuid, numeric) from public, anon, authenticated;

create or replace function public.enviar_a_control(p_pedido uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare p record; n int;
begin
  select * into p from pedidos_compra where id = p_pedido for update;
  if p.id is null or not puede_escribir(p.org_id) then raise exception 'No tenés permiso para controlar este pedido.'; end if;
  if p.estado <> 'recibido' then raise exception 'Primero hay que recibir el pedido.'; end if;
  if exists (select 1 from pagos where pedido_id = p.id and estado = 'pendiente') then raise exception 'Todavía queda saldo por pagar.'; end if;
  insert into controles_calidad (org_id, pedido_id, pedido_item_id, descripcion, cantidad)
  select it.org_id, it.pedido_id, it.id, it.descripcion, coalesce(it.cantidad_recibida, it.cantidad)
  from pedido_items it
  where it.pedido_id = p.id and coalesce(it.cantidad_recibida, it.cantidad) > 0
    and not exists (select 1 from movimientos_stock m where m.pedido_item_id = it.id)
  on conflict (pedido_item_id) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.controlar_item(p_control uuid, p_aprobadas numeric, p_motivo text default '') returns void
language plpgsql security definer set search_path = public as $$
declare c record; v_mal numeric;
begin
  -- El bloqueo evita que dos personas controlen lo mismo y se cargue dos veces.
  select * into c from controles_calidad where id = p_control for update;
  if c.id is null or not puede_escribir(c.org_id) then raise exception 'No tenés permiso para este control.'; end if;
  if c.aprobadas is not null then raise exception 'Ese producto ya fue controlado.'; end if;
  if exists (select 1 from pedidos_compra where id = c.pedido_id and estado = 'anulado') then raise exception 'El pedido está anulado.'; end if;
  if p_aprobadas is null or p_aprobadas < 0 or p_aprobadas > c.cantidad then raise exception 'La cantidad aprobada no es válida.'; end if;
  v_mal := c.cantidad - p_aprobadas;
  if v_mal > 0 and length(trim(coalesce(p_motivo, ''))) = 0 then raise exception 'Escribí qué tienen las falladas.'; end if;
  update controles_calidad set aprobadas = p_aprobadas, rechazadas = v_mal, controlado_at = now(),
    motivo = case when v_mal > 0 then trim(p_motivo) end, reclamo = case when v_mal > 0 then 'abierto' end
  where id = c.id;
  if p_aprobadas > 0 then perform ingresar_item(c.pedido_item_id, p_aprobadas); end if;
end $$;

create or replace function public.resolver_reclamo(p_control uuid, p_resultado text, p_nota text default '') returns void
language plpgsql security definer set search_path = public as $$
declare c record;
begin
  select * into c from controles_calidad where id = p_control for update;
  if c.id is null or not puede_escribir(c.org_id) then raise exception 'No tenés permiso para este reclamo.'; end if;
  if c.reclamo is distinct from 'abierto' then raise exception 'Ese reclamo ya está cerrado.'; end if;
  if p_resultado not in ('repuesto','reintegrado') then raise exception 'Resultado inválido.'; end if;
  if exists (select 1 from pedidos_compra where id = c.pedido_id and estado = 'anulado') then raise exception 'El pedido está anulado.'; end if;
  update controles_calidad set reclamo = p_resultado, reclamo_nota = nullif(trim(p_nota), ''), resuelto_at = now() where id = c.id;
  -- El cambio llegó en buen estado: recién ahí entra al stock.
  if p_resultado = 'repuesto' then perform ingresar_item(c.pedido_item_id, c.rechazadas); end if;
end $$;

revoke all on function public.enviar_a_control(uuid), public.controlar_item(uuid, numeric, text), public.resolver_reclamo(uuid, text, text) from public, anon;
grant execute on function public.enviar_a_control(uuid), public.controlar_item(uuid, numeric, text), public.resolver_reclamo(uuid, text, text) to authenticated;

-- Recibir ya no carga stock: todo pasa por el control.
create or replace function public.recibir_pedido(p_pedido uuid, p_recibido jsonb default '{}'::jsonb) returns void
language plpgsql security invoker set search_path = public as $$
declare v_org uuid; v_estado text; v_mercaderia numeric(14,2);
begin
  select org_id, estado into v_org, v_estado from pedidos_compra where id = p_pedido for update;
  if v_org is null then raise exception 'Pedido inexistente o sin acceso.'; end if;
  if not puede_escribir(v_org) then raise exception 'No tenés permiso para recibir pedidos.'; end if;
  if v_estado not in ('confirmado','en_camino') then
    raise exception 'Solo se puede recibir un pedido confirmado o en camino (estado actual: %).', v_estado;
  end if;
  update pedido_items set cantidad_recibida = coalesce((p_recibido->>(id::text))::numeric, cantidad) where pedido_id = p_pedido;
  if not exists (select 1 from pedido_items where pedido_id = p_pedido and cantidad_recibida > 0) then
    raise exception 'No llegó ningún producto: anulá el pedido en lugar de recibirlo.';
  end if;
  select coalesce(sum(round(precio_unitario * cantidad_recibida, 2)), 0) into v_mercaderia from pedido_items where pedido_id = p_pedido;
  update pedidos_compra set total_pedido = total, subtotal_mercaderia = v_mercaderia,
         total = v_mercaderia + envio_proveedor + otros_cargos + impuestos_adicionales
   where id = p_pedido;
  -- Último paso: desde acá el pedido queda bloqueado.
  update pedidos_compra p set estado = 'recibido', fecha_recepcion = current_date,
         proveedor_nombre = pv.nombre, proveedor_cuit = pv.cuit
  from proveedores pv where p.id = p_pedido and pv.id = p.proveedor_id;
end $$;
