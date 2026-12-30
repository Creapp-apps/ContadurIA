-- Stock fallado: «Fue a stock», para lo que se revisó y resultó vendible. Entra al mismo producto y se puede deshacer.
alter table public.reclamo_salidas drop constraint if exists reclamo_salidas_tipo_check;
alter table public.reclamo_salidas add constraint reclamo_salidas_tipo_check check (tipo in ('vendido','regalado','descartado','liquidacion','devuelto','stock'));

create or replace function public.salida_fallado(p_control uuid, p_tipo text, p_cantidad numeric, p_monto numeric default 0, p_fecha date default null, p_nota text default '') returns void
language plpgsql security definer set search_path = public as $$
declare c record; v_usado numeric; v_prod uuid; v_color text; v_num integer; v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  select * into c from controles_calidad where id = p_control for update;
  if c.id is null or not puede_escribir(c.org_id) then raise exception 'No tenés permiso para este stock.'; end if;
  if p_tipo not in ('vendido','regalado','descartado','devuelto','stock') then raise exception 'Salida inválida.'; end if;
  select coalesce(sum(cantidad), 0) into v_usado from reclamo_salidas where control_id = c.id;
  if p_cantidad is null or p_cantidad <= 0 or p_cantidad > c.en_fallado - v_usado then raise exception 'Quedan % en fallado.', trim_scale(c.en_fallado - v_usado); end if;
  if p_tipo = 'vendido' and coalesce(p_monto, 0) <= 0 then raise exception 'Cargá por cuánto lo vendiste.'; end if;
  if p_fecha > v_hoy then raise exception 'La fecha no puede ser futura.'; end if;
  if p_tipo = 'stock' then
    -- Vuelve al mismo producto. Sin costo: esas unidades ya se repusieron, se reintegraron o se dieron por perdidas.
    select producto_id into v_prod from movimientos_stock where pedido_item_id = c.pedido_item_id limit 1;
    select color into v_color from pedido_items where id = c.pedido_item_id;
    if v_prod is null then
      select id into v_prod from productos where org_id = c.org_id and not liquidacion and lower(trim(nombre)) = lower(trim(c.descripcion))
        and coalesce(lower(trim(color)), '') = coalesce(lower(trim(v_color)), '') order by activo desc, created_at limit 1;
    end if;
    if v_prod is null then raise exception 'Primero creá el producto en Stock.'; end if;
    select numero into v_num from pedidos_compra where id = c.pedido_id;
    update productos set activo = true where id = v_prod;
    insert into movimientos_stock (org_id, producto_id, tipo, cantidad, costo_unitario, nota)
    values (c.org_id, v_prod, 'ajuste', p_cantidad, 0, 'Fallado que volvió a stock · Pedido #' || lpad(v_num::text, 5, '0'));
  end if;
  insert into reclamo_salidas (org_id, control_id, pedido_id, producto_id, tipo, cantidad, monto, fecha, nota)
  values (c.org_id, c.id, c.pedido_id, v_prod, p_tipo, p_cantidad, case when p_tipo = 'vendido' then p_monto else 0 end, coalesce(p_fecha, v_hoy), nullif(left(trim(p_nota), 200), ''));
end $$;

create or replace function public.borrar_salida_fallado(p_salida uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s record; v_stock numeric;
begin
  select * into s from reclamo_salidas where id = p_salida for update;
  if s.id is null or not puede_escribir(s.org_id) then raise exception 'No tenés permiso para borrar esta salida.'; end if;
  if s.tipo in ('liquidacion','stock') then
    perform 1 from productos where id = s.producto_id for update;
    select coalesce(sum(cantidad), 0) into v_stock from movimientos_stock where producto_id = s.producto_id;
    if v_stock < s.cantidad then raise exception 'Ya no quedan esas unidades en stock (se vendieron o se dieron de baja).'; end if;
    insert into movimientos_stock (org_id, producto_id, tipo, cantidad, costo_unitario, nota)
    values (s.org_id, s.producto_id, 'ajuste', -s.cantidad, 0, case when s.tipo = 'stock' then 'Se deshizo un pase de fallado a stock' else 'Se deshizo un pase a liquidación' end);
  end if;
  delete from reclamo_salidas where id = s.id;
end $$;

create or replace function public.trg_pedido_con_liquidacion() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from reclamo_salidas where pedido_id = new.id and tipo in ('liquidacion','stock')) then
    raise exception 'Tiene unidades falladas que pasaron a stock o a liquidación: deshacé ese pase antes de eliminarlo.';
  end if;
  return new;
end $$;
