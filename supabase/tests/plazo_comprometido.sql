\set ON_ERROR_STOP on
begin;
alter table pedidos_compra disable trigger user;
alter table pedidos_compra enable trigger plazo_comprometido;
set session_replication_role = origin;
insert into organizations (id, nombre) values ('00000000-0000-0000-0000-000000000001', 'T');
insert into proveedores (id, org_id, codigo, nombre, plazo_entrega_dias) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000001', 1, 'A', 7),
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-000000000001', 2, 'B', null);
insert into pedidos_compra (org_id, numero, proveedor_id, fecha) values ('00000000-0000-0000-0000-000000000001', 1, '00000000-0000-0000-0000-00000000000a', '2026-12-01');
select 'alta', plazo_comprometido, fecha_comprometida from pedidos_compra;
update proveedores set plazo_entrega_dias = 10 where nombre = 'A';
update pedidos_compra set fecha = '2026-12-02';
select 'cambia fecha, conserva 7', plazo_comprometido, fecha_comprometida from pedidos_compra;
update pedidos_compra set fecha_comprometida = '2027-05-05', plazo_comprometido = 99;
select 'no se pisa a mano', plazo_comprometido, fecha_comprometida from pedidos_compra;
update pedidos_compra set proveedor_id = '00000000-0000-0000-0000-00000000000b';
select 'sin plazo', plazo_comprometido, fecha_comprometida from pedidos_compra;
rollback;
