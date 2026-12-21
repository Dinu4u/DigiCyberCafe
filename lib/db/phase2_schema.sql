create extension if not exists pgcrypto;

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  unique_user_id uuid not null unique references public.studio_profiles(unique_user_id) on delete cascade,
  plan_id text check (plan_id in ('starter', 'pro', 'annual')),
  credits_balance integer not null default 0 check (credits_balance >= 0),
  status text not null default 'INACTIVE' check (status in ('ACTIVE', 'INACTIVE', 'EXPIRED')),
  expires_at timestamptz,
  consecutive_years integer not null default 0 check (consecutive_years >= 0),
  referral_code text not null unique default lower(encode(gen_random_bytes(12), 'hex')),
  first_paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  unique_user_id uuid not null references public.studio_profiles(unique_user_id) on delete cascade,
  project_name text not null check (length(trim(project_name)) between 2 and 120),
  cover_photo_url text,
  client1_name text not null check (length(trim(client1_name)) between 1 and 80),
  client2_name text not null check (length(trim(client2_name)) between 1 and 80),
  event_date date not null,
  quota_limit integer not null check (quota_limit between 1 and 3000),
  total_photos integer not null default 0 check (total_photos between 0 and 3000),
  status text not null default 'DRAFT' check (status in ('DRAFT', 'ACTIVE', 'EXPIRED')),
  manifest_hash text check (manifest_hash is null or manifest_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz,
  r2_purge_at timestamptz,
  created_at timestamptz not null default now(),
  check (lower(trim(client1_name)) <> lower(trim(client2_name))),
  check (status <> 'ACTIVE' or (manifest_hash is not null and total_photos > 0 and expires_at is not null))
);

create table if not exists public.project_uploads (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  filename text not null check (length(filename) between 1 and 255),
  storage_key text not null unique,
  expected_size integer not null check (expected_size between 1 and 102400),
  created_at timestamptz not null default now(),
  unique (project_id, filename)
);

create table if not exists public.project_selections (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  filename text not null,
  client1_liked boolean not null default false,
  client2_liked boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (project_id, filename)
);

create table if not exists public.payment_ledger (
  id uuid primary key default gen_random_uuid(),
  razorpay_order_id text not null unique,
  razorpay_payment_id text not null unique,
  unique_user_id uuid not null references public.studio_profiles(unique_user_id) on delete cascade,
  amount_inr numeric(10, 2) not null check (amount_inr > 0),
  plan_id text not null check (plan_id in ('starter', 'pro', 'annual', 'extra_project')),
  created_at timestamptz not null default now()
);

create table if not exists public.razorpay_orders (
  razorpay_order_id text primary key,
  unique_user_id uuid not null references public.studio_profiles(unique_user_id) on delete cascade,
  request_key uuid not null,
  plan_id text not null check (plan_id in ('starter', 'pro', 'annual', 'extra_project')),
  amount_paise integer not null check (amount_paise > 0),
  base_price_paise integer not null check (base_price_paise >= 0),
  platform_fee_paise integer not null check (platform_fee_paise >= 0),
  discount_percent integer not null default 0 check (discount_percent between 0 and 100),
  credits_granted integer not null check (credits_granted > 0),
  validity_days integer not null check (validity_days >= 0),
  consecutive_years integer not null default 0,
  referral_user_id uuid references public.studio_profiles(unique_user_id) on delete set null,
  referral_credits integer not null default 0 check (referral_credits >= 0),
  status text not null default 'CREATED' check (status in ('CREATED', 'CAPTURED', 'FAILED')),
  created_at timestamptz not null default now(),
  unique (unique_user_id, request_key)
);

create index if not exists projects_owner_created_idx on public.projects(unique_user_id, created_at desc);
create index if not exists projects_expiry_idx on public.projects(status, expires_at);
create index if not exists project_uploads_project_idx on public.project_uploads(project_id);
create index if not exists project_selections_project_idx on public.project_selections(project_id);
create index if not exists payment_ledger_user_idx on public.payment_ledger(unique_user_id, created_at desc);

alter table public.subscriptions enable row level security;
alter table public.projects enable row level security;
alter table public.project_uploads enable row level security;
alter table public.project_selections enable row level security;
alter table public.payment_ledger enable row level security;
alter table public.razorpay_orders enable row level security;

