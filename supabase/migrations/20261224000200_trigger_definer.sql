-- Los triggers llaman a funciones internas sin permiso para usuarios: deben correr como definer.
alter function public.trg_codigo_proveedor() security definer set search_path = public;
alter function public.trg_numero_pedido() security definer set search_path = public;
alter function public.trg_recalcular_pedido() security definer set search_path = public;
-- El trigger de auditoría ya era definer; se refuerza el resto del schema contra search_path hijack.
alter function public.set_updated_at() set search_path = public;
alter function public.trg_pedido_totales() set search_path = public;
