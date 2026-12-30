-- Saldo a favor por proveedor, en un solo lugar: notas de crédito, descuentos de reclamos y plata pagada de más.
alter table public.pagos add column if not exists favor_tipo text check (favor_tipo in ('reclamo','sobrante'));
alter table public.pagos add column if not exists favor_origen uuid;
create index if not exists pagos_favor on public.pagos (favor_origen) where favor_origen is not null;
alter table public.pagos drop constraint if exists pagos_medio_check;
alter table public.pagos add constraint pagos_medio_check check (medio in ('transferencia','cheque','echeq','efectivo','tarjeta','otro','nota_credito','saldo_favor'));

-- Qué está documentando una nota de crédito, para no contar dos veces lo mismo.
create table if not exists public.nota_cubre (
  org_id uuid not null references public.organizations(id) on delete cascade,
  nota_id uuid not null references public.comprobantes(id) on delete cascade,
  tipo text not null check (tipo in ('reclamo','faltante')),
  origen_id uuid not null,   -- control de calidad (reclamo) o pedido (faltante)
  primary key (tipo, origen_id)
);
alter table public.nota_cubre enable row level security;
drop policy if exists "leer" on public.nota_cubre;
create policy "leer" on public.nota_cubre for select to authenticated using (public.puede_leer(org_id));
revoke all on public.nota_cubre from anon, authenticated;
grant select on public.nota_cubre to authenticated;

-- Valor de lo que no llegó en cada pedido.
create or replace view public.v_faltantes with (security_invoker = true) as
  select pedido_id, sum(round(precio_unitario * (cantidad - cantidad_recibida), 2)) as monto
  from pedido_items where cantidad_recibida < cantidad group by pedido_id;

create or replace view public.v_saldos_a_favor with (security_invoker = true) as
with usos as (
  select case when g.nota_credito_id is not null then 'nota' else g.favor_tipo end as tipo,
         coalesce(g.nota_credito_id, g.favor_origen) as origen_id, sum(g.monto) as usado
  from pagos g left join pedidos_compra p on p.id = g.pedido_id
  where g.estado = 'pagado' and coalesce(g.nota_credito_id, g.favor_origen) is not null and coalesce(p.estado, '') <> 'anulado'
  group by 1, 2
), lotes as (
  select c.org_id, c.proveedor_id, 'nota'::text as tipo, c.id as origen_id, null::uuid as pedido_id,
         coalesce(c.fecha, c.created_at::date) as fecha,
         nullif(concat_ws('-', c.punto_venta, c.numero), '') as descripcion,
         c.total - coalesce((select sum(f.monto) from nota_cubre n join v_faltantes f on f.pedido_id = n.origen_id
                             where n.nota_id = c.id and n.tipo = 'faltante'), 0) as total
  from comprobantes c where c.tipo = 'nota_credito' and c.proveedor_id is not null and c.total > 0
  union all
  select k.org_id, p.proveedor_id, 'reclamo', k.id, p.id, coalesce(k.reintegro_fecha, p.fecha), k.descripcion, k.reintegro_monto
  from controles_calidad k join pedidos_compra p on p.id = k.pedido_id
  where k.reclamo = 'reintegrado' and k.reintegro_medio = 'Descuento en otra compra' and k.reintegro_monto > 0 and p.estado <> 'anulado'
    and not exists (select 1 from nota_cubre n where n.tipo = 'reclamo' and n.origen_id = k.id)
  union all
  -- Plata pagada de más: llegó menos de lo pagado, o el pedido se anuló (menos lo que ya devolvieron en plata).
  -- En dólares la diferencia en pesos puede ser solo cotización: ahí se cuenta únicamente si se anuló.
  select p.org_id, p.proveedor_id, 'sobrante', p.id, p.id, p.fecha, null,
         case when p.estado = 'anulado' then
           coalesce((select sum(g.monto) from pagos g where g.pedido_id = p.id and g.estado = 'pagado' and g.nota_credito_id is null and g.favor_origen is null), 0)
           - coalesce((select sum(k.reintegro_monto) from controles_calidad k where k.pedido_id = p.id and k.reclamo = 'reintegrado'
                       and k.reintegro_medio is distinct from 'Descuento en otra compra'), 0)
         else coalesce((select sum(g.monto) from pagos g where g.pedido_id = p.id and g.estado = 'pagado'), 0) - p.total end
  from pedidos_compra p
  where p.estado = 'anulado' or (p.estado in ('confirmado','en_camino','recibido') and p.moneda = 'ARS')
)
select l.org_id, l.proveedor_id, l.tipo, l.origen_id, l.pedido_id, pc.numero, l.fecha, l.descripcion,
       greatest(l.total, 0) as total, coalesce(u.usado, 0) as usado, greatest(l.total - coalesce(u.usado, 0), 0) as disponible