revoke all on public.subscriptions, public.projects, public.project_uploads,
  public.project_selections, public.payment_ledger, public.razorpay_orders
  from public, anon, authenticated;

grant select on public.subscriptions to service_role;
grant select, insert on public.razorpay_orders to service_role;

grant select (plan_id, credits_balance, status, expires_at, consecutive_years, referral_code)
  on public.subscriptions to authenticated;
grant select on public.projects, public.project_uploads, public.project_selections to authenticated;
grant select on public.payment_ledger to authenticated;

drop policy if exists "Studio owners read own subscription" on public.subscriptions;
create policy "Studio owners read own subscription" on public.subscriptions
  for select to authenticated using (auth.uid() = unique_user_id);

create or replace function public.owns_phase2_project(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.projects p
    where p.id = p_project_id and p.unique_user_id = auth.uid()
  );
$$;
revoke all on function public.owns_phase2_project(uuid) from public, anon;
grant execute on function public.owns_phase2_project(uuid) to authenticated;

drop policy if exists "Studio owners read own projects" on public.projects;
create policy "Studio owners read own projects" on public.projects
  for select to authenticated using (auth.uid() = unique_user_id);
drop policy if exists "Studio owners read own uploads" on public.project_uploads;
create policy "Studio owners read own uploads" on public.project_uploads
  for select to authenticated using (public.owns_phase2_project(project_id));
drop policy if exists "Studio owners read own selections" on public.project_selections;
create policy "Studio owners read own selections" on public.project_selections
  for select to authenticated using (public.owns_phase2_project(project_id));
drop policy if exists "Studio owners read own payment ledger" on public.payment_ledger;
create policy "Studio owners read own payment ledger" on public.payment_ledger
  for select to authenticated using (auth.uid() = unique_user_id);

create or replace function public.get_studio_subscription_summary()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when auth.uid() is null then null else (
    select jsonb_build_object(
      'plan_id', s.plan_id,
      'credits_balance', s.credits_balance,
      'status', s.status,
      'expires_at', s.expires_at,
      'referral_code', s.referral_code,
      'active', s.status = 'ACTIVE' and s.expires_at > now()
    )
    from public.subscriptions s where s.unique_user_id = auth.uid()
  ) end;
$$;
create or replace function public.get_studio_active_project_count()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.projects
  where unique_user_id = auth.uid() and status = 'ACTIVE' and expires_at > now();
$$;
revoke all on function public.get_studio_subscription_summary() from public, anon;
revoke all on function public.get_studio_active_project_count() from public, anon;
grant execute on function public.get_studio_subscription_summary() to authenticated;
grant execute on function public.get_studio_active_project_count() to authenticated;

create or replace function public.ensure_studio_subscription()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.subscriptions (unique_user_id)
  values (new.unique_user_id)
  on conflict (unique_user_id) do nothing;
  return new;
end;
$$;
drop trigger if exists create_studio_subscription_after_profile on public.studio_profiles;
create trigger create_studio_subscription_after_profile
after insert on public.studio_profiles
for each row execute function public.ensure_studio_subscription();
insert into public.subscriptions(unique_user_id)
select unique_user_id from public.studio_profiles
on conflict (unique_user_id) do nothing;

