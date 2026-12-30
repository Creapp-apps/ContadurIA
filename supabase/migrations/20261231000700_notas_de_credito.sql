-- Definido con el contador el 30/12/2026: la nota de crédito baja la deuda, dice de cuál comprobante viene y lo que sobra queda como saldo.
alter table public.pagos add column if not exists nota_credito_id uuid references public.comprobantes(id) on delete set null;
create index if not exists pagos_nota_credito on public.pagos (nota_credito_id) where nota_credito_id is not null;

alter table public.pagos drop constraint if exists pagos_medio_check;
alter table public.pagos add constraint pagos_medio_check check (medio in ('transferencia','cheque','echeq','efectivo','tarjeta','otro','nota_credito'));

-- Descuenta lo que queda sin usar de la nota, de la deuda más vieja a la más nueva. Las compras en US$ no se tocan.
create or replace function public.aplicar_nota(p_nota uuid) returns numeric
language plpgsql security definer set search_path = public as $$
declare n record; g record; v_resta numeric; v_x numeric; v_aplicado numeric := 0; v_texto text;
begin
  select * into n from comprobantes where id = p_nota and tipo = 'nota_credito' for update;
  if n.id is null or n.proveedor_id is null or coalesce(n.total, 0) <= 0 then return 0; end if;
  v_texto := 'Nota de crédito ' || coalesce(nullif(concat_ws('-', n.punto_venta, n.numero), ''), 'sin número');
  select n.total - coalesce(sum(g2.monto), 0) into v_resta from pagos g2 left join pedidos_compra p on p.id = g2.pedido_id
   where g2.nota_credito_id = n.id and g2.estado = 'pagado' and coalesce(p.estado, '') <> 'anulado';
  for g in select g2.* from pagos g2 left join pedidos_compra p on p.id = g2.pedido_id
            where g2.org_id = n.org_id and g2.proveedor_id = n.proveedor_id and g2.estado = 'pendiente' and coalesce(p.moneda, 'ARS') = 'ARS'
            order by coalesce(p.fecha, g2.fecha_vencimiento), p.numero, g2.created_at, g2.id loop
    exit when v_resta <= 0;
    v_x := least(v_resta, g.monto);
    if g.pedido_id is null and v_x = g.monto then
      update pagos set estado = 'pagado', fecha_pago = current_date, medio = 'nota_credito', observaciones = v_texto, nota_credito_id = n.id where id = g.id;
    else
      -- En un pedido, el saldo pendiente lo recalcula solo al registrar lo descontado.
      if g.pedido_id is null then update pagos set monto = monto - v_x where id = g.id; end if;
      insert into pagos (org_id, proveedor_id, pedido_id, comprobante, monto, fecha_vencimiento, fecha_pago, estado, medio, observaciones, nota_credito_id)
      values (g.org_id, g.proveedor_id, g.pedido_id, g.comprobante, v_x, current_date, current_date, 'pagado', 'nota_credito', v_texto, n.id);
    end if;
    v_resta := v_resta - v_x; v_aplicado := v_aplicado + v_x;
  end loop;
  return v_aplicado;
end $$;
revoke all on function public.aplicar_nota(uuid) from public, anon, authenticated;

create or replace function public.aplicar_nota_credito(p_nota uuid) returns numeric
language plpgsql security definer set search_path = public as $$
declare v_org uuid;
begin
  select org_id into v_org from comprobantes where id = p_nota;
  if v_org is null or not puede_escribir(v_org) then raise exception 'No tenés permiso para usar este saldo.'; end if;
  return aplicar_nota(p_nota);
end $$;
revoke all on function public.aplicar_nota_credito(uuid) from public, anon;
grant execute on function public.aplicar_nota_credito(uuid) to authenticated;

create or replace function public.trg_nota_credito() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform aplicar_nota(new.id);
    return new;
  end if;
  -- Se borra la nota: lo que había descontado vuelve a deberse.
  update pagos set estado = 'pendiente', fecha_pago = null, medio = null, observaciones = null, nota_credito_id = null
   where nota_credito_id = old.id and pedido_id is null;
  update pagos set estado = 'anulado' where nota_credito_id = old.id;
  return old;
end $$;
revoke all on function public.trg_nota_credito() from public, anon, authenticated;
drop trigger if exists nota_credito_aplica on public.comprobantes;
create trigger nota_credito_aplica after insert on public.comprobantes
  for each row when (new.tipo = 'nota_credito') execute function public.trg_nota_credito();
drop trigger if exists nota_credito_deshace on public.comprobantes;
create trigger nota_credito_deshace before delete on public.comprobantes
  for each row when (old.tipo = 'nota_credito') execute function public.trg_nota_credito();