from lotes l
left join usos u on u.tipo = l.tipo and u.origen_id = l.origen_id
left join pedidos_compra pc on pc.id = l.pedido_id
where l.total > 0 or coalesce(u.usado, 0) > 0;
grant select on public.v_faltantes, public.v_saldos_a_favor to authenticated;

-- Descuenta un saldo de la deuda en pesos, de la más vieja a la más nueva (o solo de un pedido).
create or replace function public.usar_saldo(p_org uuid, p_proveedor uuid, p_tipo text, p_origen uuid, p_monto numeric, p_texto text, p_pedido uuid default null) returns numeric
language plpgsql security definer set search_path = public as $$
declare g record; v_resta numeric := p_monto; v_x numeric; v_aplicado numeric := 0;
  v_nota uuid := case when p_tipo = 'nota' then p_origen end;
  v_tipo text := case when p_tipo <> 'nota' then p_tipo end;
  v_origen uuid := case when p_tipo <> 'nota' then p_origen end;
  v_medio text := case when p_tipo = 'nota' then 'nota_credito' else 'saldo_favor' end;
begin
  for g in select g2.* from pagos g2 left join pedidos_compra p on p.id = g2.pedido_id
            where g2.org_id = p_org and g2.proveedor_id = p_proveedor and g2.estado = 'pendiente' and coalesce(p.moneda, 'ARS') = 'ARS'
              and (p_pedido is null or g2.pedido_id = p_pedido)
            order by coalesce(p.fecha, g2.fecha_vencimiento), p.numero, g2.created_at, g2.id loop
    exit when v_resta <= 0;
    v_x := least(v_resta, g.monto);
    if g.pedido_id is null and v_x = g.monto then
      update pagos set estado = 'pagado', fecha_pago = current_date, medio = v_medio, observaciones = p_texto,
             nota_credito_id = v_nota, favor_tipo = v_tipo, favor_origen = v_origen where id = g.id;
    else
      -- En un pedido, el saldo pendiente lo recalcula solo al registrar lo descontado.
      if g.pedido_id is null then update pagos set monto = monto - v_x where id = g.id; end if;
      insert into pagos (org_id, proveedor_id, pedido_id, comprobante, monto, fecha_vencimiento, fecha_pago, estado, medio, observaciones, nota_credito_id, favor_tipo, favor_origen)
      values (g.org_id, g.proveedor_id, g.pedido_id, g.comprobante, v_x, current_date, current_date, 'pagado', v_medio, p_texto, v_nota, v_tipo, v_origen);
    end if;
    v_resta := v_resta - v_x; v_aplicado := v_aplicado + v_x;
  end loop;
  return v_aplicado;
end $$;
revoke all on function public.usar_saldo(uuid, uuid, text, uuid, numeric, text, uuid) from public, anon, authenticated;

create or replace function public.texto_saldo(p_tipo text, p_descripcion text, p_numero bigint) returns text
language sql immutable as $$
  select case p_tipo
    when 'nota' then 'Nota de crédito ' || coalesce(p_descripcion, 'sin número')
    when 'reclamo' then 'Descuento por reclamo de la orden #' || lpad(p_numero::text, 5, '0')
    else 'Pagado de más en la orden #' || lpad(p_numero::text, 5, '0') end
$$;

create or replace function public.aplicar_nota(p_nota uuid) returns numeric
language plpgsql security definer set search_path = public as $$
declare l record;
begin
  perform 1 from comprobantes where id = p_nota for update;
  select * into l from v_saldos_a_favor where tipo = 'nota' and origen_id = p_nota;
  if l.origen_id is null or l.disponible <= 0 then return 0; end if;
  return usar_saldo(l.org_id, l.proveedor_id, 'nota', p_nota, l.disponible, texto_saldo('nota', l.descripcion, null));
end $$;
revoke all on function public.aplicar_nota(uuid) from public, anon, authenticated;

create or replace function public.aplicar_favor(p_proveedor uuid, p_pedido uuid default null) returns numeric
language plpgsql security definer set search_path = public as $$
declare v_org uuid; l record; v_total numeric := 0;
begin
  -- El bloqueo evita que dos personas usen el mismo saldo a la vez.
  select org_id into v_org from proveedores where id = p_proveedor for update;
  if v_org is null or not puede_escribir(v_org) then raise exception 'No tenés permiso para usar este saldo.'; end if;
  for l in select * from v_saldos_a_favor where org_id = v_org and proveedor_id = p_proveedor and disponible > 0 order by fecha, numero, origen_id loop
    v_total := v_total + usar_saldo(v_org, p_proveedor, l.tipo, l.origen_id, l.disponible, texto_saldo(l.tipo, l.descripcion, l.numero), p_pedido);
  end loop;
  return v_total;
