-- Por qué se dio por recibido un pedido que todavía tenía saldo sin pagar.
alter table public.pedidos_compra add column if not exists motivo_saldo text check (length(motivo_saldo) <= 300);
