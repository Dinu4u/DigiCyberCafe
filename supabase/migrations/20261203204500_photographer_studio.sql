create extension if not exists pgcrypto;

create table if not exists public.studio_profiles (
  unique_user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  studio_name text,
  owner_full_name text,
  whatsapp_number text,
  city text,
  email_verified boolean not null default false,
  onboarding_complete boolean not null default false,
  available_project_credits integer not null default 3 check (available_project_credits >= 0),
  failed_login_attempts integer not null default 0 check (failed_login_attempts between 0 and 3),
  is_locked boolean not null default false,
  created_at timestamptz not null default now()
);

create or replace function public.create_studio_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.studio_profiles (unique_user_id, email)
  values (new.id, lower(new.email))
  on conflict (unique_user_id) do update set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_studio on auth.users;
create trigger on_auth_user_created_studio
after insert or update of email on auth.users
for each row execute function public.create_studio_profile();

alter table public.studio_profiles enable row level security;
revoke all on public.studio_profiles from public, anon, authenticated;
grant select (email, studio_name, owner_full_name, whatsapp_number, city, email_verified, onboarding_complete, is_locked, available_project_credits)
  on public.studio_profiles to authenticated;
grant update (studio_name, owner_full_name, whatsapp_number, city)
  on public.studio_profiles to authenticated;
grant select (unique_user_id, email, email_verified, is_locked)
  on public.studio_profiles to service_role;
create policy "Photographers read own profile" on public.studio_profiles
  for select to authenticated using (auth.uid() = unique_user_id);
create policy "Photographers update own profile" on public.studio_profiles
  for update to authenticated using (auth.uid() = unique_user_id) with check (auth.uid() = unique_user_id);

create table if not exists public.studio_projects (
  id uuid primary key default gen_random_uuid(),
  unique_user_id uuid not null references public.studio_profiles(unique_user_id) on delete cascade,
  wedding_name text not null,
  client_one_name text not null,
  client_two_name text not null,
  event_date date not null,
  quota integer not null check (quota between 1 and 3000),
  expires_at timestamptz not null default (now() + interval '30 days'),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (client_one_name <> client_two_name)
);

