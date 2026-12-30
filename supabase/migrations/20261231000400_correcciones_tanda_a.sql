-- Segunda tanda de correcciones de la auditoría del 30/12/2026.

-- 1. US$: cada pago recuerda cuánto fue a cargos en pesos. Un flete cargado después ya no reabre mercadería pagada.
alter table public.pagos add column if not exists monto_cargos numeric(14,2);

-- Lo ya pagado se completa con el mismo reparto que venía haciendo la cuenta.
do $$
declare p record; g record; v_resto numeric; v_a numeric;
begin
  for p in select id, envio_proveedor + otros_cargos + impuestos_adicionales as cargos from public.pedidos_compra where moneda = 'USD' loop
    v_resto := p.cargos;
    for g in select id, monto from public.pagos where pedido_id = p.id and estado = 'pagado' order by fecha_pago, updated_at, id loop
      v_a := least(g.monto, v_resto); v_resto := v_resto - v_a;
      update public.pagos set monto_cargos = v_a where id = g.id;
    end loop;
  end loop;
end $$;

create or replace function public.repartir_pago_usd() returns trigger language plpgsql security definer set search_path = public as $$
declare v_cargos numeric;
begin
  if new.estado <> 'pagado' then new.monto_cargos := null; return new; end if;
  if tg_op = 'UPDATE' and old.estado = 'pagado' and new.monto = old.monto then return new; end if;
  select envio_proveedor + otros_cargos + impuestos_adicionales into v_cargos from pedidos_compra where id = new.pedido_id and moneda = 'USD';
  if v_cargos is null then return new; end if;
  select greatest(v_cargos - coalesce(sum(monto_cargos), 0), 0) into v_cargos from pagos where pedido_id = new.pedido_id and estado = 'pagado' and id <> new.id;
  new.monto_cargos := least(new.monto, v_cargos);
  return new;
end $$;
drop trigger if exists repartir_pago_usd on public.pagos;
create trigger repartir_pago_usd before insert or update on public.pagos
  for each row when (new.pedido_id is not null) execute function public.repartir_pago_usd();

create or replace function public.estado_usd(p_pedido uuid,
  out total_usd numeric, out pagado_usd numeric, out saldo_usd numeric,
  out resto_ars numeric, out pagado_mercaderia numeric, out cot_ref numeric)
language plpgsql stable security invoker set search_path = public as $$
declare p record; g record; a numeric;
begin
  select * into p from pedidos_compra where id = p_pedido;
  select coalesce(sum(round(precio_usd * coalesce(cantidad_recibida, cantidad), 2)), 0) into total_usd
    from pedido_items where pedido_id = p_pedido;
  resto_ars := p.envio_proveedor + p.otros_cargos + p.impuestos_adicionales;
  pagado_usd := 0; pagado_mercaderia := 0; cot_ref := p.cotizacion;
  for g in select monto, cotizacion, monto_cargos from pagos where pedido_id = p_pedido and estado = 'pagado' order by fecha_pago, updated_at, id loop
    -- Lo que ese pago cubrió en pesos cuando se hizo (si el cargo se sacó, vuelve a la mercadería).
    a := least(g.monto, resto_ars, coalesce(g.monto_cargos, g.monto));
    resto_ars := resto_ars - a;
    pagado_mercaderia := pagado_mercaderia + (g.monto - a);
    pagado_usd := pagado_usd + (g.monto - a) / coalesce(g.cotizacion, p.cotizacion);
    cot_ref := coalesce(g.cotizacion, cot_ref);
  end loop;
  saldo_usd := greatest(total_usd - pagado_usd, 0);
  if saldo_usd < 0.01 then saldo_usd := 0; end if;
end $$;

-- 2. Borrar un comprobante saca la deuda impaga que había creado.
create or replace function public.borrar_deuda_de_comprobante() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update pagos set estado = 'anulado' where id = old.pago_id and estado = 'pendiente' and pedido_id is null;
  return old;
end $$;
drop trigger if exists comprobante_sin_deuda_huerfana on public.comprobantes;
create trigger comprobante_sin_deuda_huerfana after delete on public.comprobantes
  for each row when (old.pago_id is not null) execute function public.borrar_deuda_de_comprobante();

-- 3. Si se cambia el proveedor de un pedido, sus pagos van con él (estaba mal elegido).
create or replace function public.pagos_siguen_al_proveedor() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update pagos set proveedor_id = new.proveedor_id where pedido_id = new.id and proveedor_id is distinct from new.proveedor_id;
  return new;
end $$;
drop trigger if exists pagos_siguen_al_proveedor on public.pedidos_compra;
create trigger pagos_siguen_al_proveedor after update of proveedor_id on public.pedidos_compra
  for each row when (old.proveedor_id is distinct from new.proveedor_id) execute function public.pagos_siguen_al_proveedor();

-- 4. Quien emite factura X o no factura no da crédito fiscal, diga lo que diga la condición.
create or replace function public.sin_factura_sin_credito() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from pedidos_compra p join proveedores v on v.id = p.proveedor_id
             where p.id = new.pedido_id and v.emite in ('factura_x', 'ninguno')) then
    new.iva_recuperable := false;
  end if;
  return new;
end $$;
drop trigger if exists sin_factura_sin_credito on public.pedido_items;
create trigger sin_factura_sin_credito before insert on public.pedido_items
  for each row execute function public.sin_factura_sin_credito();

-- 5. La carga directa a stock salteaba el control de calidad. La app no la usa.
revoke execute on function public.enviar_a_stock(uuid) from public, anon, authenticated;

-- 6. El control de stock negativo mira el total de la operación, no renglón por renglón:
--    eliminar un pedido corregido inserta juntos ajustes que restan y que suman.
create or replace function public.ajuste_sin_negativo() returns trigger language plpgsql set search_path = public as $$
declare f record; v_hay numeric;
begin
  for f in select producto_id, sum(cantidad) as cambio from nuevos where tipo = 'ajuste' group by 1 having sum(cantidad) < 0 order by 1 loop
    perform 1 from productos where id = f.producto_id for no key update; -- dos ajustes a la vez no leen el mismo stock
    select coalesce(sum(cantidad), 0) into v_hay from movimientos_stock where producto_id = f.producto_id;
    if v_hay < 0 then raise exception 'Hay % en stock: no se pueden restar %.', trim_scale(v_hay - f.cambio), trim_scale(-f.cambio); end if;
  end loop;
  return null;
end $$;
drop trigger if exists ajuste_sin_negativo on public.movimientos_stock;
create trigger ajuste_sin_negativo after insert on public.movimientos_stock
  referencing new table as nuevos for each statement execute function public.ajuste_sin_negativo();
