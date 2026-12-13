-- ============================================================================
-- Deco House Complete Unified Supabase Setup Script (Idempotent)
-- Combines in exact order:
--   1. 001_initial_schema.sql
--   2. 002_admin_profile_and_security_hardening.sql
--   3. seed.sql
-- (Note: No 003 migration exists in the repository.)
--
-- Target Project: https://kgtkzaiygqcjoupvdvdx.supabase.co
-- Prerequisite: Auth user 17111529-1717-4e55-a400-cbb5def1abe9 (yt742628@gmail.com)
--               must exist in auth.users before executing.
-- ============================================================================

create extension if not exists "pgcrypto";

-- ============================================================================
-- PART 1: TABLES & CONSTRAINTS
-- ============================================================================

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

-- ============================================================================
-- PART 2: INDEXES
-- ============================================================================

create index if not exists idx_products_category on public.products(category_id);
create index if not exists idx_products_published on public.products(is_published);
create index if not exists idx_orders_phone on public.orders(customer_phone);
create index if not exists idx_orders_status on public.orders(status);
create index if not exists idx_order_items_order on public.order_items(order_id);
create index if not exists idx_notification_logs_order on public.notification_logs(order_id);

-- ============================================================================
-- PART 3: TRIGGERS, RBAC & HARDENED AUTH FUNCTIONS (001 + 002 MERGED)
-- ============================================================================

-- Remove legacy public order tracking RPC if present
drop function if exists public.track_order_public(text, text);

-- Updated_at trigger
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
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

-- Hardened auth user bootstrap (only the verified UUID + email receives admin)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id constant uuid := '17111529-1717-4e55-a400-cbb5def1abe9'::uuid;
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    lower(new.email),
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    case
      when new.id = v_admin_id and lower(new.email) = 'yt742628@gmail.com' then 'admin'
      else 'customer'
    end
  )
  on conflict (id) do update
    set email = excluded.email,
        role = case
          when excluded.id = v_admin_id and lower(excluded.email) = 'yt742628@gmail.com' then 'admin'
          else public.profiles.role
        end;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Trigger to prevent non-admin role privilege escalation on public.profiles
create or replace function public.prevent_non_admin_role_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Allow SQL Editor / migrations / service_role / auth triggers (where auth.uid() is null)
  if auth.uid() is null or current_user in ('postgres', 'supabase_admin', 'service_role') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.role <> 'customer' and not public.is_admin() then
      raise exception 'FORBIDDEN_ROLE_ASSIGNMENT';
    end if;
  elsif tg_op = 'UPDATE' then
    if new.role is distinct from old.role and not public.is_admin() then
      raise exception 'FORBIDDEN_ROLE_ESCALATION';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_prevent_role_escalation on public.profiles;
create trigger trg_prevent_role_escalation
before insert or update on public.profiles
for each row execute function public.prevent_non_admin_role_escalation();

-- ============================================================================
-- PART 4: ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.delivery_rates enable row level security;
alter table public.store_settings enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.notification_logs enable row level security;

-- Profiles (clean explicit policies from 002; drops legacy wildcard policy if present)
drop policy if exists "Users read own profile or admin reads all" on public.profiles;
create policy "Users read own profile or admin reads all"
on public.profiles for select
using (auth.uid() = id or public.is_admin());

drop policy if exists "Admins manage profiles" on public.profiles;

drop policy if exists "Admins insert profiles" on public.profiles;
create policy "Admins insert profiles"
on public.profiles for insert
with check (public.is_admin());

drop policy if exists "Admins update profiles" on public.profiles;
create policy "Admins update profiles"
on public.profiles for update
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Admins delete profiles" on public.profiles;
create policy "Admins delete profiles"
on public.profiles for delete
using (public.is_admin());

-- Categories
drop policy if exists "Public reads active categories" on public.categories;
create policy "Public reads active categories"
on public.categories for select
using (is_active = true or public.is_admin());

