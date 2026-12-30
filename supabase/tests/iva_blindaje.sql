-- Prueba del blindaje de IVA. Base descartable con lo mínimo; nunca contra la base real.
-- Uso: psql -v ON_ERROR_STOP=1 -v migracion=supabase/migrations/20261230000000_iva_sin_copias.sql -f supabase/tests/iva_blindaje.sql
create table public.proveedores (id int primary key, condicion_iva text, campos_extra jsonb not null default '{}');
create table public.proveedor_precios (id int primary key, proveedor_id int references public.proveedores, precio numeric, incluye_iva boolean, iva_alicuota numeric(5,2));

-- Estado roto como hoy: la ficha dice «con IVA» y el precio quedó marcado «+ IVA».
insert into public.proveedores values (1, 'responsable_inscripto', '{"modalidad_habitual_de_precios":"Con IVA incluido"}'), (2, 'responsable_inscripto', '{}');
insert into public.proveedor_precios values (1, 1, 12880, false, 21), (2, 2, 100, false, 21);

\i :migracion

create function pg_temp.ver(fila int, esperado_inc boolean, esperado_alic numeric, caso text) returns void language plpgsql as $$
declare r record;
begin
  select incluye_iva, iva_alicuota into r from public.proveedor_precios where id = fila;
  if r.incluye_iva is distinct from esperado_inc or r.iva_alicuota is distinct from esperado_alic then
    raise exception 'FALLA %: incluye_iva=% iva_alicuota=%', caso, r.incluye_iva, r.iva_alicuota;
  end if;
  raise notice 'ok  %', caso;
end $$;

select pg_temp.ver(1, null, 21, 'lo ya roto queda destrabado');
select pg_temp.ver(2, false, 21, 'sin modalidad en la ficha no se toca nada');

insert into public.proveedor_precios values (3, 1, 100, true, null);
select pg_temp.ver(3, null, null, 'un precio igual a la ficha no guarda copia');
insert into public.proveedor_precios values (4, 1, 100, false, 10.5);
select pg_temp.ver(4, false, 10.5, 'una excepción del documento se guarda');

update public.proveedores set campos_extra = campos_extra || '{"otra_cosa":"x"}' where id = 1;
select pg_temp.ver(4, false, 10.5, 'editar otro dato de la ficha no borra excepciones');

update public.proveedores set campos_extra = '{"modalidad_habitual_de_precios":"Sin IVA incluido"}' where id = 1;
select pg_temp.ver(4, null, 10.5, 'cambiar la modalidad manda sobre la lista y conserva la alícuota propia');
select pg_temp.ver(3, null, null, 'lo heredado sigue heredando');

update public.proveedor_precios set incluye_iva = false where id = 3;
select pg_temp.ver(3, null, null, 'actualizar con lo mismo que la ficha no guarda copia');

update public.proveedor_precios set incluye_iva = true where id = 3;
update public.proveedores set condicion_iva = 'monotributo', campos_extra = '{"modalidad_habitual_de_precios":"Con IVA incluido"}' where id = 1;
select pg_temp.ver(3, null, null, 'pasar a monotributo limpia marcas');

update public.proveedores set campos_extra = campos_extra || '{"alicuota_habitual_de_iva":"10,5%"}' where id = 1;
select pg_temp.ver(4, null, null, 'cambiar la alícuota habitual limpia las propias');
insert into public.proveedor_precios values (5, 1, 100, null, 10.5);
select pg_temp.ver(5, null, null, 'alícuota igual a la ficha no guarda copia');
