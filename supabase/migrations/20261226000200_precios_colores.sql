-- Colores disponibles de un producto de la lista (vacío = el producto no tiene la variable "Color").
alter table public.proveedor_precios add column if not exists colores text[] not null default '{}';
