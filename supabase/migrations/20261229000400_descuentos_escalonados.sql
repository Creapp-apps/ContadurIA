-- Escala de descuentos del proveedor tal como la informa. Es un aviso para aplicar a mano: nada se calcula con esto.
alter table public.proveedores add column if not exists descuentos text check (length(descuentos) <= 1000);
