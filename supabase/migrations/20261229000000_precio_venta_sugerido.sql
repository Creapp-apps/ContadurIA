-- Precio de venta que sugiere el proveedor en su lista. Referencia: nunca se usa como costo.
alter table public.proveedor_precios
  add column if not exists precio_venta_sugerido numeric(14,2) check (precio_venta_sugerido >= 0);
