-- PROV-003: cada pedido guarda el plazo que el proveedor prometía el día que se hizo.
-- Los pedidos anteriores quedan sin dato a propósito: completarlos sería suponer.
alter table public.pedidos_compra add column if not exists plazo_comprometido int check (plazo_comprometido >= 0);
alter table public.pedidos_compra add column if not exists fecha_comprometida date;

create or replace function public.fijar_plazo_comprometido() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.proveedor_id is distinct from old.proveedor_id then
    select plazo_entrega_dias into new.plazo_comprometido from proveedores where id = new.proveedor_id;
  else
    new.plazo_comprometido := old.plazo_comprometido;
  end if;
  new.fecha_comprometida := new.fecha + new.plazo_comprometido;
  return new;
end $$;
revoke all on function public.fijar_plazo_comprometido() from public, anon, authenticated;

drop trigger if exists plazo_comprometido on public.pedidos_compra;
create trigger plazo_comprometido before insert or update of proveedor_id, fecha, plazo_comprometido, fecha_comprometida on public.pedidos_compra
  for each row execute function public.fijar_plazo_comprometido();
