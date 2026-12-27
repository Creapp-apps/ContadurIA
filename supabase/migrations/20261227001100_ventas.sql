-- Ventas: registran lo que sale del stock. El costo (PEPS) se calcula a partir de las compras, no se guarda.
create table if not exists public.ventas (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  numero integer not null,
  fecha date not null,
  cliente text check (length(cliente) <= 120),
  total numeric(14,2) not null check (total >= 0),       -- sin IVA
  anulada_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) default auth.uid(),
  unique (org_id, numero)
);
create table if not exists public.venta_items (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  venta_id uuid not null references public.ventas(id) on delete cascade,
  producto_id uuid not null references public.productos(id),
  cantidad numeric(14,3) not null check (cantidad > 0),
  precio_unitario numeric(14,2) not null check (precio_unitario >= 0),
  unique (venta_id, producto_id)
);
alter table public.movimientos_stock add column if not exists venta_item_id uuid references public.venta_items(id);
alter table public.movimientos_stock drop constraint if exists movimientos_stock_tipo_check;
alter table public.movimientos_stock add constraint movimientos_stock_tipo_check
  check (tipo in ('ingreso_compra','consumo_produccion','ingreso_produccion','ajuste','venta'));
alter table public.ventas enable row level security;
drop policy if exists "leer" on public.ventas;
create policy "leer" on public.ventas for select to authenticated using (public.puede_leer(org_id));
revoke all on public.ventas from anon, authenticated;
grant select on public.ventas to authenticated;
drop trigger if exists audit_ventas on public.ventas;
create trigger audit_ventas after insert or update or delete on public.ventas for each row execute function public.audit_row();
alter table public.venta_items enable row level security;
drop policy if exists "leer" on public.venta_items;
create policy "leer" on public.venta_items for select to authenticated using (public.puede_leer(org_id));
revoke all on public.venta_items from anon, authenticated;
grant select on public.venta_items to authenticated;
drop trigger if exists audit_venta_items on public.venta_items;
create trigger audit_venta_items after insert or update or delete on public.venta_items for each row execute function public.audit_row();

create or replace function public.registrar_venta(p_fecha date, p_cliente text, p_items jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_venta uuid; v_num integer; v_item uuid; i record; v_stock numeric; v_costo numeric; v_nombre text;
  v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 100 then raise exception 'La venta no tiene productos.'; end if;
  if p_fecha is null or p_fecha > v_hoy then raise exception 'La fecha no puede ser futura.'; end if;
  select org_id into v_org from productos where id = (p_items->0->>'producto_id')::uuid;
  if v_org is null or not puede_escribir(v_org) then raise exception 'No tenés permiso para registrar ventas.'; end if;
  perform pg_advisory_xact_lock(hashtext('ventas' || v_org::text));   -- de a una: numeración y stock sin carreras
  select coalesce(max(numero), 0) + 1 into v_num from ventas where org_id = v_org;
  insert into ventas (org_id, numero, fecha, cliente, total) values (v_org, v_num, p_fecha, nullif(trim(p_cliente), ''), 0) returning id into v_venta;

  for i in select (x->>'producto_id')::uuid producto_id, (x->>'cantidad')::numeric cantidad, (x->>'precio')::numeric precio from jsonb_array_elements(p_items) x loop
    select nombre, costo_actual into v_nombre, v_costo from productos where id = i.producto_id and org_id = v_org for update;
    if v_nombre is null then raise exception 'Producto inválido.'; end if;
    if i.cantidad is null or i.cantidad <= 0 or i.precio is null or i.precio < 0 then raise exception 'Revisá la cantidad y el precio de %.', v_nombre; end if;
    select coalesce(sum(cantidad), 0) into v_stock from movimientos_stock where producto_id = i.producto_id;
    if v_stock < i.cantidad then raise exception 'No alcanza el stock de %: quedan %.', v_nombre, trim_scale(v_stock); end if;
    insert into venta_items (org_id, venta_id, producto_id, cantidad, precio_unitario) values (v_org, v_venta, i.producto_id, i.cantidad, i.precio) returning id into v_item;
    insert into movimientos_stock (org_id, producto_id, fecha, tipo, cantidad, costo_unitario, venta_item_id, nota)
    values (v_org, i.producto_id, (p_fecha + time '12:00') at time zone 'America/Argentina/Buenos_Aires', 'venta', -i.cantidad, v_costo, v_item, 'Venta #' || lpad(v_num::text, 5, '0'));
  end loop;
  update ventas set total = (select round(sum(cantidad * precio_unitario), 2) from venta_items where venta_id = v_venta) where id = v_venta;
  return v_num;
end $$;

create or replace function public.anular_venta(p_venta uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v record;
begin
  select * into v from ventas where id = p_venta for update;
  if v.id is null or not puede_escribir(v.org_id) then raise exception 'No tenés permiso para anular esta venta.'; end if;
  if v.anulada_at is not null then raise exception 'Esa venta ya está anulada.'; end if;
  insert into movimientos_stock (org_id, producto_id, tipo, cantidad, costo_unitario, venta_item_id, nota)
  select m.org_id, m.producto_id, 'venta', -m.cantidad, m.costo_unitario, m.venta_item_id, 'Venta #' || lpad(v.numero::text, 5, '0') || ' anulada'
  from movimientos_stock m join venta_items i on i.id = m.venta_item_id where i.venta_id = v.id;
  update ventas set anulada_at = now() where id = v.id;
end $$;
revoke all on function public.registrar_venta(date, text, jsonb), public.anular_venta(uuid) from public, anon;
grant execute on function public.registrar_venta(date, text, jsonb), public.anular_venta(uuid) to authenticated;

-- Eliminar un pedido no puede dejar el stock en negativo (si ya se vendió algo de él).
create or replace function public.eliminar_pedido(p_pedido uuid) returns void
language plpgsql security definer set search_path = public as $$
declare p record;
begin
  select * into p from pedidos_compra where id = p_pedido for update;
  if p.id is null or not puede_escribir(p.org_id) then raise exception 'No tenés permiso para eliminar este pedido.'; end if;
  if p.estado = 'anulado' then return; end if;

  insert into movimientos_stock (org_id, producto_id, tipo, cantidad, costo_unitario, nota)
  select m.org_id, m.producto_id, 'ajuste', -m.cantidad, m.costo_unitario, 'Pedido #' || lpad(p.numero::text, 5, '0') || ' eliminado'
  from movimientos_stock m join pedido_items i on i.id = m.pedido_item_id
  where i.pedido_id = p.id and m.tipo = 'ingreso_compra';

  if exists (select 1 from movimientos_stock m
             where m.producto_id in (select m2.producto_id from movimientos_stock m2 join pedido_items i on i.id = m2.pedido_item_id where i.pedido_id = p.id)
             group by m.producto_id having sum(m.cantidad) < 0) then
    raise exception 'Ya se vendieron o usaron unidades de este pedido: anulá esas ventas antes de eliminarlo.';
  end if;

  perform set_config('app.eliminando_pedido', p.id::text, true);
  update pedidos_compra set estado = 'anulado' where id = p.id;  -- el disparador anula la deuda pendiente
  perform set_config('app.eliminando_pedido', '', true);
end $$;
revoke all on function public.eliminar_pedido(uuid) from public, anon;
grant execute on function public.eliminar_pedido(uuid) to authenticated;
