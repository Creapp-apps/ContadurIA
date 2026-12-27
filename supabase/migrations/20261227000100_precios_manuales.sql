-- Lista de precios: solo un administrador modifica un precio cargado, y cada cambio queda registrado.
drop policy if exists "editar" on public.proveedor_precios;
create policy "editar" on public.proveedor_precios for update to authenticated
  using (public.es_admin(org_id)) with check (public.es_admin(org_id));

create table if not exists public.proveedor_precios_historial (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  proveedor_id uuid not null references public.proveedores(id) on delete cascade,
  precio_id uuid not null,          -- sin FK: el historial sobrevive si se borra el producto
  producto text not null,
  precio_anterior numeric(14,2) not null,
  precio_nuevo numeric(14,2) not null,
  usuario uuid,
  usuario_nombre text,
  created_at timestamptz not null default now()
);
create index if not exists precios_historial_idx on public.proveedor_precios_historial (precio_id, created_at desc);

alter table public.proveedor_precios_historial enable row level security;
create policy "leer" on public.proveedor_precios_historial for select to authenticated using (public.puede_leer(org_id));
-- Solo lectura para la app: las filas las escribe el trigger.
revoke all on public.proveedor_precios_historial from anon, authenticated;
grant select on public.proveedor_precios_historial to authenticated;

create or replace function public.registrar_cambio_precio() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into proveedor_precios_historial (org_id, proveedor_id, precio_id, producto, precio_anterior, precio_nuevo, usuario, usuario_nombre)
  values (new.org_id, new.proveedor_id, new.id, new.producto, old.precio, new.precio, auth.uid(),
          coalesce((select nullif(trim(nombre_completo), '') from profiles where id = auth.uid()),
                   (select email from auth.users where id = auth.uid())));
  return new;
end $$;
revoke all on function public.registrar_cambio_precio() from public, anon, authenticated;
drop trigger if exists historial_precio on public.proveedor_precios;
create trigger historial_precio after update of precio on public.proveedor_precios
  for each row when (old.precio is distinct from new.precio) execute function public.registrar_cambio_precio();
