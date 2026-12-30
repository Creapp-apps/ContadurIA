-- Qué dólar usa cada proveedor que cotiza en US$. Los que ya existen quedan en blue, como hasta ahora.
alter table public.proveedores add column if not exists dolar_tipo text not null default 'blue';
alter table public.proveedores add column if not exists dolar_acordado numeric(12,2) check (dolar_acordado > 0);
alter table public.proveedores drop constraint if exists proveedores_dolar_check;
alter table public.proveedores add constraint proveedores_dolar_check
  check (dolar_tipo in ('blue','oficial','mep','acordado') and (dolar_tipo <> 'acordado' or dolar_acordado is not null));
