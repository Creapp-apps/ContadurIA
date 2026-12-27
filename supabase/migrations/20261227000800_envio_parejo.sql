-- El envío se reparte en partes iguales por unidad recibida, no según el precio.
-- Otros cargos e impuestos no recuperables siguen repartiéndose según el precio.
create or replace view public.v_pedido_items_costo_real with (security_invoker = true) as
select i.id as item_id, i.org_id, i.pedido_id, i.producto_id,
       coalesce(i.cantidad_recibida, i.cantidad)::numeric(14,3) as cantidad,
       i.costo_neto_unitario,
       i.costo_neto_unitario
       + case when coalesce(i.cantidad_recibida, i.cantidad) > 0
              then p.envio_proveedor / sum(coalesce(i.cantidad_recibida, i.cantidad)) over (partition by i.pedido_id) else 0 end
       + case when coalesce(i.cantidad_recibida, i.cantidad) > 0 and p.subtotal_mercaderia > 0
              then ((p.otros_cargos + coalesce(x.no_recuperable, 0))
                    * (round(i.precio_unitario * coalesce(i.cantidad_recibida, i.cantidad), 2) / p.subtotal_mercaderia))
                   / coalesce(i.cantidad_recibida, i.cantidad)
              else 0 end as costo_unitario_real
from public.pedido_items i
join public.pedidos_compra p on p.id = i.pedido_id
left join lateral (select sum(monto) as no_recuperable from public.impuestos_pedido t
                   where t.pedido_id = p.id and not t.recuperable) x on true;

-- Lo que ya había entrado al stock con el reparto anterior.
-- El costo vigente del producto solo se toca si nadie lo cambió a mano después de la compra.
with ultima as (
  select distinct on (m.producto_id) m.producto_id, m.pedido_item_id, m.costo_unitario
  from public.movimientos_stock m
  join public.pedido_items i on i.id = m.pedido_item_id
  join public.pedidos_compra p on p.id = i.pedido_id and p.estado <> 'anulado'
  where m.tipo = 'ingreso_compra' order by m.producto_id, m.fecha desc
)
update public.productos pr set costo_actual = round(v.costo_unitario_real, 2)
from ultima u join public.v_pedido_items_costo_real v on v.item_id = u.pedido_item_id
where pr.id = u.producto_id and pr.costo_actual = round(u.costo_unitario, 2);

update public.movimientos_stock m set costo_unitario = v.costo_unitario_real
from public.v_pedido_items_costo_real v
where v.item_id = m.pedido_item_id and m.tipo = 'ingreso_compra';
