-- Permisos de tabla para usuarios logueados (RLS decide qué filas ven y modifican).
grant usage on schema public to authenticated;

grant select, insert, update, delete on
  public.organizations, public.memberships, public.profiles,
  public.proveedores, public.campos_personalizados, public.productos,
  public.pedidos_compra, public.pedido_items, public.impuestos_pedido,
  public.movimientos_stock, public.recetas, public.receta_items, public.receta_costos,
  public.ordenes_produccion, public.pagos
to authenticated;

grant select on public.auditoria to authenticated;
grant select on public.v_pedido_items_costo_real, public.v_stock_actual,
                public.v_costo_receta, public.v_deuda_proveedores to authenticated;

-- Tablas futuras: sin permisos por defecto para anon; authenticated se concede explícitamente.
alter default privileges in schema public revoke all on tables from anon;
