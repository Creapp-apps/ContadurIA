-- Campos del proveedor administrables desde la app:
--  * tipo "lista" con opciones editables
--  * secciones (columna grupo ya existente)
--  * ocultar / renombrar campos del sistema
--  * borrar (limpiando los datos guardados) y reordenar

alter table campos_personalizados add column if not exists opciones jsonb not null default '[]'::jsonb;
alter table campos_personalizados drop constraint if exists campos_personalizados_tipo_dato_check;
alter table campos_personalizados add constraint campos_personalizados_tipo_dato_check
  check (tipo_dato = any (array['texto','entero','decimal','fecha','booleano','lista']));

create table if not exists campos_fijos_config (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  entidad text not null default 'proveedor' check (entidad = 'proveedor'),
  clave text not null,
  etiqueta text,
  oculto boolean not null default false,
  unique (org_id, entidad, clave)
);
alter table campos_fijos_config enable row level security;
create policy leer on campos_fijos_config for select using (puede_leer(org_id));
create policy crear on campos_fijos_config for insert with check (es_admin(org_id));
create policy editar on campos_fijos_config for update using (es_admin(org_id)) with check (es_admin(org_id));
create policy borrar on campos_fijos_config for delete using (es_admin(org_id));
grant select, insert, update, delete on campos_fijos_config to authenticated;

create or replace function eliminar_campo(p_id uuid) returns void
language plpgsql security invoker set search_path = public as $$
declare v campos_personalizados;
begin
  select * into v from campos_personalizados where id = p_id;
  if not found then raise exception 'El campo no existe.'; end if;
  if not es_admin(v.org_id) then raise exception 'Solo los administradores pueden quitar campos.'; end if;
  if v.entidad = 'proveedor' then
    update proveedores set campos_extra = campos_extra - v.clave where org_id = v.org_id and campos_extra ? v.clave;
  end if;
  delete from campos_personalizados where id = p_id;
end $$;

create or replace function reordenar_campos(p_ids uuid[]) returns void
language plpgsql security invoker set search_path = public as $$
begin
  update campos_personalizados c set orden = t.ord
  from unnest(p_ids) with ordinality as t(id, ord)
  where c.id = t.id and es_admin(c.org_id);
end $$;

-- Campos de ejemplo que trae cada empresa nueva (los de la planilla de Condiciones comerciales).
create or replace function sembrar_campos_proveedor(p_org uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into campos_personalizados (org_id, entidad, clave, etiqueta, grupo, tipo_dato, opciones, orden) values
    (p_org, 'proveedor', 'entrega_lista_de_precios', 'Entrega lista de precios', 'Condiciones comerciales', 'lista', '["Sí","No"]', 1),
    (p_org, 'proveedor', 'discrimina_iva', 'Discrimina IVA', 'Condiciones comerciales', 'lista', '["Sí","No"]', 2),
    (p_org, 'proveedor', 'alicuota_habitual_de_iva', 'Alícuota habitual de IVA', 'Condiciones comerciales', 'lista', '["21%","10,5%","27%","Exento"]', 3),
    (p_org, 'proveedor', 'modalidad_habitual_de_precios', 'Modalidad habitual de precios', 'Condiciones comerciales', 'lista', '["Sin IVA incluido","Con IVA incluido"]', 4)
  on conflict (org_id, entidad, clave) do nothing;
end $$;
revoke execute on function sembrar_campos_proveedor(uuid) from public, anon, authenticated;

create or replace function crear_organizacion(p_nombre text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_org uuid;
begin
  if auth.uid() is null then raise exception 'Necesitás iniciar sesión.'; end if;
  insert into organizations (nombre) values (p_nombre) returning id into v_org;
  insert into memberships (org_id, user_id, rol) values (v_org, auth.uid(), 'owner');
  perform sembrar_campos_proveedor(v_org);
  return v_org;
end $$;

-- Empresas que ya existían: les agrega los mismos campos de ejemplo.
select sembrar_campos_proveedor(id) from organizations;
