-- Los códigos internos llevan las iniciales de la empresa (MIM-0002). El número no cambia.
alter table public.organizations add column if not exists prefijo_codigo text not null default 'PR'
  check (prefijo_codigo ~ '^[A-Z0-9]{2,6}$');

create or replace function public.trg_codigo_producto() returns trigger
language plpgsql security definer set search_path = public as $$
declare n bigint; v_pref text;
begin
  select prefijo_codigo into v_pref from organizations where id = new.org_id;
  -- El número asignado no cambia nunca; solo las iniciales, si la empresa cambia las suyas.
  if tg_op = 'UPDATE' then new.sku := v_pref || '-' || regexp_replace(old.sku, '^.*-', ''); return new; end if;
  n := siguiente_numero(new.org_id, 'producto');
  new.sku := v_pref || '-' || lpad(n::text, greatest(4, length(n::text)), '0');
  return new;
end $$;
revoke all on function public.trg_codigo_producto() from public, anon, authenticated;

create or replace function public.trg_prefijo_empresa() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update productos set sku = sku where org_id = new.id;
  return new;
end $$;
revoke all on function public.trg_prefijo_empresa() from public, anon, authenticated;
drop trigger if exists prefijo_empresa on public.organizations;
create trigger prefijo_empresa after update of prefijo_codigo on public.organizations
  for each row when (old.prefijo_codigo is distinct from new.prefijo_codigo) execute function public.trg_prefijo_empresa();

update public.organizations set prefijo_codigo = 'MIM' where nombre = 'Made in Mate';