create table if not exists public.studio_photos (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.studio_projects(id) on delete cascade,
  original_filename text not null,
  storage_path text not null,
  category text not null default 'Family' check (category in ('Family', 'Other')),
  client_one_selected boolean not null default false,
  client_two_selected boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.studio_projects enable row level security;
alter table public.studio_photos enable row level security;

create or replace function public.owns_studio_project(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.studio_projects p
    where p.id = p_project_id and p.unique_user_id = auth.uid()
  );
$$;
revoke all on function public.owns_studio_project(uuid) from public, anon;
grant execute on function public.owns_studio_project(uuid) to authenticated;

create policy "Photographers manage own projects" on public.studio_projects
  for all to authenticated using (auth.uid() = unique_user_id) with check (auth.uid() = unique_user_id);
create policy "Photographers manage project photos" on public.studio_photos
  for all to authenticated using (public.owns_studio_project(project_id))
  with check (public.owns_studio_project(project_id));

revoke all on public.studio_projects, public.studio_photos from public, anon, authenticated;
grant select (id, wedding_name, client_one_name, client_two_name, event_date, quota, expires_at, active, created_at),
  update (wedding_name, client_one_name, client_two_name, event_date, quota, expires_at, active),
  delete on public.studio_projects to authenticated;
grant select, delete on public.studio_photos to authenticated;

create or replace function public.complete_studio_onboarding(
  p_studio_name text,
  p_owner_full_name text,
  p_whatsapp_number text,
  p_city text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  if p_studio_name is null
    or p_owner_full_name is null
    or p_whatsapp_number is null
    or p_city is null
    or length(trim(p_studio_name)) not between 2 and 100
    or length(trim(p_owner_full_name)) not between 2 and 100
    or length(trim(p_city)) not between 2 and 100
    or p_whatsapp_number !~ '^\+?[1-9][0-9]{7,14}$' then
    raise exception 'invalid_profile';
  end if;
  update public.studio_profiles
  set studio_name = trim(p_studio_name),
      owner_full_name = trim(p_owner_full_name),
      whatsapp_number = trim(p_whatsapp_number),
      city = trim(p_city),
      onboarding_complete = true
  where unique_user_id = auth.uid() and email_verified and not is_locked;
  if not found then raise exception 'profile_unavailable'; end if;
end;
$$;
revoke all on function public.complete_studio_onboarding(text, text, text, text) from public, anon;
grant execute on function public.complete_studio_onboarding(text, text, text, text) to authenticated;

create or replace function public.create_studio_project(
  p_wedding_name text,
  p_client_one_name text,
  p_client_two_name text,
  p_event_date date,
  p_quota integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare project_id uuid;
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  if p_wedding_name is null
    or p_client_one_name is null
    or p_client_two_name is null
    or p_event_date is null
    or p_quota is null
    or length(trim(p_wedding_name)) not between 2 and 120
    or length(trim(p_client_one_name)) not between 1 and 80
    or length(trim(p_client_two_name)) not between 1 and 80
    or lower(trim(p_client_one_name)) = lower(trim(p_client_two_name))
    or p_quota not between 1 and 3000 then
    raise exception 'invalid_project';
  end if;
  update public.studio_profiles
  set available_project_credits = available_project_credits - 1
  where unique_user_id = auth.uid()
    and email_verified
    and onboarding_complete
    and not is_locked
    and available_project_credits > 0;
  if not found then raise exception 'project_credit_unavailable'; end if;
  insert into public.studio_projects (
    unique_user_id, wedding_name, client_one_name, client_two_name, event_date, quota
  ) values (
    auth.uid(), p_wedding_name, p_client_one_name, p_client_two_name, p_event_date, p_quota
  ) returning id into project_id;
  return project_id;
end;
$$;
revoke all on function public.create_studio_project(text, text, text, date, integer) from public, anon;
grant execute on function public.create_studio_project(text, text, text, date, integer) to authenticated;

create or replace function public.create_studio_photo(
  p_photo_id uuid,
  p_project_id uuid,
  p_original_filename text,
  p_storage_path text,
  p_category text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  if p_original_filename is null
    or length(trim(p_original_filename)) not between 1 and 240
    or p_category is null
    or p_category not in ('Family', 'Other')
    or p_storage_path is null
    or p_storage_path <> (p_project_id::text || '/' || p_photo_id::text || '.webp') then
    raise exception 'invalid_photo';
  end if;
  if not exists (
    select 1 from public.studio_projects
    where id = p_project_id and unique_user_id = auth.uid() and active
  ) then raise exception 'project_unavailable'; end if;
  if not exists (
    select 1 from storage.objects where bucket_id = 'studio-thumbnails' and name = p_storage_path
  ) then raise exception 'thumbnail_missing'; end if;
  insert into public.studio_photos (id, project_id, original_filename, storage_path, category)
  values (p_photo_id, p_project_id, p_original_filename, p_storage_path, p_category);
  return p_photo_id;
end;
$$;
revoke all on function public.create_studio_photo(uuid, uuid, text, text, text) from public, anon;
grant execute on function public.create_studio_photo(uuid, uuid, text, text, text) to authenticated;

create or replace function public.record_studio_failed_login(p_email text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare attempt_count integer;
begin
  update public.studio_profiles
  set failed_login_attempts = least(failed_login_attempts + 1, 3),
      is_locked = (failed_login_attempts + 1 >= 3)
  where email = lower(trim(p_email))
  returning failed_login_attempts into attempt_count;
  return coalesce(attempt_count, 0);
end;
$$;

create or replace function public.complete_studio_password_login(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.studio_profiles
  set failed_login_attempts = 0
  where unique_user_id = p_user_id and email_verified and not is_locked;
  return found;
end;
$$;

create or replace function public.reset_studio_lockout(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.studio_profiles
  set failed_login_attempts = 0, is_locked = false, email_verified = true
  where unique_user_id = p_user_id;
end;
$$;

create or replace function public.mark_studio_email_verified(p_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.studio_profiles set email_verified = true
  where unique_user_id = p_user_id;
$$;

revoke all on function public.record_studio_failed_login(text) from public, anon, authenticated;
revoke all on function public.complete_studio_password_login(uuid) from public, anon, authenticated;
revoke all on function public.reset_studio_lockout(uuid) from public, anon, authenticated;
revoke all on function public.mark_studio_email_verified(uuid) from public, anon, authenticated;
grant execute on function public.record_studio_failed_login(text) to service_role;
grant execute on function public.complete_studio_password_login(uuid) to service_role;
grant execute on function public.reset_studio_lockout(uuid) to service_role;
grant execute on function public.mark_studio_email_verified(uuid) to service_role;

create or replace function public.get_public_studio_project(p_project_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p.id,
    'wedding_name', p.wedding_name,
    'client_one_name', p.client_one_name,
    'client_two_name', p.client_two_name,
    'event_date', p.event_date,
    'quota', p.quota,
    'expires_at', p.expires_at,
    'active', p.active,
    'photos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', ph.id,
        'original_filename', ph.original_filename,
        'storage_path', ph.storage_path,
        'category', ph.category,
        'client_one_selected', ph.client_one_selected,
        'client_two_selected', ph.client_two_selected
      ) order by ph.created_at, ph.id)
      from public.studio_photos ph where ph.project_id = p.id
    ), '[]'::jsonb)
  )
  from public.studio_projects p
  where p.id = p_project_id and p.active and p.expires_at > now();
$$;

create or replace function public.update_public_studio_selection(
  p_project_id uuid,
  p_photo_id uuid,
  p_voter text,
  p_selected boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  project_row public.studio_projects%rowtype;
  current_count integer;
begin
  select * into project_row from public.studio_projects
  where id = p_project_id and active and expires_at > now()
  for update;
  if not found then raise exception 'project_unavailable'; end if;
  if p_voter = project_row.client_one_name then
    if p_selected then
      select count(*) into current_count from public.studio_photos
      where project_id = p_project_id and client_one_selected;
      if current_count >= project_row.quota then raise exception 'quota_reached'; end if;
    end if;
    update public.studio_photos set client_one_selected = p_selected
    where id = p_photo_id and project_id = p_project_id;
  elsif p_voter = project_row.client_two_name then
    if p_selected then
      select count(*) into current_count from public.studio_photos
      where project_id = p_project_id and client_two_selected;
      if current_count >= project_row.quota then raise exception 'quota_reached'; end if;
    end if;
    update public.studio_photos set client_two_selected = p_selected
    where id = p_photo_id and project_id = p_project_id;
  else
    raise exception 'invalid_voter';
  end if;
  if not found then raise exception 'photo_not_found'; end if;
  return jsonb_build_object(
    'client_one_count', (select count(*) from public.studio_photos where project_id = p_project_id and client_one_selected),
    'client_two_count', (select count(*) from public.studio_photos where project_id = p_project_id and client_two_selected),
    'mutual_count', (select count(*) from public.studio_photos where project_id = p_project_id and client_one_selected and client_two_selected)
  );
end;
$$;

revoke all on function public.get_public_studio_project(uuid) from public;
revoke all on function public.update_public_studio_selection(uuid, uuid, text, boolean) from public;
grant execute on function public.get_public_studio_project(uuid) to anon, authenticated;
grant execute on function public.update_public_studio_selection(uuid, uuid, text, boolean) to anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('studio-thumbnails', 'studio-thumbnails', true, 2097152, array['image/webp'])
on conflict (id) do update set public = true, file_size_limit = 2097152, allowed_mime_types = array['image/webp'];

create policy "Photographers upload own studio thumbnails" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'studio-thumbnails'
    and public.owns_studio_project((storage.foldername(name))[1]::uuid)
  );
create policy "Photographers delete own studio thumbnails" on storage.objects
  for delete to authenticated using (
    bucket_id = 'studio-thumbnails'
    and public.owns_studio_project((storage.foldername(name))[1]::uuid)
  );
