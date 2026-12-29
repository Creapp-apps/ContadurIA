-- Qué comprobante emite cada proveedor, y qué factura respalda cada compra recibida.
alter table public.proveedores add column if not exists emite text
  check (emite in ('factura_a','factura_c','factura_x','ninguno'));

-- Una compra sin fila acá está pendiente de factura. Una misma factura puede cubrir varias órdenes.
create table if not exists public.factura_pedido (
  pedido_id uuid primary key references public.pedidos_compra(id) on delete cascade,
  org_id uuid not null references public.organizations(id) on delete cascade,
  comprobante_id uuid not null references public.comprobantes(id) on delete cascade,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists factura_pedido_comp on public.factura_pedido (comprobante_id);

alter table public.factura_pedido enable row level security;
drop policy if exists "leer" on public.factura_pedido;
create policy "leer" on public.factura_pedido for select to authenticated using (public.puede_leer(org_id));
drop policy if exists "crear" on public.factura_pedido;
create policy "crear" on public.factura_pedido for insert to authenticated with check (
  public.puede_escribir(org_id) and exists (
    select 1 from public.pedidos_compra p join public.comprobantes c on c.proveedor_id = p.proveedor_id and c.org_id = p.org_id
    where p.id = factura_pedido.pedido_id and c.id = factura_pedido.comprobante_id and p.org_id = factura_pedido.org_id
      and p.estado = 'recibido' and c.tipo in ('factura_a','factura_b','factura_c','factura_m')));
drop policy if exists "borrar" on public.factura_pedido;
create policy "borrar" on public.factura_pedido for delete to authenticated using (public.puede_escribir(org_id));
revoke all on public.factura_pedido from anon, authenticated;
grant select, insert, delete on public.factura_pedido to authenticated;
