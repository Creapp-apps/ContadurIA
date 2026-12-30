-- IVA de la lista de precios: la ficha del proveedor manda.
-- Cada precio guarda «incluye_iva» / «iva_alicuota» solo cuando DIFIERE de la ficha (excepción del documento
-- o cargada a mano). null = hereda la ficha vigente. Antes se copiaba la modalidad en cada precio y, al
-- cambiar la ficha, la copia vieja seguía mandando (se sumaba IVA a precios que ya lo tenían).

create or replace function public.iva_modalidad(extra jsonb) returns boolean language sql immutable set search_path = '' as $$
  select case
    when lower(extra->>'modalidad_habitual_de_precios') like 'con iva%' then true
    when lower(extra->>'modalidad_habitual_de_precios') like 'sin iva%' then false
  end
$$;

-- Mismo criterio que reglaIva() en src/lib/iva.ts.
create or replace function public.iva_alicuota_ficha(extra jsonb) returns numeric language sql immutable set search_path = '' as $$
  select case
    when lower(extra->>'alicuota_habitual_de_iva') = 'exento' then 0
    when btrim(replace(replace(extra->>'alicuota_habitual_de_iva', '%', ''), ',', '.')) ~ '^[0-9]+(\.[0-9]+)?$'
      then btrim(replace(replace(extra->>'alicuota_habitual_de_iva', '%', ''), ',', '.'))::numeric
  end
$$;

create or replace function public.precio_iva_sin_copia() returns trigger language plpgsql security definer set search_path = '' as $$
declare extra jsonb;
begin
  select p.campos_extra into extra from public.proveedores p where p.id = new.proveedor_id;
  if new.incluye_iva = public.iva_modalidad(extra) then new.incluye_iva := null; end if;
  if new.iva_alicuota = public.iva_alicuota_ficha(extra) then new.iva_alicuota := null; end if;
  return new;
end $$;

-- security definer: quien edita la ficha puede no tener permiso para editar precios, y las marcas viejas
-- tienen que caer igual.
create or replace function public.ficha_iva_manda() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if public.iva_modalidad(new.campos_extra) is not null
     and (public.iva_modalidad(new.campos_extra) is distinct from public.iva_modalidad(old.campos_extra)
          or new.condicion_iva is distinct from old.condicion_iva) then
    update public.proveedor_precios set incluye_iva = null where proveedor_id = new.id and incluye_iva is not null;
  end if;
  if public.iva_alicuota_ficha(new.campos_extra) is distinct from public.iva_alicuota_ficha(old.campos_extra)
     and public.iva_alicuota_ficha(new.campos_extra) is not null then
    update public.proveedor_precios set iva_alicuota = null where proveedor_id = new.id and iva_alicuota is not null;
  end if;
  return null;
end $$;

drop trigger if exists iva_sin_copia on public.proveedor_precios;
create trigger iva_sin_copia before insert or update of incluye_iva, iva_alicuota, proveedor_id on public.proveedor_precios
  for each row execute function public.precio_iva_sin_copia();

drop trigger if exists ficha_iva_manda on public.proveedores;
create trigger ficha_iva_manda after update of condicion_iva, campos_extra on public.proveedores
  for each row execute function public.ficha_iva_manda();

-- Destraba lo ya cargado: donde la ficha define la modalidad (o la alícuota), la ficha manda.
update public.proveedor_precios pr set incluye_iva = null
  from public.proveedores p
 where p.id = pr.proveedor_id and pr.incluye_iva is not null and public.iva_modalidad(p.campos_extra) is not null;
update public.proveedor_precios pr set iva_alicuota = null
  from public.proveedores p
 where p.id = pr.proveedor_id and pr.iva_alicuota = public.iva_alicuota_ficha(p.campos_extra);
