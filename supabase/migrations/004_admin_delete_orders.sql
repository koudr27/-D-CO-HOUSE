-- Deco House Migration 004:
-- Safe, admin-only deletion for orders with guaranteed cascading cleanup
-- Covers:
--   1. Foreign keys on order_items.order_id and notification_logs.order_id (ON DELETE CASCADE)
--   2. Explicit admin-only DELETE RLS policies on orders, order_items, and notification_logs
--   3. Atomic SECURITY INVOKER/admin-checked RPC public.delete_orders_admin(uuid[])

-- 1. Ensure order_items.order_id -> public.orders(id) uses ON DELETE CASCADE
do $$
declare
  v_conname text;
begin
  for v_conname in
    select c.conname
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    join pg_attribute a on a.attrelid = t.oid and a.attnum = any(c.conkey)
    where n.nspname = 'public'
      and t.relname = 'order_items'
      and c.contype = 'f'
      and a.attname = 'order_id'
  loop
    execute format('alter table public.order_items drop constraint if exists %I', v_conname);
  end loop;

  alter table public.order_items
    add constraint order_items_order_id_fkey
    foreign key (order_id)
    references public.orders(id)
    on delete cascade;
end;
$$;

-- 2. Ensure notification_logs.order_id -> public.orders(id) uses ON DELETE CASCADE
do $$
declare
  v_conname text;
begin
  for v_conname in
    select c.conname
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    join pg_attribute a on a.attrelid = t.oid and a.attnum = any(c.conkey)
    where n.nspname = 'public'
      and t.relname = 'notification_logs'
      and c.contype = 'f'
      and a.attname = 'order_id'
  loop
    execute format('alter table public.notification_logs drop constraint if exists %I', v_conname);
  end loop;

  alter table public.notification_logs
    add constraint notification_logs_order_id_fkey
    foreign key (order_id)
    references public.orders(id)
    on delete cascade;
end;
$$;

-- 3. Ensure RLS is enabled and explicit admin-only DELETE policies exist
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.notification_logs enable row level security;

drop policy if exists "Admins delete orders" on public.orders;
create policy "Admins delete orders"
on public.orders for delete
to authenticated
using (public.is_admin());

drop policy if exists "Admins delete order items" on public.order_items;
create policy "Admins delete order items"
on public.order_items for delete
to authenticated
using (public.is_admin());

drop policy if exists "Admins delete notification logs" on public.notification_logs;
create policy "Admins delete notification logs"
on public.notification_logs for delete
to authenticated
using (public.is_admin());

-- 4. Atomic admin-only order deletion RPC (cleans linked logs & items, never touches stock or unrelated data)
create or replace function public.delete_orders_admin(p_order_ids uuid[])
returns table(deleted_id uuid, deleted_order_number text)
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_ids uuid[];
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'ADMIN_REQUIRED';
  end if;

  select array_agg(distinct u.order_id)
  into v_ids
  from unnest(coalesce(p_order_ids, array[]::uuid[])) as u(order_id)
  where u.order_id is not null;

  if v_ids is null or cardinality(v_ids) = 0 then
    raise exception 'NO_ORDER_IDS';
  end if;

  -- Explicitly remove child records linked to the target orders (safe even before cascade)
  delete from public.notification_logs
  where order_id = any(v_ids);

  delete from public.order_items
  where order_id = any(v_ids);

  return query
  delete from public.orders o
  where o.id = any(v_ids)
  returning o.id, o.order_number;
end;
$$;

revoke all on function public.delete_orders_admin(uuid[]) from public, anon;
grant execute on function public.delete_orders_admin(uuid[]) to authenticated;
