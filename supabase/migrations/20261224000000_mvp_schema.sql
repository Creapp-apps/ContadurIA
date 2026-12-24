-- MVP Contaduría: proveedores, pedidos de compra, impuestos, stock, costo real, pagos y auditoría.
-- Multi-empresa: todas las tablas llevan org_id y están protegidas con RLS.

create extension if not exists pgcrypto;

-- ───────────── Utilidades ─────────────
create or replace function public.es_cuit_valido(c text) returns boolean
language plpgsql immutable as $$
declare d text := regexp_replace(coalesce(c, ''), '[^0-9]', '', 'g');
        pesos int[] := array[5,4,3,2,7,6,5,4,3,2]; s int := 0; v int; i int;
begin
  if length(d) <> 11 or d = '00000000000' then return false; end if;
  for i in 1..10 loop s := s + substr(d, i, 1)::int * pesos[i]; end loop;
  v := 11 - (s % 11);
  if v = 11 then v := 0; end if;
  if v = 10 then return false; end if;
  return v = substr(d, 11, 1)::int;
end $$;

create or replace function public.set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

-- ───────────── Empresas y miembros ─────────────
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(trim(nombre)) > 0),
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nombre_completo text,
  created_at timestamptz not null default now()
);

create table public.memberships (
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  rol text not null default 'operator' check (rol in ('owner','admin','operator','viewer')),
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);
create index on public.memberships (user_id);

create table public.org_counters (
  org_id uuid not null references public.organizations(id) on delete cascade,
  clave text not null,
  valor bigint not null default 0,
  primary key (org_id, clave)
);

create or replace function public.siguiente_numero(p_org uuid, p_clave text) returns bigint
language plpgsql security definer set search_path = public as $$
declare n bigint;
begin
  insert into org_counters (org_id, clave, valor) values (p_org, p_clave, 1)
  on conflict (org_id, clave) do update set valor = org_counters.valor + 1
  returning valor into n;
  return n;
end $$;
revoke all on function public.siguiente_numero(uuid, text) from public, anon, authenticated;

create or replace function public.puede_leer(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from memberships where org_id = p_org and user_id = auth.uid()) $$;

create or replace function public.puede_escribir(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from memberships where org_id = p_org and user_id = auth.uid()
                 and rol in ('owner','admin','operator')) $$;

create or replace function public.es_admin(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from memberships where org_id = p_org and user_id = auth.uid()
                 and rol in ('owner','admin')) $$;

-- Alta de empresa: crea la org y deja al usuario como owner.
create or replace function public.crear_organizacion(p_nombre text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_org uuid;
begin
  if auth.uid() is null then raise exception 'Necesitás iniciar sesión.'; end if;
  insert into organizations (nombre) values (p_nombre) returning id into v_org;
  insert into memberships (org_id, user_id, rol) values (v_org, auth.uid(), 'owner');
  return v_org;
end $$;
revoke all on function public.crear_organizacion(text) from public, anon;
grant execute on function public.crear_organizacion(text) to authenticated;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, nombre_completo) values (new.id, new.raw_user_meta_data->>'full_name')
  on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────────── Proveedores (hoja "Base de datos" del Excel) ─────────────
create table public.proveedores (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  codigo bigint not null,
  nombre text not null check (length(trim(nombre)) > 0),
  nombre_contacto text,
  cuit text check (cuit is null or public.es_cuit_valido(cuit)),
  direccion text, ciudad text, provincia text, codigo_postal text,
  email text, telefono text, pagina_web text,
  rubro text,
  tipo text check (tipo in ('juridica','fisica')),
  condicion_iva text check (condicion_iva in ('responsable_inscripto','monotributo','exento','consumidor_final')),
  compra_minima numeric(14,2) check (compra_minima >= 0),
  plazo_entrega_dias int check (plazo_entrega_dias >= 0),
  condicion_pago text,
  plazo_pago_dias int check (plazo_pago_dias >= 0),
  medio_pago text,
  condiciones_envio text,
  observaciones text,
  campos_extra jsonb not null default '{}'::jsonb,
  estado text not null default 'activo' check (estado in ('activo','inactivo')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, codigo)
);
create index on public.proveedores (org_id, estado);
create index on public.proveedores (org_id, lower(nombre));

