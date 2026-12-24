-- Datos fiscales y de contacto de la empresa, editables desde Configuración → Empresa.
alter table organizations
  add column if not exists razon_social text,
  add column if not exists cuit text,
  add column if not exists condicion_iva text,
  add column if not exists domicilio text,
  add column if not exists telefono text;
alter table organizations drop constraint if exists organizations_condicion_iva_check;
alter table organizations add constraint organizations_condicion_iva_check
  check (condicion_iva is null or condicion_iva in ('responsable_inscripto','monotributo','exento','consumidor_final'));
