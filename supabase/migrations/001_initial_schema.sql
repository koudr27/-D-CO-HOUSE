-- Deco House Full PostgreSQL / Supabase Migration
-- Run in Supabase SQL Editor for project: https://kgtkzaiygqcjoupvdvdx.supabase.co

create extension if not exists "pgcrypto";

-- 1. Profiles (linked to auth.users, role-based access control)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  full_name text,
  role text not null default 'customer' check (role in ('customer', 'admin')),
  created_at timestamptz not null default now()
);

-- 2. Categories
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name_ar text not null,
  name_fr text not null,
  description_ar text default '',
  description_fr text default '',
  image_url text default '',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 3. Products
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.categories(id) on delete set null,
  slug text unique not null,
  name_ar text not null,
  name_fr text not null,
  description_ar text not null,
  description_fr text not null,
  price numeric(12,2) not null check (price >= 0),
  is_demo_price boolean not null default false,
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  image_url text not null,
  is_published boolean not null default true,
  is_featured boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. Delivery Rates (58 Algerian Wilayas)
create table if not exists public.delivery_rates (
  id uuid primary key default gen_random_uuid(),
  wilaya_code integer unique not null check (wilaya_code between 1 and 58),
  wilaya_name_fr text not null,
  wilaya_name_ar text not null,
  home_price numeric(10,2) check (home_price >= 0),
  office_price numeric(10,2) check (office_price >= 0),
  is_active boolean not null default true,
  needs_review boolean not null default false,
  review_note text,
  updated_at timestamptz not null default now()
);

-- 5. Store Settings (Single row configuration)
create table if not exists public.store_settings (
  id integer primary key default 1 check (id = 1),
  store_name text not null default 'Deco House',
  phone text not null default '0660131093',
  whatsapp_number text not null default '+213660131093',
  instagram_url text not null default 'https://www.instagram.com/deco_house_16/',
  facebook_url text default '',
  tiktok_url text default '',
  support_email text default 'yt742628@gmail.com',
  updated_at timestamptz not null default now()
);

-- 6. Orders
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text unique not null,
  idempotency_key text unique,
  customer_first_name text not null,
  customer_last_name text not null,
  customer_phone text not null,
  wilaya_code integer not null references public.delivery_rates(wilaya_code),
  wilaya_name text not null,
  commune text not null,
  delivery_method text not null check (delivery_method in ('home', 'office')),
  address text,
  subtotal numeric(12,2) not null check (subtotal >= 0),
  delivery_fee numeric(10,2) not null check (delivery_fee >= 0),
  total_amount numeric(12,2) not null check (total_amount >= 0),
  status text not null default 'New' check (status in ('New', 'Confirmed', 'Preparing', 'Shipped', 'Delivered', 'Cancelled')),
  payment_method text not null default 'COD',
  whatsapp_status text not null default 'pending' check (whatsapp_status in ('pending', 'sent', 'failed', 'skipped_unconfigured')),
  whatsapp_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 7. Order Items
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name_ar text not null,
  product_name_fr text not null,
  unit_price numeric(12,2) not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0),
  line_total numeric(12,2) not null check (line_total >= 0)
);

-- 8. Notification Logs (WhatsApp delivery tracking & failures)
create table if not exists public.notification_logs (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete cascade,
  order_number text not null,
  channel text not null default 'whatsapp',
  recipient text not null,
  status text not null check (status in ('sent', 'failed', 'skipped_unconfigured')),
  error_message text,
  provider_response jsonb,
  created_at timestamptz not null default now()
);

-- Indexes
create index if not exists idx_products_category on public.products(category_id);
create index if not exists idx_products_published on public.products(is_published);
create index if not exists idx_orders_number on public.orders(order_number);
create index if not exists idx_orders_phone on public.orders(customer_phone);
create index if not exists idx_orders_status on public.orders(status);
create index if not exists idx_order_items_order on public.order_items(order_id);
create index if not exists idx_delivery_wilaya on public.delivery_rates(wilaya_code);
create index if not exists idx_notification_logs_order on public.notification_logs(order_id);

-- Updated_at trigger
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_products_updated on public.products;
create trigger trg_products_updated
before update on public.products
for each row execute function public.set_updated_at();

drop trigger if exists trg_orders_updated on public.orders;
create trigger trg_orders_updated
before update on public.orders
for each row execute function public.set_updated_at();

drop trigger if exists trg_delivery_updated on public.delivery_rates;
create trigger trg_delivery_updated
before update on public.delivery_rates
for each row execute function public.set_updated_at();

-- Admin role helper (prevents recursive RLS)
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

