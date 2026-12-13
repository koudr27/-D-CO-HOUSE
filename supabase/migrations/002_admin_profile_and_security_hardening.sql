-- Deco House Migration 002:
-- 1. Remove public customer order tracking RPC
-- 2. Verify & link existing Supabase Auth admin UUID (17111529-1717-4e55-a400-cbb5def1abe9)
-- 3. Harden profiles & RBAC triggers against role privilege escalation

-- 1. Remove customer order tracking function
drop function if exists public.track_order_public(text, text);

-- 2. Tighten handle_new_user so only the verified admin UUID+email receives admin on insert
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

-- 3. Trigger to prevent non-admin role privilege escalation on public.profiles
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

-- 4. Clean, explicit RLS policies on public.profiles
alter table public.profiles enable row level security;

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

-- 5. Verify existing Supabase Auth admin user & link profile with role = 'admin'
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
