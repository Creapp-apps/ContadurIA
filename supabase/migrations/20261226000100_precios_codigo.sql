-- Código de producto de la lista del proveedor (solo si el proveedor lo informa; si no, queda vacío).
alter table public.proveedor_precios add column if not exists codigo text;