-- Bootstrap first admin automatically on signup for yt742628@gmail.com
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    lower(new.email),
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    case when lower(new.email) = 'yt742628@gmail.com' then 'admin' else 'customer' end
  )
  on conflict (id) do update
    set email = excluded.email,
        role = case when lower(excluded.email) = 'yt742628@gmail.com' then 'admin' else public.profiles.role end;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Enable RLS on all tables
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.delivery_rates enable row level security;
alter table public.store_settings enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.notification_logs enable row level security;

-- RLS Policies
drop policy if exists "Users read own profile or admin reads all" on public.profiles;
create policy "Users read own profile or admin reads all"
on public.profiles for select
using (auth.uid() = id or public.is_admin());

drop policy if exists "Admins manage profiles" on public.profiles;
create policy "Admins manage profiles"
on public.profiles for all
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Public reads active categories" on public.categories;
create policy "Public reads active categories"
on public.categories for select
using (is_active = true or public.is_admin());

drop policy if exists "Admins manage categories" on public.categories;
create policy "Admins manage categories"
on public.categories for all
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Public reads published products" on public.products;
create policy "Public reads published products"
on public.products for select
using (is_published = true or public.is_admin());

drop policy if exists "Admins manage products" on public.products;
create policy "Admins manage products"
on public.products for all
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Public reads active delivery rates" on public.delivery_rates;
create policy "Public reads active delivery rates"
on public.delivery_rates for select
using (is_active = true or public.is_admin());

drop policy if exists "Admins manage delivery rates" on public.delivery_rates;
create policy "Admins manage delivery rates"
on public.delivery_rates for all
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Public reads store settings" on public.store_settings;
create policy "Public reads store settings"
on public.store_settings for select
using (true);

drop policy if exists "Admins manage store settings" on public.store_settings;
create policy "Admins manage store settings"
on public.store_settings for all
using (public.is_admin())
with check (public.is_admin());

-- Orders, Order Items, Notification Logs: strictly admin-only direct access
drop policy if exists "Admins manage orders" on public.orders;
create policy "Admins manage orders"
on public.orders for all
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Admins manage order items" on public.order_items;
create policy "Admins manage order items"
on public.order_items for all
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Admins manage notification logs" on public.notification_logs;
create policy "Admins manage notification logs"
on public.notification_logs for all
using (public.is_admin())
with check (public.is_admin());

