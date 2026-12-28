-- Cada producto del stock tiene un código interno propio, correlativo y automático (PR-0001).
-- Se guarda en productos.sku. El código del proveedor sigue en los ítems del pedido.
create or replace function public.trg_codigo_producto() returns trigger
language plpgsql security definer set search_path = public as $$
declare n bigint;
begin
  if tg_op = 'UPDATE' then new.sku := old.sku; return new; end if;  -- no se cambia nunca
  n := siguiente_numero(new.org_id, 'producto');
  new.sku := 'PR-' || lpad(n::text, greatest(4, length(n::text)), '0');
  return new;
end $$;
revoke all on function public.trg_codigo_producto() from public, anon, authenticated;

drop trigger if exists productos_codigo on public.productos;

-- Los productos ya cargados se numeran por antigüedad (también los eliminados).
do $$
declare r record; n bigint;
begin
  for r in select id, org_id from productos p where sku !~ '^PR-[0-9]{4,}$'
              and exists (select 1 from organizations o where o.id = p.org_id) order by created_at, id loop  -- sin restos de empresas borradas
    n := siguiente_numero(r.org_id, 'producto');
    update productos set sku = 'PR-' || lpad(n::text, greatest(4, length(n::text)), '0') where id = r.id;
  end loop;
end $$;

create trigger productos_codigo before insert or update of sku on public.productos
  for each row execute function public.trg_codigo_producto();