drop policy if exists "Admins manage categories" on public.categories;
create policy "Admins manage categories"
on public.categories for all
using (public.is_admin())
with check (public.is_admin());

-- Products
drop policy if exists "Public reads published products" on public.products;
create policy "Public reads published products"
on public.products for select
using (is_published = true or public.is_admin());

drop policy if exists "Admins manage products" on public.products;
create policy "Admins manage products"
on public.products for all
using (public.is_admin())
with check (public.is_admin());

-- Delivery Rates
drop policy if exists "Public reads active delivery rates" on public.delivery_rates;
create policy "Public reads active delivery rates"
on public.delivery_rates for select
using (is_active = true or public.is_admin());

drop policy if exists "Admins manage delivery rates" on public.delivery_rates;
create policy "Admins manage delivery rates"
on public.delivery_rates for all
using (public.is_admin())
with check (public.is_admin());

-- Store Settings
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

-- ============================================================================
-- PART 5: ATOMIC ORDER CREATION RPC
-- ============================================================================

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

-- ============================================================================
-- PART 6: STORAGE BUCKET & IMAGE POLICIES
-- ============================================================================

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

-- ============================================================================
-- PART 7: VERIFY & LINK EXISTING ADMIN ACCOUNT (002)
-- ============================================================================

do $$
declare
  v_admin_id constant uuid := '17111529-1717-4e55-a400-cbb5def1abe9'::uuid;
  v_admin_email constant text := 'yt742628@gmail.com';
  v_found_email text;
begin
  select lower(email)
  into v_found_email
  from auth.users
  where id = v_admin_id;

  if not found then
    raise exception 'Expected Supabase Auth user % (%) does not exist in auth.users. Aborting admin linkage.', v_admin_id, v_admin_email;
  end if;

  if v_found_email <> lower(v_admin_email) then
    raise exception 'auth.users id % belongs to %, expected %. Aborting admin linkage.', v_admin_id, v_found_email, v_admin_email;
  end if;

  -- Remove any conflicting profile row for this email with a different UUID
  delete from public.profiles
  where lower(email) = lower(v_admin_email)
    and id <> v_admin_id;

  insert into public.profiles (id, email, full_name, role)
  values (v_admin_id, lower(v_admin_email), 'Deco House Admin', 'admin')
  on conflict (id) do update
    set email = excluded.email,
        role = 'admin';
end;
$$;

-- ============================================================================
-- PART 8: INITIAL SEED DATA (store_settings, categories, products, delivery)
-- ============================================================================

-- 1. Store Settings
insert into public.store_settings (id, store_name, phone, whatsapp_number, instagram_url, support_email)
values (1, 'Deco House', '0660131093', '+213660131093', 'https://www.instagram.com/deco_house_16/', 'yt742628@gmail.com')
on conflict (id) do nothing;

