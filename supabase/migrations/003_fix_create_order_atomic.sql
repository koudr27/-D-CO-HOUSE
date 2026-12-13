-- Deco House Migration 003:
-- Fix "FOR UPDATE is not allowed with GROUP BY clause" in public.create_order_atomic
-- Separates JSON item quantity aggregation (GROUP BY) from single-row locking (FOR UPDATE)
-- Preserves atomic stock locking, price calculation, delivery verification, and RLS/security.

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
