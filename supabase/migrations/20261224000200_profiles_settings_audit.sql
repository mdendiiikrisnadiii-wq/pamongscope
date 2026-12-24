-- =============================================================================
-- PAMONGSCOPE — 0200 Users, application settings, audit infrastructure
-- =============================================================================

-- ---------------------------------------------------------------------------
-- application_settings (key/value configuration editable by administrators)
-- ---------------------------------------------------------------------------
create table public.application_settings (
  key text primary key check (key ~ '^[a-z][a-z0-9_]*$'),
  value jsonb not null,
  description text,
  is_public boolean not null default false,  -- readable without login (e.g. registration_mode)
  updated_by uuid,
  updated_at timestamptz not null default now()
);

create trigger application_settings_updated_at
  before update on public.application_settings
  for each row execute function public.set_updated_at();

insert into public.application_settings (key, value, description, is_public) values
  ('registration_mode', '"open"',
   'Mode registrasi pengguna: "open" (langsung aktif) atau "approval" (menunggu persetujuan admin).', true),
  ('matching_weights', '{"scope":35,"topic":30,"methodology":15,"keyword":10,"subject":10}',
   'Bobot komponen skor kesesuaian AI Journal Matcher (total 100).', false),
  ('ai_rate_limit', '{"user_per_hour":20,"admin_per_hour":300}',
   'Batas jumlah permintaan AI per jam per akun.', false),
  ('upload_limits', '{"sk_max_mb":50,"article_max_mb":10}',
   'Batas ukuran unggahan (MB) untuk dokumen SK dan artikel.', false),
  ('analysis_retention_days', '365',
   'Lama penyimpanan riwayat analisis artikel (hari) sebelum dapat dibersihkan otomatis.', false),
  ('matcher_candidate_limit', '25',
   'Jumlah maksimum kandidat jurnal yang dinilai AI per analisis.', false),
  ('extraction_pages_per_chunk', '2',
   'Jumlah halaman SK yang diproses per panggilan AI (2 menjaga setiap langkah di bawah batas waktu fungsi serverless).', false);

-- Read a setting with a fallback (security definer so triggers can use it before login).
create or replace function public.get_setting(p_key text, p_default jsonb default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select value from public.application_settings where key = p_key), p_default);
$$;

-- ---------------------------------------------------------------------------
-- profiles (1:1 with auth.users)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 200),
  email text not null,
  role public.app_role not null default 'user',
  user_type public.user_type not null default 'lainnya',
  institution text check (char_length(institution) <= 200),
  unit text check (char_length(unit) <= 200),
  identity_number text check (char_length(identity_number) <= 50),
  status public.account_status not null default 'active',
  status_reason text,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index profiles_role_idx on public.profiles (role);
create index profiles_status_idx on public.profiles (status);
create index profiles_email_idx on public.profiles (lower(email));

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Authorisation helpers -------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and status = 'active'
  );
$$;

create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and status = 'active'
  );
$$;

-- True for maintenance contexts (migrations, service role, security definer bodies).
create or replace function public.is_privileged_context()
returns boolean
language sql
stable
set search_path = ''
as $$
  select current_user in ('postgres', 'supabase_admin', 'service_role');
$$;

