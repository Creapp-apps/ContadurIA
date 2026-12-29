-- Seguimiento de reclamos: notas fechadas. No se editan ni se borran (se van con el pedido si se elimina).
create table if not exists public.reclamo_notas (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  control_id uuid not null references public.controles_calidad(id) on delete cascade,
  texto text not null check (length(trim(texto)) between 1 and 500),
  usuario uuid,
  usuario_nombre text,
  created_at timestamptz not null default now()
);
create index if not exists reclamo_notas_control on public.reclamo_notas (control_id, created_at);

alter table public.reclamo_notas enable row level security;
drop policy if exists "leer" on public.reclamo_notas;
create policy "leer" on public.reclamo_notas for select to authenticated using (public.puede_leer(org_id));
drop policy if exists "crear" on public.reclamo_notas;
create policy "crear" on public.reclamo_notas for insert to authenticated with check (
  public.puede_escribir(org_id)
  and exists (select 1 from public.controles_calidad c where c.id = control_id and c.org_id = reclamo_notas.org_id and c.reclamo is not null));
revoke all on public.reclamo_notas from anon, authenticated;
grant select, insert on public.reclamo_notas to authenticated;

-- Autor y fecha los pone la base, no la app.
create or replace function public.firmar_nota_reclamo() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.usuario := auth.uid();
  new.created_at := now();
  new.usuario_nombre := coalesce((select nullif(trim(nombre_completo), '') from profiles where id = auth.uid()),
                                 (select email from auth.users where id = auth.uid()));
  return new;
end $$;
revoke all on function public.firmar_nota_reclamo() from public, anon, authenticated;
drop trigger if exists firmar_nota on public.reclamo_notas;
create trigger firmar_nota before insert on public.reclamo_notas for each row execute function public.firmar_nota_reclamo();
