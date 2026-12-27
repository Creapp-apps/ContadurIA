-- Comprobantes de compra (factura, X, presupuesto, etc.) con sus renglones, cargados desde una foto/PDF y revisados a mano.
create table if not exists public.comprobantes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  -- restrict (no cascade): son registros contables, un proveedor con comprobantes no se borra.
  proveedor_id uuid not null references public.proveedores(id),
  tipo text not null check (tipo in ('factura_a','factura_b','factura_c','factura_m','factura_x','presupuesto','nota_credito','nota_debito','remito','ticket','otro')),
  punto_venta int check (punto_venta >= 0),
  numero bigint check (numero >= 0),
  fecha date not null,
  fecha_vencimiento date,
  cae text,
  neto numeric(14,2),
  iva numeric(14,2),
  percepciones numeric(14,2),
  otros numeric(14,2),
  total numeric(14,2) not null check (total >= 0),
  observaciones text,
  pago_id uuid references public.pagos(id) on delete set null,
  created_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now(),
  unique (id, org_id)
);
create index if not exists comprobantes_prov_idx on public.comprobantes (proveedor_id, fecha desc);
-- Evita cargar dos veces la misma factura.
create unique index if not exists comprobantes_unico on public.comprobantes
  (org_id, proveedor_id, tipo, coalesce(punto_venta, 0), numero) where numero is not null;

create table if not exists public.comprobante_items (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  comprobante_id uuid not null,
  orden int not null default 0,
  codigo text,
  descripcion text not null check (length(trim(descripcion)) > 0),
  cantidad numeric(14,3),
  unidad text,
  precio_unitario numeric(14,2),
  alicuota_iva numeric(5,2),
  importe numeric(14,2),
  foreign key (comprobante_id, org_id) references public.comprobantes(id, org_id) on delete cascade
);
create index if not exists comprobante_items_comp_idx on public.comprobante_items (comprobante_id, orden);

alter table public.proveedor_documentos add column if not exists comprobante_id uuid references public.comprobantes(id) on delete set null;

do $$
declare t text;
begin
  foreach t in array array['comprobantes','comprobante_items']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "leer" on public.%I for select to authenticated using (public.puede_leer(org_id))', t);
    execute format('create policy "crear" on public.%I for insert to authenticated with check (public.puede_escribir(org_id))', t);
    execute format('create policy "editar" on public.%I for update to authenticated using (public.puede_escribir(org_id)) with check (public.puede_escribir(org_id))', t);
    execute format('create policy "borrar" on public.%I for delete to authenticated using (public.puede_escribir(org_id))', t);
  end loop;
end $$;
grant select, insert, update, delete on public.comprobantes, public.comprobante_items to authenticated;

create trigger audit_comprobantes after insert or update or delete on public.comprobantes
  for each row execute function public.audit_row();

-- Alta atómica: proveedor nuevo (si hace falta) + comprobante + renglones + deuda opcional. Corre con la RLS del usuario.
create or replace function public.guardar_comprobante(p_org uuid, p jsonb) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare
  v_prov uuid := nullif(p->>'proveedor_id', '')::uuid;
  v_nuevo boolean := false;
  c jsonb := p->'comprobante';
  v_comp uuid;
  v_pago uuid;
begin
  if not puede_escribir(p_org) then raise exception 'No tenés permiso para cargar comprobantes.'; end if;
  if v_prov is null then
    insert into proveedores (org_id, nombre, cuit, condicion_iva, direccion)
    values (p_org, trim(p#>>'{proveedor,nombre}'), nullif(p#>>'{proveedor,cuit}', ''),
            nullif(p#>>'{proveedor,condicion_iva}', ''), nullif(p#>>'{proveedor,direccion}', ''))
    returning id into v_prov;
    v_nuevo := true;
  elsif not exists (select 1 from proveedores where id = v_prov and org_id = p_org) then
    raise exception 'El proveedor no existe.';
  end if;

  insert into comprobantes (org_id, proveedor_id, tipo, punto_venta, numero, fecha, fecha_vencimiento, cae,
                            neto, iva, percepciones, otros, total, observaciones)
  values (p_org, v_prov, c->>'tipo', (c->>'punto_venta')::int, (c->>'numero')::bigint, (c->>'fecha')::date,
          (c->>'fecha_vencimiento')::date, c->>'cae', (c->>'neto')::numeric, (c->>'iva')::numeric,
          (c->>'percepciones')::numeric, (c->>'otros')::numeric, (c->>'total')::numeric, c->>'observaciones')
  returning id into v_comp;

  insert into comprobante_items (org_id, comprobante_id, orden, codigo, descripcion, cantidad, unidad, precio_unitario, alicuota_iva, importe)
  select p_org, v_comp, t.ord, t.i->>'codigo', t.i->>'descripcion', (t.i->>'cantidad')::numeric, t.i->>'unidad',
         (t.i->>'precio_unitario')::numeric, (t.i->>'alicuota_iva')::numeric, (t.i->>'importe')::numeric
  from jsonb_array_elements(coalesce(p->'items', '[]'::jsonb)) with ordinality as t(i, ord);

  if coalesce((p->>'generar_deuda')::boolean, false) then
    insert into pagos (org_id, proveedor_id, comprobante, monto, fecha_vencimiento)
    values (p_org, v_prov, p->>'etiqueta', (c->>'total')::numeric,
            coalesce((c->>'fecha_vencimiento')::date, (c->>'fecha')::date))
    returning id into v_pago;
    update comprobantes set pago_id = v_pago where id = v_comp;
  end if;

  return jsonb_build_object('comprobante_id', v_comp, 'proveedor_id', v_prov, 'proveedor_nuevo', v_nuevo);
end $$;
revoke all on function public.guardar_comprobante(uuid, jsonb) from public, anon;
grant execute on function public.guardar_comprobante(uuid, jsonb) to authenticated;
