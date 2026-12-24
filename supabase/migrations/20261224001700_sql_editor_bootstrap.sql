-- First-administrator bootstrap from the Supabase SQL Editor.
--
-- For deployments where nobody runs `npm run bootstrap:admin` from a trusted
-- machine. Only the database owner can call it (the SQL Editor of the project
-- runs as `postgres`): EXECUTE is revoked from every API role, so it cannot be
-- reached through PostgREST, not even with the secret (service-role) key.
--
-- It only promotes an account that already registered through the app, so the
-- password is chosen by its owner and never passes through SQL. Usage, in the
-- SQL Editor:
--
--   select public.bootstrap_first_admin('admin@kampus.ac.id');
--
-- It refuses when an active administrator exists, unless p_force is true.

create or replace function public.bootstrap_first_admin(p_email text, p_force boolean default false)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_id uuid;
  v_admins int;
begin
  if v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    raise exception 'Alamat email tidak valid: %', p_email using errcode = '22023';
  end if;

  select count(*) into v_admins from public.profiles where role = 'admin' and status = 'active';
  if v_admins > 0 and not coalesce(p_force, false) then
    raise exception 'Sudah ada % administrator aktif. Tambah administrator lain melalui User Management.', v_admins
      using errcode = '42501';
  end if;

  select id into v_id from public.profiles where lower(email) = v_email;
  if v_id is null then
    raise exception 'Akun % belum terdaftar. Daftar dulu lewat halaman /register aplikasi, lalu jalankan ulang.', v_email
      using errcode = 'P0002';
  end if;

  update public.profiles
     set role = 'admin', status = 'active', status_reason = 'Bootstrap administrator pertama (SQL Editor)'
   where id = v_id;

  insert into public.audit_logs (actor_id, action, table_name, record_id, context)
  values (null, 'bootstrap_admin', 'profiles', v_id::text,
          jsonb_build_object('email', v_email, 'via', 'sql_editor', 'forced', coalesce(p_force, false)));

  return format('Administrator siap: %s. Masuk ke aplikasi dengan akun ini.', v_email);
end;
$$;

revoke all on function public.bootstrap_first_admin(text, boolean) from public, anon, authenticated, service_role;

comment on function public.bootstrap_first_admin(text, boolean) is
  'SQL Editor only: promote an already-registered account to the first administrator. Not callable through the API.';