create or replace function public.create_phase2_project_draft(
  p_project_name text,
  p_client1_name text,
  p_client2_name text,
  p_event_date date,
  p_quota_limit integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare project_id uuid;
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  if p_project_name is null or p_client1_name is null or p_client2_name is null
    or p_event_date is null or p_quota_limit is null
    or length(trim(p_project_name)) not between 2 and 120
    or length(trim(p_client1_name)) not between 1 and 80
    or length(trim(p_client2_name)) not between 1 and 80
    or lower(trim(p_client1_name)) = lower(trim(p_client2_name))
    or p_quota_limit not between 1 and 3000 then
    raise exception 'invalid_project';
  end if;
  if not exists (
    select 1 from public.subscriptions s
    where s.unique_user_id = auth.uid() and s.status = 'ACTIVE'
      and s.expires_at > now()
  ) then raise exception 'subscription_inactive'; end if;
  if not exists (
    select 1 from public.subscriptions s
    where s.unique_user_id = auth.uid() and s.credits_balance > 0
  ) then raise exception 'project_quota_empty'; end if;
  insert into public.projects(unique_user_id, project_name, client1_name, client2_name, event_date, quota_limit)
  values (auth.uid(), trim(p_project_name), trim(p_client1_name), trim(p_client2_name), p_event_date, p_quota_limit)
  returning id into project_id;
  return project_id;
end;
$$;
revoke all on function public.create_phase2_project_draft(text, text, text, date, integer) from public, anon;
grant execute on function public.create_phase2_project_draft(text, text, text, date, integer) to authenticated;

create or replace function public.reserve_phase2_project_uploads(p_project_id uuid, p_files jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  file_row jsonb;
  clean_name text;
  file_size integer;
  object_key text;
  added_bytes bigint := 0;
  added_count integer := 0;
  existing_bytes bigint;
  existing_count integer;
  result jsonb := '[]'::jsonb;
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  if jsonb_typeof(p_files) <> 'array' or jsonb_array_length(p_files) < 1 or jsonb_array_length(p_files) > 3000 then
    raise exception 'invalid_upload_batch';
  end if;
  perform 1 from public.projects p
  where p.id = p_project_id and p.unique_user_id = auth.uid() and p.status = 'DRAFT'
  for update;
  if not found then raise exception 'project_not_draft'; end if;

  select count(*), coalesce(sum(u.expected_size), 0)
    into existing_count, existing_bytes
  from public.project_uploads u where u.project_id = p_project_id;

  for file_row in select value from jsonb_array_elements(p_files)
  loop
    clean_name := file_row->>'filename';
    file_size := (file_row->>'size')::integer;
    object_key := file_row->>'key';
    if clean_name is null or length(clean_name) not between 1 and 255
      or clean_name ~ '[[:cntrl:]/\\]'
      or file_size not between 1 and 102400
      or object_key is null
      or object_key !~ ('^projects/[0-9a-f]{64}/' || p_project_id::text || '/[^/]+\.webp$') then
      raise exception 'invalid_upload';
    end if;
    added_bytes := added_bytes + file_size;
    added_count := added_count + 1;
    result := result || jsonb_build_array(jsonb_build_object('filename', clean_name, 'size', file_size, 'key', object_key));
  end loop;
  if existing_count + added_count > 3000 or existing_bytes + added_bytes > 251658240 then
    raise exception 'project_upload_limit';
  end if;
  if (select count(distinct value->>'filename') from jsonb_array_elements(p_files)) <> added_count then
    raise exception 'duplicate_filename';
  end if;
  insert into public.project_uploads(project_id, filename, storage_key, expected_size)
  select p_project_id, value->>'filename', value->>'key', (value->>'size')::integer
  from jsonb_array_elements(p_files)
  on conflict (project_id, filename) do update
    set expected_size = excluded.expected_size, storage_key = excluded.storage_key
    where project_uploads.storage_key = excluded.storage_key
      and project_uploads.expected_size = excluded.expected_size;
  get diagnostics existing_count = row_count;
  if existing_count <> added_count then raise exception 'duplicate_filename'; end if;
  return result;
end;
$$;
revoke all on function public.reserve_phase2_project_uploads(uuid, jsonb) from public, anon;
grant execute on function public.reserve_phase2_project_uploads(uuid, jsonb) to authenticated;

create or replace function public.activate_phase2_project(p_project_id uuid, p_unique_user_id uuid, p_cover_photo_url text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  project_row public.projects%rowtype;
  photo_count integer;
  computed_hash text;
  credits integer;
begin
  select * into project_row from public.projects
  where id = p_project_id and unique_user_id = p_unique_user_id
  for update;
  if not found or project_row.status <> 'DRAFT' then raise exception 'project_not_draft'; end if;

  select count(*) into photo_count from public.project_uploads where project_id = p_project_id;
  if photo_count < 1 or photo_count > 3000 then raise exception 'invalid_photo_count'; end if;
  select encode(digest(string_agg(filename, E'\n' order by filename), 'sha256'), 'hex')
    into computed_hash from public.project_uploads where project_id = p_project_id;

  update public.subscriptions
  set credits_balance = credits_balance - 1, updated_at = now()
  where unique_user_id = p_unique_user_id
    and status = 'ACTIVE' and expires_at > now() and credits_balance >= 1
  returning credits_balance into credits;
  if not found then raise exception 'project_quota_empty'; end if;

  insert into public.project_selections(project_id, filename)
  select p_project_id, filename from public.project_uploads where project_id = p_project_id;

  update public.projects
  set total_photos = photo_count,
      cover_photo_url = p_cover_photo_url,
      manifest_hash = computed_hash,
      status = 'ACTIVE',
      expires_at = now() + interval '45 days',
      r2_purge_at = now() + interval '60 days'
  where id = p_project_id;
  return jsonb_build_object(
    'id', p_project_id, 'manifest_hash', computed_hash,
    'expires_at', now() + interval '45 days', 'r2_purge_at', now() + interval '60 days',
    'credits_balance', credits
  );
end;
$$;
revoke all on function public.activate_phase2_project(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.activate_phase2_project(uuid, uuid, text) to service_role;

create or replace function public.reactivate_phase2_project(p_project_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare new_expiry timestamptz;
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  update public.projects
  set status = 'ACTIVE', expires_at = now() + interval '7 days'
  where id = p_project_id and unique_user_id = auth.uid()
    and (status = 'EXPIRED' or (status = 'ACTIVE' and expires_at <= now()))
    and r2_purge_at > now() + interval '7 days' and manifest_hash is not null
  returning expires_at into new_expiry;
  if not found then raise exception 'project_cannot_reactivate'; end if;
  return new_expiry;
end;
$$;
revoke all on function public.reactivate_phase2_project(uuid) from public, anon;
grant execute on function public.reactivate_phase2_project(uuid) to authenticated;

create or replace function public.mark_phase2_project_deleted(p_project_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.projects
  set status = 'EXPIRED', r2_purge_at = now()
  where id = p_project_id and unique_user_id = auth.uid() and status in ('ACTIVE', 'DRAFT', 'EXPIRED');
  if not found then raise exception 'project_not_found'; end if;
end;
$$;
revoke all on function public.mark_phase2_project_deleted(uuid) from public, anon;
grant execute on function public.mark_phase2_project_deleted(uuid) to authenticated;

create or replace function public.get_public_phase2_project(p_project_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p.id,
    'project_name', p.project_name,
    'client1_name', p.client1_name,
    'client2_name', p.client2_name,
    'event_date', p.event_date,
    'quota_limit', p.quota_limit,
    'total_photos', p.total_photos,
    'status', p.status,
    'expires_at', p.expires_at,
    'expired', p.status <> 'ACTIVE' or p.expires_at <= now(),
    'r2_purge_at', p.r2_purge_at,
    'studio_whatsapp', sp.whatsapp_number,
    'studio_name', sp.studio_name,
    'photos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'filename', s.filename,
        'client1_liked', s.client1_liked,
        'client2_liked', s.client2_liked,
        'storage_key', u.storage_key
      ) order by s.filename)
      from public.project_selections s
      join public.project_uploads u on u.project_id = s.project_id and u.filename = s.filename
      where s.project_id = p.id
    ), '[]'::jsonb)
  )
  from public.projects p
  join public.studio_profiles sp on sp.unique_user_id = p.unique_user_id
  where p.id = p_project_id and p.status in ('ACTIVE', 'EXPIRED');
$$;

create or replace function public.update_public_phase2_selection(
  p_project_id uuid,
  p_filename text,
  p_voter text,
  p_liked boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  project_row public.projects%rowtype;
  liked_count integer;
begin
  select * into project_row from public.projects
  where id = p_project_id and status = 'ACTIVE' and expires_at > now()
  for update;
  if not found then raise exception 'selection_expired'; end if;

  if p_voter = project_row.client1_name then
    if p_liked then
      select count(*) into liked_count from public.project_selections
      where project_id = p_project_id and client1_liked;
      if liked_count >= project_row.quota_limit then raise exception 'quota_reached'; end if;
    end if;
    update public.project_selections set client1_liked = p_liked, updated_at = now()
    where project_id = p_project_id and filename = p_filename;
  elsif p_voter = project_row.client2_name then
    if p_liked then
      select count(*) into liked_count from public.project_selections
      where project_id = p_project_id and client2_liked;
      if liked_count >= project_row.quota_limit then raise exception 'quota_reached'; end if;
    end if;
    update public.project_selections set client2_liked = p_liked, updated_at = now()
    where project_id = p_project_id and filename = p_filename;
  else
    raise exception 'invalid_voter';
  end if;
  if not found then raise exception 'photo_not_found'; end if;
  return jsonb_build_object(
    'client1_count', (select count(*) from public.project_selections where project_id = p_project_id and client1_liked),
    'client2_count', (select count(*) from public.project_selections where project_id = p_project_id and client2_liked),
    'mutual_count', (select count(*) from public.project_selections where project_id = p_project_id and client1_liked and client2_liked)
  );
end;
$$;

create or replace function public.get_public_phase2_photo(p_project_id uuid, p_filename text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select u.storage_key
  from public.projects p
  join public.project_uploads u on u.project_id = p.id
  where p.id = p_project_id and p.status = 'ACTIVE' and p.expires_at > now()
    and u.filename = p_filename;
$$;

revoke all on function public.get_public_phase2_project(uuid) from public, anon, authenticated;
revoke all on function public.update_public_phase2_selection(uuid, text, text, boolean) from public, anon, authenticated;
revoke all on function public.get_public_phase2_photo(uuid, text) from public, anon, authenticated;
grant execute on function public.get_public_phase2_project(uuid) to service_role;
grant execute on function public.update_public_phase2_selection(uuid, text, text, boolean) to service_role;
grant execute on function public.get_public_phase2_photo(uuid, text) to service_role;

create or replace function public.apply_razorpay_capture(
  p_order_id text,
  p_payment_id text,
  p_amount_paise integer,
  p_currency text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  payment_order public.razorpay_orders%rowtype;
  subscriber public.subscriptions%rowtype;
  first_purchase boolean;
begin
  select * into payment_order from public.razorpay_orders
  where razorpay_order_id = p_order_id
  for update;
  if not found then raise exception 'order_not_found'; end if;
  if payment_order.status = 'CAPTURED' then return false; end if;
  if p_amount_paise <> payment_order.amount_paise or p_currency <> 'INR' or p_payment_id is null then
    raise exception 'payment_amount_mismatch';
  end if;

  insert into public.payment_ledger(
    razorpay_order_id, razorpay_payment_id, unique_user_id, amount_inr, plan_id
  ) values (
    p_order_id, p_payment_id, payment_order.unique_user_id, p_amount_paise::numeric / 100, payment_order.plan_id
  );

  if payment_order.plan_id = 'extra_project' then
    update public.subscriptions
    set credits_balance = credits_balance + payment_order.credits_granted,
        updated_at = now()
    where unique_user_id = payment_order.unique_user_id
      and status = 'ACTIVE' and expires_at > now();
    if not found then raise exception 'addon_subscription_invalid'; end if;
  else
    select * into subscriber from public.subscriptions
    where unique_user_id = payment_order.unique_user_id
    for update;
    if not found then raise exception 'subscription_not_found'; end if;
    first_purchase := subscriber.first_paid_at is null;
    update public.subscriptions s
    set plan_id = payment_order.plan_id,
        credits_balance = s.credits_balance + payment_order.credits_granted,
        status = 'ACTIVE',
        expires_at = greatest(coalesce(s.expires_at, now()), now())
          + make_interval(days => payment_order.validity_days),
        consecutive_years = case when payment_order.plan_id = 'annual' then payment_order.consecutive_years else 0 end,
        first_paid_at = coalesce(s.first_paid_at, now()),
        updated_at = now()
    where s.unique_user_id = payment_order.unique_user_id;
    if not found then raise exception 'subscription_not_found'; end if;

    if first_purchase and payment_order.referral_user_id is not null and payment_order.referral_credits > 0 then
      update public.subscriptions
      set credits_balance = credits_balance + payment_order.referral_credits,
          updated_at = now()
      where unique_user_id = payment_order.referral_user_id;
    end if;
  end if;

  update public.razorpay_orders set status = 'CAPTURED' where razorpay_order_id = p_order_id;
  return true;
end;
$$;
revoke all on function public.apply_razorpay_capture(text, text, integer, text) from public, anon, authenticated;
grant execute on function public.apply_razorpay_capture(text, text, integer, text) to service_role;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'project_selections'
  ) then
    alter publication supabase_realtime add table public.project_selections;
  end if;
end;
$$;