-- New auth user -> profile. Role is ALWAYS 'user'; admin rights are never taken
-- from client-supplied metadata.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_type public.user_type := 'lainnya';
  v_mode text := coalesce(public.get_setting('registration_mode') #>> '{}', 'open');
begin
  if v_meta ->> 'user_type' in ('dosen', 'praja', 'lainnya') then
    v_type := (v_meta ->> 'user_type')::public.user_type;
  end if;

  insert into public.profiles (id, full_name, email, role, user_type, institution, status)
  values (
    new.id,
    left(coalesce(v_meta ->> 'full_name', ''), 200),
    coalesce(new.email, ''),
    'user',
    v_type,
    left(nullif(v_meta ->> 'institution', ''), 200),
    case when v_mode = 'approval' then 'pending'::public.account_status else 'active'::public.account_status end
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.handle_auth_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is distinct from old.email then
    update public.profiles set email = coalesce(new.email, '') where id = new.id;
  end if;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row execute function public.handle_auth_email_change();

-- Guard sensitive profile columns. Only active admins (or maintenance contexts)
-- may change role/status/email; the last active admin cannot be demoted.
create or replace function public.guard_profile_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.is_privileged_context() then
    null;
  elsif not public.is_admin() then
    if new.role is distinct from old.role
       or new.status is distinct from old.status
       or new.status_reason is distinct from old.status_reason
       or new.email is distinct from old.email
       or new.id is distinct from old.id then
      raise exception 'Tidak diizinkan mengubah role, status, atau email akun.'
        using errcode = '42501';
    end if;
  else
    if new.id = auth.uid() and (new.role <> 'admin' or new.status <> 'active') then
      raise exception 'Administrator tidak dapat menurunkan atau menonaktifkan akunnya sendiri.'
        using errcode = '42501';
    end if;
  end if;

  if old.role = 'admin' and old.status = 'active'
     and (new.role <> 'admin' or new.status <> 'active') then
    if (select count(*) from public.profiles where role = 'admin' and status = 'active' and id <> old.id) = 0 then
      raise exception 'Minimal harus ada satu administrator aktif.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create trigger profiles_guard
  before update on public.profiles
  for each row execute function public.guard_profile_update();

-- ---------------------------------------------------------------------------
-- audit_logs (append-only, written by triggers / security definer functions)
-- ---------------------------------------------------------------------------
create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  table_name text,
  record_id text,
  old_data jsonb,
  new_data jsonb,
  changed_fields text[],
  context jsonb,
  created_at timestamptz not null default now()
);

create index audit_logs_created_idx on public.audit_logs (created_at desc);
create index audit_logs_table_idx on public.audit_logs (table_name, created_at desc);
create index audit_logs_actor_idx on public.audit_logs (actor_id, created_at desc);
create index audit_logs_record_idx on public.audit_logs (record_id);

create or replace function public.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb;
  v_new jsonb;
  v_changed text[];
  v_id text;
begin
  -- Bulk maintenance routines (e.g. flag refresh) can switch row audit off per transaction.
  if coalesce(current_setting('pamongscope.skip_audit', true), '') = 'on' then
    return coalesce(new, old);
  end if;

  if tg_op in ('UPDATE', 'DELETE') then
    v_old := to_jsonb(old) - 'search_document';
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    v_new := to_jsonb(new) - 'search_document';
  end if;

  if tg_op = 'UPDATE' then
    select array_agg(n.key order by n.key) into v_changed
    from jsonb_each(v_new) n
    where n.value is distinct from (v_old -> n.key)
      and n.key not in ('updated_at', 'last_seen_at');
    if v_changed is null then
      return new;
    end if;
  end if;

  v_id := coalesce(v_new ->> 'id', v_old ->> 'id',
                   v_new ->> 'journal_id', v_old ->> 'journal_id',
                   v_new ->> 'key', v_old ->> 'key');

  insert into public.audit_logs (actor_id, action, table_name, record_id, old_data, new_data, changed_fields)
  values (auth.uid(), lower(tg_op), tg_table_name, v_id, v_old, v_new, v_changed);

  return coalesce(new, old);
end;
$$;

-- Explicit audit entry for business events (publish, merge, approve ...).
create or replace function public.write_audit_event(
  p_action text,
  p_table text default null,
  p_record_id text default null,
  p_context jsonb default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (public.is_admin() or public.is_privileged_context()) then
    raise exception 'Hanya administrator yang dapat menulis audit event.' using errcode = '42501';
  end if;
  insert into public.audit_logs (actor_id, action, table_name, record_id, context)
  values (auth.uid(), p_action, p_table, p_record_id, p_context);
end;
$$;

create trigger audit_profiles
  after update or delete on public.profiles
  for each row execute function public.audit_row_change();

create trigger audit_application_settings
  after insert or update or delete on public.application_settings
  for each row execute function public.audit_row_change();

-- ---------------------------------------------------------------------------
-- user_activity_logs
-- ---------------------------------------------------------------------------
create table public.user_activity_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  activity text not null check (activity in (
    'login', 'logout', 'search', 'view_journal', 'article_analysis', 'save_journal',
    'unsave_journal', 'compare', 'profile_update', 'password_change'
  )),
  details jsonb,
  created_at timestamptz not null default now()
);

create index user_activity_user_idx on public.user_activity_logs (user_id, created_at desc);
create index user_activity_created_idx on public.user_activity_logs (created_at desc);
