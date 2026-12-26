-- Proveedores: lista de precios (carga manual o extraída con IA) y documentos (facturas, comprobantes, etc.).
create table if not exists public.proveedor_precios (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  proveedor_id uuid not null references public.proveedores(id) on delete cascade,
  producto text not null check (length(trim(producto)) > 0),
  unidad text,
  precio numeric(14,2) not null check (precio >= 0),
  origen text,                       -- archivo del que se extrajo (null = carga manual)
  created_at timestamptz not null default now()
);
create index if not exists proveedor_precios_prov_idx on public.proveedor_precios (proveedor_id, lower(producto));

create table if not exists public.proveedor_documentos (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  proveedor_id uuid not null references public.proveedores(id) on delete cascade,
  nombre text not null,
  tipo text not null default 'otro' check (tipo in ('factura','comprobante_pago','remito','nota_credito','contrato','constancia','otro')),
  storage_path text not null,
  mime text,
  tamano bigint not null default 0,
  fecha_documento date not null default current_date,
  controlado boolean not null default false,   -- seguimiento: ya fue revisado
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index if not exists proveedor_documentos_prov_idx on public.proveedor_documentos (proveedor_id, created_at desc);

do $$
declare t text;
begin
  foreach t in array array['proveedor_precios','proveedor_documentos']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "leer" on public.%I for select to authenticated using (public.puede_leer(org_id))', t);
    execute format('create policy "crear" on public.%I for insert to authenticated with check (public.puede_escribir(org_id))', t);
    execute format('create policy "editar" on public.%I for update to authenticated using (public.puede_escribir(org_id)) with check (public.puede_escribir(org_id))', t);
    execute format('create policy "borrar" on public.%I for delete to authenticated using (public.puede_escribir(org_id))', t);
  end loop;
end $$;

-- Bucket privado: los archivos viven en <org_id>/<proveedor_id>/<archivo>.
insert into storage.buckets (id, name, public, file_size_limit)
values ('proveedores-docs', 'proveedores-docs', false, 10485760)
on conflict (id) do nothing;

create policy "docs leer" on storage.objects for select to authenticated
  using (bucket_id = 'proveedores-docs' and public.puede_leer(((storage.foldername(name))[1])::uuid));
create policy "docs subir" on storage.objects for insert to authenticated
  with check (bucket_id = 'proveedores-docs' and public.puede_escribir(((storage.foldername(name))[1])::uuid));
create policy "docs borrar" on storage.objects for delete to authenticated
  using (bucket_id = 'proveedores-docs' and public.puede_escribir(((storage.foldername(name))[1])::uuid));

-- Permisos de tabla para el rol de la app (RLS decide qué filas ve cada usuario).
grant select, insert, update, delete on public.proveedor_precios, public.proveedor_documentos to authenticated;