-- 2. Categories
insert into public.categories (slug, name_ar, name_fr, description_ar, description_fr, image_url, sort_order, is_active) values
  ('gold-serving-trays', 'صواني التقديم والديكور الذهبية', 'Plateaux dorés de service et déco', 'صواني مرآة ذهبية أنيقة لتقديم الضيافة وتزيين الطاولات.', 'Plateaux miroir dorés élégants pour le service et la décoration de table.', '/assets/aistudio/01-gold-decorative-tray_4d638210.jpg', 1, true),
  ('multi-tier-display-stands', 'حوامل العرض متعددة الطبقات', 'Présentoirs à étages', 'حوامل عرض ذهبية متعددة الطبقات للعطور، الحلويات والمناسبات.', 'Présentoirs dorés multi-niveaux pour parfums, pâtisseries et réceptions.', '/assets/aistudio/02-two-tier-gold-stand_0d2c4038.jpg', 2, true),
  ('jewelry-organizers', 'علب المجوهرات والإكسسوارات', 'Boîtes à bijoux et accessoires', 'علب مخملية ومنظمات أنيقة لحفظ المجوهرات والإكسسوارات.', 'Coffrets en velours et organiseurs raffinés pour vos bijoux.', '/assets/aistudio/03-pink-jewelry-box_79c549cb.jpg', 3, true),
  ('vanity-mirrors', 'مرايا الزينة', 'Miroirs de table et beauté', 'مرايا طاولة دائرية بإطار ذهبي تضيف لمسة فاخرة لطاولة التزيين.', 'Miroirs de table rotatifs à cadre doré pour coiffeuse et intérieur.', '/assets/aistudio/04-gold-tabletop-mirror_ee7f6f9d.jpg', 4, true),
  ('candle-holders', 'حوامل الشموع', 'Bougeoirs et photophores', 'حوامل شموع معدنية ذهبية لإضاءة دافئة وأجواء راقية.', 'Bougeoirs dorés élancés pour une ambiance chaleureuse et raffinée.', '/assets/aistudio/05-gold-candle-holders_61d04a2b.jpg', 5, true),
  ('vases-artificial-flowers', 'المزهريات والورود الاصطناعية', 'Vases et fleurs artificielles', 'مزهريات سيراميك مع تنسيقات ورود ناعمة تمنح منزلك حيوية دائمة.', 'Vases en céramique et compositions florales artificielles durables.', '/assets/aistudio/06-ceramic-vase-flowers_d5e6a7bc.jpg', 6, true)
on conflict (slug) do nothing;

-- 3. Six Demo Products (clearly marked is_demo_price = true)
insert into public.products (category_id, slug, name_ar, name_fr, description_ar, description_fr, price, is_demo_price, stock_quantity, image_url, is_published, is_featured)
select c.id, v.slug, v.name_ar, v.name_fr, v.description_ar, v.description_fr, v.price, true, v.stock_quantity, v.image_url, true, v.is_featured
from (values
  ('gold-serving-trays', 'gold-decorative-mirror-tray', 'صينية ديكور وتقديم ذهبية بقاعدة مرآة', 'Plateau décoratif doré à fond miroir', 'صينية دائرية بإطار معدني ذهبي مزخرف بحلقات متداخلة وقاعدة مرآة عاكسة مع أرجل كروية ثابتة، مثالية لتقديم الضيافة أو تنسيق العطور والشموع على طاولة الصالون.', 'Plateau rond en métal doré ajouré à motif d’anneaux avec base miroir et pieds sphériques stables. Idéal pour le service ou la mise en valeur de bougies et parfums.', 3200, 12, '/assets/aistudio/01-gold-decorative-tray_4d638210.jpg', true),
  ('multi-tier-display-stands', 'two-tier-gold-display-stand', 'حامل عرض ذهبي بطبقتين مع مقبض علوي', 'Présentoir doré à deux étages avec anneau', 'حامل عرض فاخر بطبقتين بقاعدة مرآة وإطار ذهبي مزخرف، مزود بمقبض دائري علوي لسهولة الحمل والتنقل. مناسب لتنظيم العطور ومستحضرات التجميل أو ضيافة الحلويات.', 'Présentoir élégant à deux niveaux en métal doré et plateaux miroir, doté d’un anneau de transport supérieur. Parfait pour les parfums, cosmétiques ou douceurs.', 4500, 8, '/assets/aistudio/02-two-tier-gold-stand_0d2c4038.jpg', true),
  ('jewelry-organizers', 'velvet-pink-jewelry-box-mirror', 'علبة مجوهرات مخملية وردية بمرآة داخلية', 'Boîte à bijoux en velours rose avec miroir', 'علبة مجوهرات أنيقة مكسوة بالمخمل الوردي الناعم مع قفل ذهبي ومرآة داخلية، مقسمة من الداخل لترتيب الخواتم والأقراط والساعات بعناية.', 'Coffret à bijoux habillé de velours rose doux avec fermoir doré, miroir intégré et compartiments modulés pour bagues, boucles d’oreilles et bracelets.', 2800, 15, '/assets/aistudio/03-pink-jewelry-box_79c549cb.jpg', true),
  ('vanity-mirrors', 'gold-round-tabletop-vanity-mirror', 'مرآة زينة ذهبية دائرية للطاولة', 'Miroir de table rond doré orientable', 'مرآة طاولة دائرية قابلة للإمالة بإطار معدني ذهبي لامع وقاعدة دائرية متينة، تضيف لمسة راقية لغرفة النوم أو طاولة التزيين.', 'Miroir de table rond orientable avec finition dorée brillante et socle circulaire lourd pour une stabilité optimale sur votre coiffeuse.', 3600, 10, '/assets/aistudio/04-gold-tabletop-mirror_ee7f6f9d.jpg', true),
  ('candle-holders', 'pair-gold-metal-candle-holders', 'طقم حوامل شموع ذهبية طويلة (قطعتان)', 'Duo de bougeoirs élancés en métal doré', 'طقم مكون من حاملي شموع بارتفاعين متدرجين بلون ذهبي دافئ وتصميم انسيابي عصري، مثالي لطاولات الطعام وزوايا الصالون.', 'Ensemble de deux bougeoirs de hauteurs graduées en métal doré brillant au design élancé, parfaits pour illuminer une table de réception ou un salon.', 3900, 9, '/assets/aistudio/05-gold-candle-holders_61d04a2b.jpg', false),
  ('vases-artificial-flowers', 'fluted-ceramic-vase-roses', 'مزهرية سيراميك بيضاء مع باقة ورود اصطناعية', 'Vase en céramique cannelée avec bouquet de roses', 'مزهرية سيراميك بيضاء بتفاصيل مضلعة ولمسة ذهبية حول العنق مع باقة ورود اصطناعية بدرجات العاجي والوردي الهادئ، جاهزة لتزيين المداخل والطاولات.', 'Vase en céramique blanche cannelée orné d’un anneau doré au col, accompagné d’un bouquet de roses artificielles ivoire et rose poudré.', 3400, 14, '/assets/aistudio/06-ceramic-vase-flowers_d5e6a7bc.jpg', false)
) as v(cat_slug, slug, name_ar, name_fr, description_ar, description_fr, price, stock_quantity, image_url, is_featured)
join public.categories c on c.slug = v.cat_slug
on conflict (slug) do nothing;