-- Atomic Order Creation RPC (recalculates prices, verifies delivery fee, locks stock with FOR UPDATE, prevents duplicates)
create or replace function public.create_order_atomic(
  p_idempotency_key text,
  p_first_name text,
  p_last_name text,
  p_phone text,
  p_wilaya_code integer,
  p_commune text,
  p_delivery_method text,
  p_address text,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing_order public.orders%rowtype;
  v_clean_idempotency text;
  v_first_name text;
  v_last_name text;
  v_commune text;
  v_rate public.delivery_rates%rowtype;
  v_delivery_fee numeric(10,2);
  v_subtotal numeric(12,2) := 0;
  v_total numeric(12,2) := 0;
  v_order_id uuid;
  v_order_number text;
  v_req record;
  v_product public.products%rowtype;
  v_line_total numeric(12,2);
  v_clean_phone text;
begin
  v_clean_idempotency := nullif(trim(coalesce(p_idempotency_key, '')), '');

  -- Check idempotency key to prevent duplicate submissions on double-click
  if v_clean_idempotency is not null then
    select * into v_existing_order from public.orders where idempotency_key = v_clean_idempotency;
    if found then
      return jsonb_build_object(
        'id', v_existing_order.id,
        'order_number', v_existing_order.order_number,
        'subtotal', v_existing_order.subtotal,
        'delivery_fee', v_existing_order.delivery_fee,
        'total_amount', v_existing_order.total_amount,
        'wilaya_name', v_existing_order.wilaya_name,
        'deduplicated', true
      );
    end if;
  end if;

  v_first_name := trim(coalesce(p_first_name, ''));
  v_last_name := trim(coalesce(p_last_name, ''));
  v_commune := trim(coalesce(p_commune, ''));

  if v_first_name = '' or v_last_name = '' then
    raise exception 'INVALID_NAME';
  end if;

  if v_commune = '' then
    raise exception 'INVALID_COMMUNE';
  end if;

  v_clean_phone := regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g');
  if length(v_clean_phone) < 9 then
    raise exception 'INVALID_PHONE';
  end if;

  if p_delivery_method not in ('home', 'office') then
    raise exception 'INVALID_DELIVERY_METHOD';
  end if;

  if p_delivery_method = 'home' and length(trim(coalesce(p_address, ''))) < 3 then
    raise exception 'ADDRESS_REQUIRED';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'EMPTY_CART';
  end if;

  -- Validate delivery rate
  select * into v_rate from public.delivery_rates where wilaya_code = p_wilaya_code and is_active = true;
  if not found then
    raise exception 'DELIVERY_UNAVAILABLE';
  end if;

  if p_delivery_method = 'home' then
    v_delivery_fee := v_rate.home_price;
  else
    v_delivery_fee := v_rate.office_price;
  end if;

  if v_delivery_fee is null then
    raise exception 'DELIVERY_METHOD_UNAVAILABLE';
  end if;

  -- First pass: aggregate quantities per productId cleanly (NO FOR UPDATE here)
  -- and lock each product row individually via a separate single-table SELECT ... FOR UPDATE
  for v_req in
    select
      nullif(trim(coalesce(elem->>'productId', '')), '')::uuid as product_id,
      sum((elem->>'quantity')::integer)::integer as total_qty,
      min((elem->>'quantity')::integer) as min_qty,
      bool_or(nullif(trim(coalesce(elem->>'quantity', '')), '') is null) as has_null_qty
    from jsonb_array_elements(p_items) as elem
    group by nullif(trim(coalesce(elem->>'productId', '')), '')::uuid
    order by 1
  loop
    if v_req.product_id is null then
      raise exception 'PRODUCT_NOT_FOUND';
    end if;

    if v_req.has_null_qty or v_req.min_qty is null or v_req.min_qty <= 0 or v_req.total_qty is null or v_req.total_qty <= 0 then
      raise exception 'INVALID_QUANTITY';
    end if;

    -- Separate single-row lock (no GROUP BY or aggregates in this query)
    select * into v_product
    from public.products
    where id = v_req.product_id and is_published = true
    for update;

    if not found then
      raise exception 'PRODUCT_NOT_FOUND';
    end if;

    if v_product.stock_quantity < v_req.total_qty then
      raise exception 'INSUFFICIENT_STOCK:%', v_product.name_ar;
    end if;

    v_subtotal := v_subtotal + (v_product.price * v_req.total_qty);
  end loop;

  v_total := v_subtotal + v_delivery_fee;
  v_order_number := 'DH-' || to_char(now(), 'YYMMDD') || '-' || upper(substring(replace(gen_random_uuid()::text, '-', ''), 1, 5));

  insert into public.orders (
    order_number,
    idempotency_key,
    customer_first_name,
    customer_last_name,
    customer_phone,
    wilaya_code,
    wilaya_name,
    commune,
    delivery_method,
    address,
    subtotal,
    delivery_fee,
    total_amount,
    status,
    payment_method
  ) values (
    v_order_number,
    v_clean_idempotency,
    v_first_name,
    v_last_name,
    v_clean_phone,
    p_wilaya_code,
    v_rate.wilaya_name_fr || ' - ' || v_rate.wilaya_name_ar,
    v_commune,
    p_delivery_method,
    nullif(trim(coalesce(p_address, '')), ''),
    v_subtotal,
    v_delivery_fee,
    v_total,
    'New',
    'COD'
  )
  returning id into v_order_id;

  -- Second pass: insert consolidated order_items & decrement locked stock
  for v_req in
    select
      nullif(trim(coalesce(elem->>'productId', '')), '')::uuid as product_id,
      sum((elem->>'quantity')::integer)::integer as total_qty
    from jsonb_array_elements(p_items) as elem
    group by nullif(trim(coalesce(elem->>'productId', '')), '')::uuid
    order by 1
  loop
    select * into v_product from public.products where id = v_req.product_id;
    v_line_total := v_product.price * v_req.total_qty;

    insert into public.order_items (
      order_id, product_id, product_name_ar, product_name_fr, unit_price, quantity, line_total
    ) values (
      v_order_id, v_product.id, v_product.name_ar, v_product.name_fr, v_product.price, v_req.total_qty, v_line_total
    );

    update public.products
    set stock_quantity = stock_quantity - v_req.total_qty
    where id = v_product.id;
  end loop;

  return jsonb_build_object(
    'id', v_order_id,
    'order_number', v_order_number,
    'subtotal', v_subtotal,
    'delivery_fee', v_delivery_fee,
    'total_amount', v_total,
    'wilaya_name', v_rate.wilaya_name_fr || ' - ' || v_rate.wilaya_name_ar,
    'deduplicated', false
  );
end;
$$;

grant execute on function public.create_order_atomic(text, text, text, text, integer, text, text, text, jsonb) to anon, authenticated;

-- Storage Bucket for product images
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

drop policy if exists "Public can view product images" on storage.objects;
create policy "Public can view product images"
on storage.objects for select
using (bucket_id = 'product-images');

drop policy if exists "Admins can upload product images" on storage.objects;
create policy "Admins can upload product images"
on storage.objects for insert
with check (bucket_id = 'product-images' and public.is_admin());

drop policy if exists "Admins can update product images" on storage.objects;
create policy "Admins can update product images"
on storage.objects for update
using (bucket_id = 'product-images' and public.is_admin());

drop policy if exists "Admins can delete product images" on storage.objects;
create policy "Admins can delete product images"
on storage.objects for delete
using (bucket_id = 'product-images' and public.is_admin());
