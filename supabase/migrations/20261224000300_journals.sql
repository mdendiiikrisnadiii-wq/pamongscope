-- =============================================================================
-- PAMONGSCOPE — 0300 Journal database
-- =============================================================================

-- ---------------------------------------------------------------------------
-- journals: identity of a journal. ISSN (normalised) is the primary identifier;
-- the name is NOT a unique key because journals can be renamed.
-- ---------------------------------------------------------------------------
create table public.journals (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 400),
  name_normalized text generated always as (public.normalize_journal_name(name)) stored,
  former_names text[] not null default '{}',
  print_issn text check (print_issn is null or print_issn ~ '^[0-9]{4}-[0-9]{3}[0-9X]$'),
  online_issn text check (online_issn is null or online_issn ~ '^[0-9]{4}-[0-9]{3}[0-9X]$'),
  publisher text check (char_length(publisher) <= 400),
  institution text check (char_length(institution) <= 400),
  description text,
  status public.journal_status not null default 'active',
  deactivated_at timestamptz,
  deactivation_reason text,
  merged_into uuid references public.journals (id),
  search_document tsvector,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint journals_distinct_issn check (print_issn is null or online_issn is null or print_issn <> online_issn),
  constraint journals_merge_consistency check ((status = 'merged') = (merged_into is not null))
);

-- ISSN uniqueness after normalisation (merged records keep their history but release the ISSN).
create unique index journals_print_issn_uq on public.journals (print_issn)
  where print_issn is not null and status <> 'merged';
create unique index journals_online_issn_uq on public.journals (online_issn)
  where online_issn is not null and status <> 'merged';
create index journals_name_trgm_idx on public.journals using gin (name_normalized extensions.gin_trgm_ops);
create index journals_name_idx on public.journals (name);
create index journals_publisher_idx on public.journals (publisher);
create index journals_status_idx on public.journals (status);
create index journals_search_idx on public.journals using gin (search_document);

-- Normalise ISSNs on write and prevent print/online cross-collisions between journals.
create or replace function public.journals_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.name := btrim(regexp_replace(new.name, '\s+', ' ', 'g'));
  new.print_issn := public.normalize_issn(new.print_issn);
  new.online_issn := public.normalize_issn(new.online_issn);

  if new.status <> 'merged' then
    if new.print_issn is not null and exists (
      select 1 from public.journals j
      where j.id <> new.id and j.status <> 'merged' and j.online_issn = new.print_issn
    ) then
      raise exception 'ISSN % sudah terdaftar sebagai e-ISSN jurnal lain.', new.print_issn
        using errcode = '23505';
    end if;
    if new.online_issn is not null and exists (
      select 1 from public.journals j
      where j.id <> new.id and j.status <> 'merged' and j.print_issn = new.online_issn
    ) then
      raise exception 'ISSN % sudah terdaftar sebagai p-ISSN jurnal lain.', new.online_issn
        using errcode = '23505';
    end if;
  end if;

  if new.status = 'inactive' and (tg_op = 'INSERT' or old.status <> 'inactive') then
    new.deactivated_at := now();
  elsif new.status = 'active' then
    new.deactivated_at := null;
    new.deactivation_reason := null;
  end if;
  return new;
end;
$$;

create trigger journals_before_write
  before insert or update on public.journals
  for each row execute function public.journals_before_write();

create trigger journals_updated_at
  before update on public.journals
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- journal_metadata (1:1): publication details used by explorer & matcher
-- ---------------------------------------------------------------------------
create table public.journal_metadata (
  journal_id uuid primary key references public.journals (id) on delete cascade,
  website_url text check (website_url is null or website_url ~* '^https?://'),
  submission_url text check (submission_url is null or submission_url ~* '^https?://'),
  author_guidelines_url text check (author_guidelines_url is null or author_guidelines_url ~* '^https?://'),
  template_url text check (template_url is null or template_url ~* '^https?://'),
  logo_url text check (logo_url is null or logo_url ~* '^https?://'),
  editorial_email text,
  apc_status public.apc_status not null default 'unknown',
  apc_amount numeric(14, 2) check (apc_amount is null or apc_amount >= 0),
  apc_currency text not null default 'IDR' check (apc_currency ~ '^[A-Z]{3}$'),
  apc_notes text,
  publication_frequency text,
  issues_per_year smallint check (issues_per_year is null or issues_per_year between 1 and 52),
  languages text[] not null default '{}',
  indexing text[] not null default '{}',
  article_types text[] not null default '{}',
  subject_areas text[] not null default '{}',
  keywords text[] not null default '{}',
  first_published_year smallint check (first_published_year is null or first_published_year between 1800 and 2200),
  metadata_verified boolean not null default false,
  metadata_verified_at timestamptz,
  metadata_verified_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint journal_metadata_indexing_values check (
    indexing <@ array['sinta', 'scopus', 'wos', 'doaj', 'garuda', 'google_scholar', 'crossref', 'other']::text[]
  ),
  constraint journal_metadata_apc_consistency check (
    apc_status <> 'free' or coalesce(apc_amount, 0) = 0
  )
);