-- 4. Delivery Rates from attached DHD Livraison Express table (58 Wilayas)
insert into public.delivery_rates (wilaya_code, wilaya_name_fr, wilaya_name_ar, home_price, office_price, is_active, needs_review, review_note) values
  (1, 'Adrar', 'أدرار', 1100, 600, true, false, null),
  (2, 'Chlef', 'الشلف', 700, 450, true, false, null),
  (3, 'Laghouat', 'الأغواط', 900, 500, true, false, null),
  (4, 'Oum El Bouaghi', 'أم البواقي', 700, 400, true, false, null),
  (5, 'Batna', 'باتنة', 650, 400, true, false, null),
  (6, 'Béjaïa', 'بجاية', 650, 400, true, false, null),
  (7, 'Biskra', 'بسكرة', 800, 500, true, false, null),
  (8, 'Béchar', 'بشار', 1100, 600, true, false, null),
  (9, 'Blida', 'البليدة', 600, 400, true, false, null),
  (10, 'Bouira', 'البويرة', 650, 400, true, false, null),
  (11, 'Tamanrasset', 'تمنراست', 1400, 800, true, false, null),
  (12, 'Tébessa', 'تبسة', 800, 500, true, false, null),
  (13, 'Tlemcen', 'تلمسان', 800, 500, true, false, null),
  (14, 'Tiaret', 'تيارت', 800, 500, true, false, null),
  (15, 'Tizi Ouzou', 'تيزي وزو', 700, 450, true, false, null),
  (16, 'Alger', 'الجزائر', 500, 400, true, false, null),
  (17, 'Djelfa', 'الجلفة', 900, 500, true, false, null),
  (18, 'Jijel', 'جيجل', 650, 400, true, false, null),
  (19, 'Sétif', 'سطيف', 500, 350, true, false, null),
  (20, 'Saïda', 'سعيدة', null, null, false, true, 'غير موجودة في صورة جدول DHD المرفقة'),
  (21, 'Skikda', 'سكيكدة', 650, 400, true, false, null),
  (22, 'Sidi Bel Abbès', 'سيدي بلعباس', 800, 400, true, false, null),
  (23, 'Annaba', 'عنابة', 700, 400, true, false, null),
  (24, 'Guelma', 'قالمة', 700, 400, true, false, null),
  (25, 'Constantine', 'قسنطينة', 600, 400, true, false, null),
  (26, 'Médéa', 'المدية', 700, 400, true, false, null),
  (27, 'Mostaganem', 'مستغانم', 700, 400, true, false, null),
  (28, 'M''Sila', 'المسيلة', 700, 450, true, false, null),
  (29, 'Mascara', 'معسكر', 700, 400, true, false, null),
  (30, 'Ouargla', 'ورقلة', 950, 500, true, false, null),
  (31, 'Oran', 'وهران', 700, 400, true, true, 'سعر المكتب يبدأ بـ 400 في الصورة مع علامة جزئية على آخر صفرين'),
  (32, 'El Bayadh', 'البيض', 1000, 500, true, false, null),
  (33, 'Illizi', 'إليزي', 1300, 800, true, false, null),
  (34, 'Bordj Bou Arréridj', 'برج بوعريريج', 600, 400, true, false, null),
  (35, 'Boumerdès', 'بومرداس', 700, 400, true, false, null),
  (36, 'El Tarf', 'الطارف', 700, 450, true, false, null),
  (37, 'Tindouf', 'تندوف', 1300, 700, true, false, null),
  (38, 'Tissemsilt', 'تيسمسيلت', 800, 450, true, false, null),
  (39, 'El Oued', 'الوادي', 900, 500, true, false, null),
  (40, 'Khenchela', 'خنشلة', 700, 500, true, false, null),
  (41, 'Souk Ahras', 'سوق أهراس', 800, 500, true, false, null),
  (42, 'Tipaza', 'تيبازة', 700, 400, true, false, null),
  (43, 'Mila', 'ميلة', 600, 400, true, false, null),
  (44, 'Aïn Defla', 'عين الدفلى', 700, 400, true, false, null),
  (45, 'Naâma', 'النعامة', 1000, 550, true, false, null),
  (46, 'Aïn Témouchent', 'عين تموشنت', 800, 450, true, false, null),
  (47, 'Ghardaïa', 'غرداية', 950, 500, true, false, null),
  (48, 'Relizane', 'غليزان', 700, 400, true, false, null),
  (49, 'Timimoun', 'تيميمون', 1300, 600, true, false, null),
  (50, 'Bordj Badji Mokhtar', 'برج باجي مختار', null, null, false, true, 'غير موجودة في صورة جدول DHD المرفقة'),
  (51, 'Ouled Djellal', 'أولاد جلال', 900, 600, true, false, null),
  (52, 'Béni Abbès', 'بني عباس', 1300, null, true, true, 'التوصيل إلى المكتب يحمل علامة (—) في جدول DHD'),
  (53, 'In Salah', 'عين صالح', 1300, 800, true, false, null),
  (54, 'In Guezzam', 'عين قزام', null, null, false, true, 'غير موجودة في صورة جدول DHD المرفقة'),
  (55, 'Touggourt', 'تقرت', 900, 600, true, false, null),
  (56, 'Djanet', 'جانت', null, null, false, true, 'غير موجودة في صورة جدول DHD المرفقة'),
  (57, 'El M''Ghair', 'المغير', 900, null, true, true, 'التوصيل إلى المكتب يحمل علامة (—) في جدول DHD'),
  (58, 'El Meniaa', 'المنيعة', 1000, 600, true, false, null)
on conflict (wilaya_code) do nothing;
