-- Corregir el proveedor de un pedido ya recibido. Solo dueño o administrador, con motivo.
-- No cambia cantidades, precios, totales ni stock: por eso exige la misma moneda y el mismo tratamiento de IVA.
alter table public.pedidos_compra add column if not exists correccion_proveedor text check (length(correccion_proveedor) <= 300);

create or replace function public.corregir_proveedor(p_pedido uuid, p_proveedor uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare p record; v record;
  sin_credito text[] := array['monotributo','exento','consumidor_final'];
begin
  select * into p from pedidos_compra where id = p_pedido for update;
  if p.id is null or not es_admin(p.org_id) then raise exception 'Solo el dueño o un administrador pueden corregir el proveedor.'; end if;
  if p.estado <> 'recibido' then raise exception 'Solo se corrige así un pedido ya recibido.'; end if;
  if length(trim(coalesce(p_motivo, ''))) = 0 then raise exception 'Escribí el motivo de la corrección.'; end if;
  select * into v from proveedores where id = p_proveedor and org_id = p.org_id and estado = 'activo';
  if v.id is null then raise exception 'El proveedor no existe o está inactivo.'; end if;
  if v.id = p.proveedor_id then raise exception 'Ese ya es el proveedor del pedido.'; end if;
  if v.cotiza_usd <> (p.moneda = 'USD') then raise exception 'No se puede: ese proveedor cotiza en otra moneda. Eliminá el pedido y cargalo de nuevo.'; end if;
  if v.condicion_iva is not null and (v.condicion_iva = any(sin_credito)) <> (coalesce(p.condicion_iva, '') = any(sin_credito)) then
    raise exception 'No se puede: ese proveedor tiene otra condición de IVA y cambiarían los costos. Eliminá el pedido y cargalo de nuevo.';
  end if;

  -- Con esto el pedido bloqueado admite el cambio (el estado no varía) y no se recalcula ningún saldo.
  perform set_config('app.revaluando', p.id::text, true);
  update pedidos_compra set proveedor_id = v.id, proveedor_nombre = v.nombre, proveedor_cuit = v.cuit,
         condicion_iva = coalesce(v.condicion_iva, condicion_iva), correccion_proveedor = trim(p_motivo)
   where id = p.id;
  update pagos set proveedor_id = v.id where pedido_id = p.id;
  perform set_config('app.revaluando', '', true);
end $$;
revoke all on function public.corregir_proveedor(uuid, uuid, text) from public, anon;
grant execute on function public.corregir_proveedor(uuid, uuid, text) to authenticated;
