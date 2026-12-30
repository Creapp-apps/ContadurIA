-- Límite inferior del despacho: nunca antes de la fecha del pedido, venga de la pantalla, de un documento o de donde sea.
-- Solo mira lo que se está cambiando: un dato viejo mal cargado no traba otras operaciones.
create or replace function public.despacho_no_antes() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.fecha_despacho < new.fecha
     and (tg_op = 'INSERT' or new.fecha_despacho is distinct from old.fecha_despacho or new.fecha is distinct from old.fecha) then
    raise exception 'La fecha de despacho no puede ser anterior a la fecha del pedido.';
  end if;
  return new;
end $$;

-- «zz»: corre después de despacho_segun_papel, así controla la fecha que realmente queda.
drop trigger if exists despacho_zz_no_antes on public.pedidos_compra;
create trigger despacho_zz_no_antes before insert or update on public.pedidos_compra
  for each row execute function public.despacho_no_antes();