end $$;
revoke all on function public.aplicar_favor(uuid, uuid) from public, anon;
grant execute on function public.aplicar_favor(uuid, uuid) to authenticated;

-- Deshace lo descontado con un saldo: la deuda vuelve.
create or replace function public.devolver_saldo(p_tipo text, p_origen uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update pagos set estado = 'pendiente', fecha_pago = null, medio = null, observaciones = null, nota_credito_id = null, favor_tipo = null, favor_origen = null
   where pedido_id is null and estado = 'pagado'
     and case when p_tipo = 'nota' then nota_credito_id = p_origen else favor_tipo = p_tipo and favor_origen = p_origen end;
  update pagos set estado = 'anulado'
   where pedido_id is not null and estado = 'pagado'
     and case when p_tipo = 'nota' then nota_credito_id = p_origen else favor_tipo = p_tipo and favor_origen = p_origen end;
end $$;
revoke all on function public.devolver_saldo(text, uuid) from public, anon, authenticated;

create or replace function public.trg_nota_credito() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform aplicar_nota(new.id);
    return new;
  end if;
  perform devolver_saldo('nota', old.id);
  return old;
end $$;

create or replace function public.trg_origen_saldo() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'pedidos_compra' then
    perform devolver_saldo('sobrante', old.id);
    delete from nota_cubre where tipo = 'faltante' and origen_id = old.id;
  else
    perform devolver_saldo('reclamo', old.id);
    delete from nota_cubre where tipo = 'reclamo' and origen_id = old.id;
  end if;
  return old;
end $$;
revoke all on function public.trg_origen_saldo() from public, anon, authenticated;
drop trigger if exists origen_saldo on public.pedidos_compra;
create trigger origen_saldo before delete on public.pedidos_compra for each row execute function public.trg_origen_saldo();
drop trigger if exists origen_saldo on public.controles_calidad;
create trigger origen_saldo before delete on public.controles_calidad for each row execute function public.trg_origen_saldo();

-- Al anular un pedido su descuento por reclamo deja de existir: lo ya usado pasa a salir de la plata pagada en ese pedido.
create or replace function public.trg_anulado_saldo() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update pagos set favor_tipo = 'sobrante', favor_origen = new.id
   where favor_tipo = 'reclamo' and favor_origen in (select id from controles_calidad where pedido_id = new.id);
  delete from nota_cubre where (tipo = 'faltante' and origen_id = new.id)
     or (tipo = 'reclamo' and origen_id in (select id from controles_calidad where pedido_id = new.id));
  return new;
end $$;
revoke all on function public.trg_anulado_saldo() from public, anon, authenticated;
drop trigger if exists anulado_saldo on public.pedidos_compra;
create trigger anulado_saldo after update of estado on public.pedidos_compra
  for each row when (new.estado = 'anulado' and old.estado <> 'anulado') execute function public.trg_anulado_saldo();

create or replace function public.vincular_nota(p_nota uuid, p_tipo text, p_origen uuid) returns void
language plpgsql security definer set search_path = public as $$
declare n record; v_prov uuid;
begin
  select * into n from comprobantes where id = p_nota and tipo = 'nota_credito' for update;
  if n.id is null or not puede_escribir(n.org_id) then raise exception 'No tenés permiso para esta nota de crédito.'; end if;
  if p_tipo = 'reclamo' then
    select p.proveedor_id into v_prov from controles_calidad k join pedidos_compra p on p.id = k.pedido_id
     where k.id = p_origen and k.org_id = n.org_id and k.reclamo = 'reintegrado' and k.reintegro_medio = 'Descuento en otra compra';
  elsif p_tipo = 'faltante' then
    select p.proveedor_id into v_prov from pedidos_compra p join v_faltantes f on f.pedido_id = p.id where p.id = p_origen and p.org_id = n.org_id;
  end if;
  if v_prov is distinct from n.proveedor_id then raise exception 'Eso no corresponde a este proveedor.'; end if;
  if exists (select 1 from nota_cubre where tipo = p_tipo and origen_id = p_origen) then raise exception 'Ya está cubierto por una nota de crédito.'; end if;
  perform devolver_saldo('nota', p_nota);
  if p_tipo = 'reclamo' then
    update pagos set nota_credito_id = p_nota, favor_tipo = null, favor_origen = null, medio = 'nota_credito',
           observaciones = texto_saldo('nota', nullif(concat_ws('-', n.punto_venta, n.numero), ''), null)
     where favor_tipo = 'reclamo' and favor_origen = p_origen and estado = 'pagado';
  end if;
  insert into nota_cubre (org_id, nota_id, tipo, origen_id) values (n.org_id, p_nota, p_tipo, p_origen);
  perform aplicar_nota(p_nota);
end $$;
revoke all on function public.vincular_nota(uuid, text, uuid) from public, anon;
grant execute on function public.vincular_nota(uuid, text, uuid) to authenticated;
