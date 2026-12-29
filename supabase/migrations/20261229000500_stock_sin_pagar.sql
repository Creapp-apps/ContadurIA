-- La mercadería recibida entra a control y al stock aunque falte pagarla: el pago es un circuito financiero aparte.
create or replace function public.enviar_a_control(p_pedido uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare p record; n int;
begin
  select * into p from pedidos_compra where id = p_pedido for update;
  if p.id is null or not puede_escribir(p.org_id) then raise exception 'No tenés permiso para controlar este pedido.'; end if;
  if p.estado <> 'recibido' then raise exception 'Primero hay que recibir el pedido.'; end if;
  insert into controles_calidad (org_id, pedido_id, pedido_item_id, descripcion, cantidad)
  select it.org_id, it.pedido_id, it.id, it.descripcion, coalesce(it.cantidad_recibida, it.cantidad)
  from pedido_items it
  where it.pedido_id = p.id and coalesce(it.cantidad_recibida, it.cantidad) > 0
    and not exists (select 1 from movimientos_stock m where m.pedido_item_id = it.id)
  on conflict (pedido_item_id) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.enviar_a_stock(p_pedido uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare p record; i record; v_prod uuid; v_sku text; n int := 0; k int := 0;
begin
  -- El bloqueo evita que un doble clic o dos personas carguen el stock dos veces.
  select * into p from pedidos_compra where id = p_pedido for update;
  if p.id is null or not puede_escribir(p.org_id) then raise exception 'No tenés permiso para cargar stock de este pedido.'; end if;
  if p.estado <> 'recibido' then raise exception 'Primero hay que recibir el pedido.'; end if;

  for i in select it.*, v.costo_unitario_real from pedido_items it join v_pedido_items_costo_real v on v.item_id = it.id
            where it.pedido_id = p.id and coalesce(it.cantidad_recibida, it.cantidad) > 0
              and not exists (select 1 from movimientos_stock m where m.pedido_item_id = it.id)
            order by it.id loop
    k := k + 1;
    v_prod := i.producto_id;
    if v_prod is null then
      select id into v_prod from productos where org_id = p.org_id and lower(trim(nombre)) = lower(trim(i.descripcion))
        and coalesce(lower(trim(color)), '') = coalesce(lower(trim(i.color)), '') order by activo desc, created_at limit 1;
    end if;
    if v_prod is null then
      v_sku := coalesce(nullif(trim(i.codigo_proveedor), ''), 'P' || p.numero || '-' || k);
      while exists (select 1 from productos where org_id = p.org_id and sku = v_sku) loop v_sku := v_sku || '-' || p.numero; end loop;
      insert into productos (org_id, sku, nombre, color) values (p.org_id, v_sku, trim(i.descripcion), i.color) returning id into v_prod;
    end if;
    insert into movimientos_stock (org_id, producto_id, tipo, cantidad, costo_unitario, pedido_item_id)
    values (p.org_id, v_prod, 'ingreso_compra', coalesce(i.cantidad_recibida, i.cantidad), i.costo_unitario_real, i.id);
    update productos set costo_actual = round(i.costo_unitario_real, 2) where id = v_prod;
    n := n + 1;
  end loop;
  return n;
end $$;