create index journal_metadata_indexing_idx on public.journal_metadata using gin (indexing);
create index journal_metadata_apc_idx on public.journal_metadata (apc_status, apc_amount);
create index journal_metadata_languages_idx on public.journal_metadata using gin (languages);

create trigger journal_metadata_updated_at
  before update on public.journal_metadata
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- journal_sources: provenance of metadata (many per journal)
-- ---------------------------------------------------------------------------
create table public.journal_sources (
  id uuid primary key default gen_random_uuid(),
  journal_id uuid not null references public.journals (id) on delete cascade,
  source_type text not null check (source_type in (
    'official_website', 'sinta', 'garuda', 'doaj', 'scopus', 'crossref',
    'issn_portal', 'sk_document', 'manual', 'other'
  )),
  url text check (url is null or url ~* '^https?://'),
  title text,
  accreditation_document_id uuid,  -- FK added after accreditation tables exist
  accessed_at date,
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index journal_sources_journal_idx on public.journal_sources (journal_id);

-- ---------------------------------------------------------------------------
-- journal_scopes: Focus & Scope history; exactly one current version per journal
-- ---------------------------------------------------------------------------
create table public.journal_scopes (
  id uuid primary key default gen_random_uuid(),
  journal_id uuid not null references public.journals (id) on delete cascade,
  focus_scope text not null check (char_length(btrim(focus_scope)) >= 20),
  language text,
  source_url text check (source_url is null or source_url ~* '^https?://'),
  source_id uuid references public.journal_sources (id) on delete set null,
  is_current boolean not null default true,
  verified boolean not null default false,
  verified_by uuid references public.profiles (id) on delete set null,
  verified_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index journal_scopes_one_current on public.journal_scopes (journal_id) where is_current;
create index journal_scopes_journal_idx on public.journal_scopes (journal_id, created_at desc);

-- Inserting a new current scope retires the previous current version.
create or replace function public.journal_scopes_retire_previous()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.is_current then
    update public.journal_scopes
      set is_current = false
      where journal_id = new.journal_id and is_current and id <> new.id;
  end if;
  return new;
end;
$$;

create trigger journal_scopes_retire_previous
  before insert or update of is_current on public.journal_scopes
  for each row execute function public.journal_scopes_retire_previous();

-- ---------------------------------------------------------------------------
-- journal_categories + relations
-- ---------------------------------------------------------------------------
create table public.journal_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(btrim(name)) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text,
  keywords text[] not null default '{}',
  sort_order int not null default 100,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger journal_categories_updated_at
  before update on public.journal_categories
  for each row execute function public.set_updated_at();

create table public.journal_category_relations (
  journal_id uuid not null references public.journals (id) on delete cascade,
  category_id uuid not null references public.journal_categories (id) on delete cascade,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (journal_id, category_id)
);

create index journal_category_relations_category_idx on public.journal_category_relations (category_id);

-- Discipline taxonomy (reference data, not journal data).
insert into public.journal_categories (name, slug, description, keywords, sort_order) values
  ('Administrasi Publik', 'administrasi-publik', 'Administrasi negara, manajemen publik, pelayanan publik, birokrasi.',
   array['administrasi publik','public administration','pelayanan publik','birokrasi','manajemen publik'], 10),
  ('Ilmu Pemerintahan', 'ilmu-pemerintahan', 'Tata kelola pemerintahan, pemerintahan daerah, otonomi, desentralisasi.',
   array['ilmu pemerintahan','governance','pemerintahan daerah','otonomi daerah','desentralisasi'], 20),
  ('Kebijakan Publik', 'kebijakan-publik', 'Formulasi, implementasi, dan evaluasi kebijakan publik.',
   array['kebijakan publik','public policy','implementasi kebijakan','evaluasi kebijakan'], 30),
  ('Manajemen SDM', 'manajemen-sdm', 'Manajemen sumber daya manusia aparatur dan organisasi.',
   array['sumber daya manusia','human resource','kompetensi','kinerja pegawai','asn'], 40),
  ('Hukum', 'hukum', 'Hukum tata negara, hukum administrasi negara, dan bidang hukum lain.',
   array['hukum','law','hukum administrasi','hukum tata negara','regulasi'], 50),
  ('Ekonomi', 'ekonomi', 'Ekonomi pembangunan, keuangan daerah, ekonomi publik.',
   array['ekonomi','economics','keuangan daerah','pembangunan ekonomi','fiskal'], 60),
  ('Pendidikan', 'pendidikan', 'Pendidikan, pembelajaran, dan pendidikan kedinasan.',
   array['pendidikan','education','pembelajaran','kurikulum'], 70),
  ('Teknologi Informasi', 'teknologi-informasi', 'Sistem informasi, e-government, transformasi digital.',
   array['teknologi informasi','information technology','e-government','sistem informasi','transformasi digital'], 80),
  ('Multidisiplin', 'multidisiplin', 'Jurnal dengan cakupan lintas bidang ilmu.',
   array['multidisiplin','multidisciplinary','interdisipliner'], 90);

-- ---------------------------------------------------------------------------
-- Search document maintenance
-- ---------------------------------------------------------------------------
create or replace function public.compute_journal_search_document(p_journal_id uuid)
returns tsvector
language sql
stable
set search_path = ''
as $$
  select
    setweight(to_tsvector('pg_catalog.simple', coalesce(j.name, '') || ' ' ||
              array_to_string(j.former_names, ' ') || ' ' ||
              coalesce(j.print_issn, '') || ' ' || coalesce(j.online_issn, '')), 'A')
    || setweight(public.bilingual_tsvector(
              coalesce(array_to_string(m.subject_areas, ' '), '') || ' ' ||
              coalesce(array_to_string(m.keywords, ' '), '') || ' ' ||
              coalesce((select string_agg(c.name || ' ' || array_to_string(c.keywords, ' '), ' ')
                        from public.journal_category_relations r
                        join public.journal_categories c on c.id = r.category_id
                        where r.journal_id = j.id), '')), 'B')
    || setweight(public.bilingual_tsvector(
              coalesce((select s.focus_scope from public.journal_scopes s
                        where s.journal_id = j.id and s.is_current limit 1), '') || ' ' ||
              coalesce(j.description, '')), 'C')
    || setweight(to_tsvector('pg_catalog.simple', coalesce(j.publisher, '') || ' ' || coalesce(j.institution, '')), 'D')
  from public.journals j
  left join public.journal_metadata m on m.journal_id = j.id
  where j.id = p_journal_id;
$$;

create or replace function public.refresh_journal_search_document(p_journal_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.journals
    set search_document = public.compute_journal_search_document(p_journal_id)
    where id = p_journal_id;
$$;

create or replace function public.journals_after_write_search()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform public.refresh_journal_search_document(new.id);
  return null;
end;
$$;

create trigger journals_search_refresh
  after insert or update of name, former_names, print_issn, online_issn, publisher, institution, description
  on public.journals
  for each row execute function public.journals_after_write_search();

create or replace function public.journal_child_after_write_search()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op in ('INSERT', 'UPDATE') then
    perform public.refresh_journal_search_document(new.journal_id);
  end if;
  if tg_op in ('UPDATE', 'DELETE') and (tg_op = 'DELETE' or old.journal_id <> new.journal_id) then
    perform public.refresh_journal_search_document(old.journal_id);
  end if;
  return null;
end;
$$;

create trigger journal_metadata_search_refresh
  after insert or update or delete on public.journal_metadata
  for each row execute function public.journal_child_after_write_search();
create trigger journal_scopes_search_refresh
  after insert or update or delete on public.journal_scopes
  for each row execute function public.journal_child_after_write_search();
create trigger journal_category_relations_search_refresh
  after insert or update or delete on public.journal_category_relations
  for each row execute function public.journal_child_after_write_search();

-- Audit triggers
create trigger audit_journals after insert or update or delete on public.journals
  for each row execute function public.audit_row_change();
create trigger audit_journal_metadata after insert or update or delete on public.journal_metadata
  for each row execute function public.audit_row_change();
create trigger audit_journal_scopes after insert or update or delete on public.journal_scopes
  for each row execute function public.audit_row_change();
create trigger audit_journal_sources after insert or update or delete on public.journal_sources
  for each row execute function public.audit_row_change();
create trigger audit_journal_categories after insert or update or delete on public.journal_categories
  for each row execute function public.audit_row_change();
create trigger audit_journal_category_relations after insert or delete on public.journal_category_relations
  for each row execute function public.audit_row_change();
