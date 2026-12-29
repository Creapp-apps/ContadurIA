-- Cierre de reclamos: qué pasó con la plata y con el producto. Lo fallado que queda en casa se lleva aparte y nunca es stock vendible.
alter table public.controles_calidad add column if not exists destino text check (destino in ('fallado','devuelto'));
alter table public.controles_calidad add column if not exists reintegro_monto numeric(14,2) check (reintegro_monto >= 0);
alter table public.controles_calidad add column if not exists reintegro_fecha date;
alter table public.controles_calidad add column if not exists reintegro_medio text check (length(reintegro_medio) <= 60);
alter table public.controles_calidad add column if not exists envio_devolucion numeric(14,2) not null default 0 check (envio_devolucion >= 0);

create table if not exists public.reclamo_salidas (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  control_id uuid not null references public.controles_calidad(id) on delete cascade,
  tipo text not null check (tipo in ('vendido','regalado','descartado')),
  cantidad numeric(14,3) not null check (cantidad > 0),
  monto numeric(14,2) not null default 0 check (monto >= 0),
  fecha date not null,
  nota text check (length(nota) <= 200),
  created_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists reclamo_salidas_control on public.reclamo_salidas (control_id);
alter table public.reclamo_salidas enable row level security;
drop policy if exists "leer" on public.reclamo_salidas;
create policy "leer" on public.reclamo_salidas for select to authenticated using (public.puede_leer(org_id));
revoke all on public.reclamo_salidas from anon, authenticated;
grant select on public.reclamo_salidas to authenticated;
drop trigger if exists audit_reclamo_salidas on public.reclamo_salidas;
create trigger audit_reclamo_salidas after insert or update or delete on public.reclamo_salidas for each row execute function public.audit_row();

drop function if exists public.resolver_reclamo(uuid, text, text);
create or replace function public.resolver_reclamo(p_control uuid, p_resultado text, p_nota text default '', p_destino text default null,
  p_monto numeric default null, p_fecha date default null, p_medio text default '', p_envio numeric default 0) returns void
language plpgsql security definer set search_path = public as $$
declare c record; v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  select * into c from controles_calidad where id = p_control for update;
  if c.id is null or not puede_escribir(c.org_id) then raise exception 'No tenés permiso para este reclamo.'; end if;
  if c.reclamo is distinct from 'abierto' then raise exception 'Ese reclamo ya está cerrado.'; end if;
  if p_resultado not in ('repuesto','reintegrado','perdida') then raise exception 'Resultado inválido.'; end if;
  if exists (select 1 from pedidos_compra where id = c.pedido_id and estado = 'anulado') then raise exception 'El pedido está anulado.'; end if;
  if p_resultado = 'reintegrado' and p_destino is not null and coalesce(p_monto, 0) <= 0 then raise exception 'Cargá cuánto te devolvieron.'; end if;
  if p_fecha > v_hoy then raise exception 'La fecha de la devolución no puede ser futura.'; end if;
  update controles_calidad set reclamo = p_resultado, reclamo_nota = nullif(trim(p_nota), ''), resuelto_at = now(), destino = p_destino,
    reintegro_monto = case when p_resultado = 'reintegrado' then p_monto end,
    reintegro_fecha = case when p_resultado = 'reintegrado' then coalesce(p_fecha, v_hoy) end,
    reintegro_medio = case when p_resultado = 'reintegrado' then nullif(left(trim(p_medio), 60), '') end,
    envio_devolucion = case when p_destino = 'devuelto' then greatest(coalesce(p_envio, 0), 0) else 0 end
  where id = c.id;
  if p_resultado = 'repuesto' then perform ingresar_item(c.pedido_item_id, c.rechazadas); end if;
end $$;

create or replace function public.salida_fallado(p_control uuid, p_tipo text, p_cantidad numeric, p_monto numeric default 0, p_fecha date default null, p_nota text default '') returns void
language plpgsql security definer set search_path = public as $$
declare c record; v_usado numeric; v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  -- El bloqueo evita que dos personas saquen las mismas unidades.
  select * into c from controles_calidad where id = p_control for update;
  if c.id is null or not puede_escribir(c.org_id) then raise exception 'No tenés permiso para este stock.'; end if;
  if c.destino is distinct from 'fallado' then raise exception 'Ese producto no está en stock fallado.'; end if;
  if p_tipo not in ('vendido','regalado','descartado') then raise exception 'Salida inválida.'; end if;
  select coalesce(sum(cantidad), 0) into v_usado from reclamo_salidas where control_id = c.id;
  if p_cantidad is null or p_cantidad <= 0 or p_cantidad > c.rechazadas - v_usado then raise exception 'Quedan % en fallado.', trim_scale(c.rechazadas - v_usado); end if;
  if p_tipo = 'vendido' and coalesce(p_monto, 0) <= 0 then raise exception 'Cargá por cuánto lo vendiste.'; end if;
  if p_fecha > v_hoy then raise exception 'La fecha no puede ser futura.'; end if;
  insert into reclamo_salidas (org_id, control_id, tipo, cantidad, monto, fecha, nota)
  values (c.org_id, c.id, p_tipo, p_cantidad, case when p_tipo = 'vendido' then p_monto else 0 end, coalesce(p_fecha, v_hoy), nullif(left(trim(p_nota), 200), ''));
end $$;

create or replace function public.borrar_salida_fallado(p_salida uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s record;
begin
  select * into s from reclamo_salidas where id = p_salida for update;
  if s.id is null or not puede_escribir(s.org_id) then raise exception 'No tenés permiso para borrar esta salida.'; end if;
  delete from reclamo_salidas where id = s.id;
end $$;

revoke all on function public.resolver_reclamo(uuid, text, text, text, numeric, date, text, numeric), public.salida_fallado(uuid, text, numeric, numeric, date, text), public.borrar_salida_fallado(uuid) from public, anon;
grant execute on function public.resolver_reclamo(uuid, text, text, text, numeric, date, text, numeric), public.salida_fallado(uuid, text, numeric, numeric, date, text), public.borrar_salida_fallado(uuid) to authenticated;