-- Campos configurables (equivalente a la tabla ConfigCampos del Excel)
create table public.campos_personalizados (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  entidad text not null default 'proveedor' check (entidad in ('proveedor','producto')),
  clave text not null check (clave ~ '^[a-z][a-z0-9_]*$'),
  etiqueta text not null,
  grupo text not null default 'general',
  tipo_dato text not null default 'texto' check (tipo_dato in ('texto','entero','decimal','fecha','booleano')),
  obligatorio boolean not null default false,
  activo boolean not null default true,
  orden int not null default 0,
  created_at timestamptz not null default now(),
  unique (org_id, entidad, clave)
);

-- ───────────── Productos y stock ─────────────
create table public.productos (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  sku text not null,
  nombre text not null,
  color text,
  tipo text not null default 'materia_prima' check (tipo in ('materia_prima','insumo','producto_terminado')),
  unidad text not null default 'unidad',
  costo_actual numeric(14,2) not null default 0 check (costo_actual >= 0),
  precio_venta numeric(14,2) check (precio_venta >= 0),
  stock_minimo numeric(14,3) not null default 0,
  activo boolean not null default true,
  campos_extra jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, sku)
);

-- ───────────── Pedidos de compra (planilla de pedido) ─────────────
create table public.pedidos_compra (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  numero bigint not null,
  proveedor_id uuid not null references public.proveedores(id),
  fecha date not null default current_date,
  estado text not null default 'borrador' check (estado in ('borrador','confirmado','en_camino','recibido','anulado')),
  condicion_iva text,
  subtotal_mercaderia numeric(14,2) not null default 0,
  envio_proveedor numeric(14,2) not null default 0 check (envio_proveedor >= 0),
  otros_cargos numeric(14,2) not null default 0 check (otros_cargos >= 0),
  impuestos_adicionales numeric(14,2) not null default 0,
  total numeric(14,2) not null default 0,
  fecha_recepcion date,
  observaciones text,
  created_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, numero)
);
create index on public.pedidos_compra (org_id, estado, fecha desc);
create index on public.pedidos_compra (proveedor_id);

create table public.pedido_items (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  pedido_id uuid not null references public.pedidos_compra(id) on delete cascade,
  producto_id uuid references public.productos(id),
  codigo_proveedor text,
  descripcion text not null,
  color text,
  precio_unitario numeric(14,2) not null check (precio_unitario >= 0),   -- precio final, como en la planilla
  cantidad numeric(14,3) not null check (cantidad > 0),
  iva_alicuota numeric(5,2) not null default 0 check (iva_alicuota >= 0),
  iva_recuperable boolean not null default true,
  subtotal numeric(14,2) generated always as (round(precio_unitario * cantidad, 2)) stored,
  costo_neto_unitario numeric(14,4) generated always as (
    case when iva_recuperable then precio_unitario / (1 + iva_alicuota / 100) else precio_unitario end
  ) stored
);
create index on public.pedido_items (pedido_id);
create index on public.pedido_items (producto_id);

create table public.impuestos_pedido (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  pedido_id uuid not null references public.pedidos_compra(id) on delete cascade,
  tipo text not null check (tipo in ('iva','percepcion_iva','percepcion_iibb','percepcion_ganancias','otro')),
  descripcion text,
  base numeric(14,2),
  alicuota numeric(6,3),
  monto numeric(14,2) not null,
  incluido_en_precio boolean not null default false,
  recuperable boolean not null default false
);
create index on public.impuestos_pedido (pedido_id);

