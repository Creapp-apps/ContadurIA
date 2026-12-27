-- Cada precio de lista dice si incluye IVA. null = sin confirmar (se usa la modalidad habitual del proveedor).
alter table public.proveedor_precios
  add column if not exists incluye_iva boolean,
  add column if not exists iva_alicuota numeric(5,2) check (iva_alicuota >= 0 and iva_alicuota <= 100);
