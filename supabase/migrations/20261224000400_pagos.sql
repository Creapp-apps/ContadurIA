-- Vista de pagos con proveedor y días al vencimiento (calculado en la base, sin fechas del lado del cliente).
create view public.v_pagos with (security_invoker = true) as
select g.*, pv.nombre as proveedor_nombre, pv.codigo as proveedor_codigo,
       (g.fecha_vencimiento - current_date) as dias
from public.pagos g join public.proveedores pv on pv.id = g.proveedor_id;
grant select on public.v_pagos to authenticated;

create or replace function public.marcar_pago(p_id uuid, p_fecha date, p_medio text) returns void
language plpgsql security invoker set search_path = public as $$
begin
  update pagos set estado = 'pagado', fecha_pago = coalesce(p_fecha, current_date), medio = nullif(p_medio, '')
  where id = p_id and estado = 'pendiente';
  if not found then raise exception 'El pago no existe o ya no está pendiente.'; end if;
end $$;
revoke all on function public.marcar_pago(uuid, date, text) from public, anon;
grant execute on function public.marcar_pago(uuid, date, text) to authenticated;
