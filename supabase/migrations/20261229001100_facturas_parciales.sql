-- Una compra puede facturarse en varias partes. Si no coincide, se puede dar por buena con justificación.
alter table public.factura_pedido add column if not exists id uuid not null default gen_random_uuid();
alter table public.factura_pedido drop constraint if exists factura_pedido_pkey;
alter table public.factura_pedido add constraint factura_pedido_pkey primary key (pedido_id, comprobante_id);

create table if not exists public.factura_cierres (
  pedido_id uuid primary key references public.pedidos_compra(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  nota text not null check (length(trim(nota)) between 5 and 400),
  -- Lo que se aceptó: si después cambia algo, la alerta vuelve.
  facturado numeric(14,2) not null,
  comprado numeric(14,2) not null,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
alter table public.factura_cierres enable row level security;
drop policy if exists "leer" on public.factura_cierres;
create policy "leer" on public.factura_cierres for select to authenticated using (public.puede_leer(org_id));
drop policy if exists "crear" on public.factura_cierres;
create policy "crear" on public.factura_cierres for insert to authenticated with check (public.puede_escribir(org_id)
  and exists (select 1 from public.pedidos_compra p where p.id = factura_cierres.pedido_id and p.org_id = factura_cierres.org_id));
drop policy if exists "borrar" on public.factura_cierres;
create policy "borrar" on public.factura_cierres for delete to authenticated using (public.puede_escribir(org_id));
revoke all on public.factura_cierres from anon, authenticated;
grant select, insert, delete on public.factura_cierres to authenticated;

drop trigger if exists audit_factura_pedido on public.factura_pedido;
create trigger audit_factura_pedido after insert or delete on public.factura_pedido for each row execute function public.audit_row();
drop trigger if exists audit_factura_cierres on public.factura_cierres;
create trigger audit_factura_cierres after insert or delete on public.factura_cierres for each row execute function public.audit_row();