-- Recalcula totales del pedido (mercadería + envío + otros cargos + impuestos no incluidos)
create or replace function public.recalcular_pedido(p_pedido uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update pedidos_compra p set
    subtotal_mercaderia = coalesce((select sum(subtotal) from pedido_items where pedido_id = p.id), 0),
    impuestos_adicionales = coalesce((select sum(monto) from impuestos_pedido where pedido_id = p.id and not incluido_en_precio), 0)
  where p.id = p_pedido;
  update pedidos_compra p set total = subtotal_mercaderia + envio_proveedor + otros_cargos + impuestos_adicionales
  where p.id = p_pedido;
end $$;
revoke all on function public.recalcular_pedido(uuid) from public, anon, authenticated;

create or replace function public.trg_recalcular_pedido() returns trigger
language plpgsql as $$
begin
  perform public.recalcular_pedido(coalesce(new.pedido_id, old.pedido_id));
  return null;
end $$;
create trigger pedido_items_recalc after insert or update or delete on public.pedido_items
  for each row execute function public.trg_recalcular_pedido();
create trigger impuestos_pedido_recalc after insert or update or delete on public.impuestos_pedido
  for each row execute function public.trg_recalcular_pedido();

create or replace function public.trg_pedido_totales() returns trigger
language plpgsql as $$
begin
  new.total := new.subtotal_mercaderia + new.envio_proveedor + new.otros_cargos + new.impuestos_adicionales;
  return new;
end $$;
create trigger pedidos_totales before update of envio_proveedor, otros_cargos on public.pedidos_compra
  for each row execute function public.trg_pedido_totales();

-- ───────────── Movimientos de stock ─────────────
create table public.movimientos_stock (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  producto_id uuid not null references public.productos(id),
  fecha timestamptz not null default now(),
  tipo text not null check (tipo in ('ingreso_compra','consumo_produccion','ingreso_produccion','ajuste')),
  cantidad numeric(14,3) not null check (cantidad <> 0),          -- con signo
  costo_unitario numeric(14,4),
  pedido_item_id uuid references public.pedido_items(id),
  orden_produccion_id uuid,
  nota text,
  created_by uuid references auth.users(id) default auth.uid()
);
create index on public.movimientos_stock (org_id, producto_id, fecha desc);

-- ───────────── Recetas y producción ─────────────
create table public.recetas (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  producto_id uuid not null references public.productos(id),
  nombre text not null,
  activa boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.recetas (org_id, producto_id);

create table public.receta_items (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  receta_id uuid not null references public.recetas(id) on delete cascade,
  insumo_id uuid not null references public.productos(id),
  cantidad_por_unidad numeric(14,4) not null check (cantidad_por_unidad > 0),
  merma_pct numeric(5,2) not null default 0 check (merma_pct >= 0)
);
create index on public.receta_items (receta_id);

create table public.receta_costos (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  receta_id uuid not null references public.recetas(id) on delete cascade,
  tipo text not null check (tipo in ('mano_de_obra','indirecto','flete','otro')),
  descripcion text,
  monto_por_unidad numeric(14,2) not null check (monto_por_unidad >= 0)
);
create index on public.receta_costos (receta_id);

create table public.ordenes_produccion (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  receta_id uuid not null references public.recetas(id),
  fecha date not null default current_date,
  cantidad numeric(14,3) not null check (cantidad > 0),
  costo_total numeric(14,2),
  costo_unitario numeric(14,4),
  estado text not null default 'planificada' check (estado in ('planificada','en_proceso','terminada','anulada')),
  created_at timestamptz not null default now()
);
create index on public.ordenes_produccion (org_id, fecha desc);

-- ───────────── Pagos y vencimientos ─────────────
create table public.pagos (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  proveedor_id uuid not null references public.proveedores(id),
  pedido_id uuid references public.pedidos_compra(id),
  comprobante text,
  monto numeric(14,2) not null check (monto > 0),
  fecha_vencimiento date not null,
  fecha_pago date,
  medio text check (medio in ('transferencia','cheque','echeq','efectivo','tarjeta','otro')),
  estado text not null default 'pendiente' check (estado in ('pendiente','pagado','anulado')),
  observaciones text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.pagos (org_id, estado, fecha_vencimiento);
create index on public.pagos (proveedor_id);

-- ───────────── Auditoría (hoja "Historial administrativo") ─────────────
create table public.auditoria (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid default auth.uid(),
  tabla text not null,
  registro_id uuid,
  operacion text not null check (operacion in ('INSERT','UPDATE','DELETE')),
  anterior jsonb,
  posterior jsonb,
  cambios jsonb,
  created_at timestamptz not null default now()
);
create index on public.auditoria (org_id, created_at desc);
create index on public.auditoria (tabla, registro_id);

create or replace function public.audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
        v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
        v_row jsonb := coalesce(v_new, v_old);
        v_cambios jsonb;
begin
  if tg_op = 'UPDATE' then
    select coalesce(jsonb_object_agg(n.key, jsonb_build_object('de', v_old->n.key, 'a', n.value)), '{}'::jsonb)
      into v_cambios from jsonb_each(v_new) n
     where n.key <> 'updated_at' and v_old->n.key is distinct from n.value;
    if v_cambios = '{}'::jsonb then return new; end if;
  end if;
  insert into auditoria (org_id, tabla, registro_id, operacion, anterior, posterior, cambios)
  values ((v_row->>'org_id')::uuid, tg_table_name, (v_row->>'id')::uuid, tg_op, v_old, v_new, v_cambios);
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['proveedores','campos_personalizados','productos','pedidos_compra','pedido_items',
                           'impuestos_pedido','recetas','receta_items','receta_costos','ordenes_produccion','pagos']
  loop
    execute format('create trigger audit_%1$s after insert or update or delete on public.%1$s
                    for each row execute function public.audit_row()', t);
  end loop;
  foreach t in array array['proveedores','productos','pedidos_compra','recetas','pagos']
  loop
    execute format('create trigger touch_%1$s before update on public.%1$s
                    for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- Numeración automática por empresa
create or replace function public.trg_codigo_proveedor() returns trigger language plpgsql as $$
begin
  if new.codigo is null or new.codigo = 0 then new.codigo := public.siguiente_numero(new.org_id, 'proveedor'); end if;
  return new;
end $$;
create trigger proveedores_codigo before insert on public.proveedores
  for each row execute function public.trg_codigo_proveedor();
alter table public.proveedores alter column codigo set default 0;

create or replace function public.trg_numero_pedido() returns trigger language plpgsql as $$
begin
  if new.numero is null or new.numero = 0 then new.numero := public.siguiente_numero(new.org_id, 'pedido'); end if;
  return new;
end $$;
create trigger pedidos_numero before insert on public.pedidos_compra
  for each row execute function public.trg_numero_pedido();
alter table public.pedidos_compra alter column numero set default 0;

-- ───────────── Vistas ─────────────
-- Costo real de cada ítem: precio neto + envío, otros cargos e impuestos no recuperables prorrateados por peso.
create view public.v_pedido_items_costo_real with (security_invoker = true) as
select i.id as item_id, i.org_id, i.pedido_id, i.producto_id, i.cantidad,
       i.costo_neto_unitario,
       i.costo_neto_unitario + case
         when i.cantidad > 0 and p.subtotal_mercaderia > 0
         then ((p.envio_proveedor + p.otros_cargos + coalesce(x.no_recuperable, 0)) * (i.subtotal / p.subtotal_mercaderia)) / i.cantidad
         else 0 end as costo_unitario_real
from public.pedido_items i
join public.pedidos_compra p on p.id = i.pedido_id
left join lateral (select sum(monto) as no_recuperable from public.impuestos_pedido t
                   where t.pedido_id = p.id and not t.recuperable) x on true;

create view public.v_stock_actual with (security_invoker = true) as
select p.id as producto_id, p.org_id, p.sku, p.nombre, p.unidad, p.stock_minimo, p.costo_actual,
       coalesce(sum(m.cantidad), 0) as stock,
       coalesce(sum(m.cantidad), 0) < p.stock_minimo as bajo_minimo
from public.productos p
left join public.movimientos_stock m on m.producto_id = p.id
group by p.id;

create view public.v_costo_receta with (security_invoker = true) as
select r.id as receta_id, r.org_id, r.producto_id, r.nombre,
       coalesce(ins.costo, 0) as costo_insumos,
       coalesce(ext.costo, 0) as costo_adicional,
       coalesce(ins.costo, 0) + coalesce(ext.costo, 0) as costo_unitario
from public.recetas r
left join lateral (select sum(ri.cantidad_por_unidad * (1 + ri.merma_pct / 100) * pr.costo_actual) as costo
                   from public.receta_items ri join public.productos pr on pr.id = ri.insumo_id
                   where ri.receta_id = r.id) ins on true
left join lateral (select sum(monto_por_unidad) as costo from public.receta_costos where receta_id = r.id) ext on true;

create view public.v_deuda_proveedores with (security_invoker = true) as
select pr.id as proveedor_id, pr.org_id, pr.codigo, pr.nombre,
       coalesce(sum(pg.monto) filter (where pg.estado = 'pendiente'), 0) as deuda,
       min(pg.fecha_vencimiento) filter (where pg.estado = 'pendiente') as proximo_vencimiento
from public.proveedores pr
left join public.pagos pg on pg.proveedor_id = pr.id
group by pr.id;

-- Recibir un pedido: ingresa stock al costo real y actualiza el costo vigente de cada producto.
create or replace function public.recibir_pedido(p_pedido uuid) returns void
language plpgsql security invoker set search_path = public as $$
declare v_org uuid; v_estado text;
begin
  select org_id, estado into v_org, v_estado from pedidos_compra where id = p_pedido for update;
  if v_org is null then raise exception 'Pedido inexistente o sin acceso.'; end if;
  if not puede_escribir(v_org) then raise exception 'No tenés permiso para recibir pedidos.'; end if;
  if v_estado not in ('confirmado','en_camino') then
    raise exception 'Solo se puede recibir un pedido confirmado o en camino (estado actual: %).', v_estado;
  end if;
  insert into movimientos_stock (org_id, producto_id, tipo, cantidad, costo_unitario, pedido_item_id)
  select org_id, producto_id, 'ingreso_compra', cantidad, costo_unitario_real, item_id
  from v_pedido_items_costo_real where pedido_id = p_pedido and producto_id is not null;
  update productos pr set costo_actual = round(v.costo_unitario_real, 2)
  from v_pedido_items_costo_real v where v.pedido_id = p_pedido and v.producto_id = pr.id;
  update pedidos_compra set estado = 'recibido', fecha_recepcion = current_date where id = p_pedido;
end $$;
grant execute on function public.recibir_pedido(uuid) to authenticated;
revoke execute on function public.recibir_pedido(uuid) from anon;

-- ───────────── RLS ─────────────
do $$
declare t text;
begin
  foreach t in array array['proveedores','campos_personalizados','productos','pedidos_compra','pedido_items',
                           'impuestos_pedido','movimientos_stock','recetas','receta_items','receta_costos',
                           'ordenes_produccion','pagos']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "leer" on public.%I for select to authenticated using (public.puede_leer(org_id))', t);
    execute format('create policy "crear" on public.%I for insert to authenticated with check (public.puede_escribir(org_id))', t);
    execute format('create policy "editar" on public.%I for update to authenticated using (public.puede_escribir(org_id)) with check (public.puede_escribir(org_id))', t);
    execute format('create policy "borrar" on public.%I for delete to authenticated using (public.es_admin(org_id))', t);
  end loop;
end $$;

alter table public.organizations enable row level security;
create policy "leer" on public.organizations for select to authenticated using (public.puede_leer(id));
create policy "editar" on public.organizations for update to authenticated using (public.es_admin(id)) with check (public.es_admin(id));

alter table public.memberships enable row level security;
create policy "leer" on public.memberships for select to authenticated using (user_id = auth.uid() or public.es_admin(org_id));
create policy "crear" on public.memberships for insert to authenticated with check (public.es_admin(org_id));
create policy "editar" on public.memberships for update to authenticated using (public.es_admin(org_id)) with check (public.es_admin(org_id));
create policy "borrar" on public.memberships for delete to authenticated using (public.es_admin(org_id));

alter table public.profiles enable row level security;
create policy "leer" on public.profiles for select to authenticated using (id = auth.uid());
create policy "editar" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

alter table public.org_counters enable row level security;          -- sin políticas: solo funciones internas

alter table public.auditoria enable row level security;
create policy "leer" on public.auditoria for select to authenticated using (public.puede_leer(org_id));
revoke insert, update, delete on public.auditoria from authenticated, anon;

revoke all on all tables in schema public from anon;
