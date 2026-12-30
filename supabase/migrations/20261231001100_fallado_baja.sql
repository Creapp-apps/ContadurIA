-- Stock fallado: «Dar de baja» con leyenda, sin mover stock ni plata. Reemplaza a «Fue a stock», que sumaba unidades
-- que ya habían entrado por control de calidad. 'stock' sigue admitido para poder deshacer lo ya cargado.
alter table public.reclamo_salidas drop constraint if exists reclamo_salidas_tipo_check;
alter table public.reclamo_salidas add constraint reclamo_salidas_tipo_check check (tipo in ('vendido','regalado','descartado','liquidacion','devuelto','stock','baja'));

create or replace function public.salida_fallado(p_control uuid, p_tipo text, p_cantidad numeric, p_monto numeric default 0, p_fecha date default null, p_nota text default '') returns void
language plpgsql security definer set search_path = public as $$
declare c record; v_usado numeric; v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  select * into c from controles_calidad where id = p_control for update;
  if c.id is null or not puede_escribir(c.org_id) then raise exception 'No tenés permiso para este stock.'; end if;
  if p_tipo not in ('vendido','regalado','descartado','devuelto','baja') then raise exception 'Salida inválida.'; end if;
  select coalesce(sum(cantidad), 0) into v_usado from reclamo_salidas where control_id = c.id;
  if p_cantidad is null or p_cantidad <= 0 or p_cantidad > c.en_fallado - v_usado then raise exception 'Quedan % en fallado.', trim_scale(c.en_fallado - v_usado); end if;
  if p_tipo = 'vendido' and coalesce(p_monto, 0) <= 0 then raise exception 'Cargá por cuánto lo vendiste.'; end if;
  if p_tipo = 'baja' and length(trim(coalesce(p_nota, ''))) < 10 then raise exception 'Escribí la leyenda de la baja (al menos 10 letras).'; end if;
  if p_fecha > v_hoy then raise exception 'La fecha no puede ser futura.'; end if;
  insert into reclamo_salidas (org_id, control_id, pedido_id, tipo, cantidad, monto, fecha, nota)
  values (c.org_id, c.id, c.pedido_id, p_tipo, p_cantidad, case when p_tipo = 'vendido' then p_monto else 0 end, coalesce(p_fecha, v_hoy), nullif(left(trim(p_nota), 200), ''));
end $$;
