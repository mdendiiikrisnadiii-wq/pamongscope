-- =============================================================================
-- PAMONGSCOPE — 0400 SK accreditation database
-- Official document as data source, AI as analysis engine, human verification
-- as quality control.
-- =============================================================================

create sequence public.accreditation_document_seq;

create or replace function public.next_document_number()
returns text
language sql
volatile
set search_path = ''
as $$
  select 'SKD-' || to_char(now() at time zone 'Asia/Jakarta', 'YYYY') || '-' ||
         lpad(nextval('public.accreditation_document_seq')::text, 5, '0');
$$;

-- ---------------------------------------------------------------------------
-- accreditation_documents: one row per uploaded SK file
-- ---------------------------------------------------------------------------
create table public.accreditation_documents (
  id uuid primary key default gen_random_uuid(),
  internal_number text not null unique default public.next_document_number(),
  title text,
  decree_number text,
  decree_date date,
  issuing_authority text,
  legal_basis text,
  decree_subject text,
  period_label text,
  document_type public.document_type not null default 'initial',
  related_document_id uuid references public.accreditation_documents (id) on delete set null,
  relation_type text check (relation_type in ('amends', 'supersedes', 'corrects', 'supplements')),
  storage_path text not null unique,
  file_name text not null,
  file_size bigint not null check (file_size > 0),
  mime_type text not null check (mime_type = 'application/pdf'),
  sha256 text check (sha256 is null or sha256 ~ '^[0-9a-f]{64}$'),
  page_count int check (page_count is null or page_count >= 0),
  scanned_page_count int not null default 0,
  status public.document_status not null default 'uploaded',
  notes text,
  rejected_reason text,
  publish_report jsonb,
  uploaded_by uuid references public.profiles (id) on delete set null,
  uploaded_at timestamptz not null default now(),
  published_by uuid references public.profiles (id) on delete set null,
  published_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint accreditation_documents_relation_pair check ((related_document_id is null) = (relation_type is null)),
  constraint accreditation_documents_no_self_relation check (related_document_id is null or related_document_id <> id)
);

create index accreditation_documents_status_idx on public.accreditation_documents (status, uploaded_at desc);
create index accreditation_documents_decree_idx on public.accreditation_documents (decree_number);
create index accreditation_documents_sha_idx on public.accreditation_documents (sha256);

create trigger accreditation_documents_updated_at
  before update on public.accreditation_documents
  for each row execute function public.set_updated_at();

alter table public.journal_sources
  add constraint journal_sources_document_fk
  foreign key (accreditation_document_id) references public.accreditation_documents (id) on delete set null;

-- ---------------------------------------------------------------------------
-- accreditation_document_pages: per-page extracted text (evidence for review)
-- ---------------------------------------------------------------------------
create table public.accreditation_document_pages (
  document_id uuid not null references public.accreditation_documents (id) on delete cascade,
  page_number int not null check (page_number >= 1),
  text_content text not null default '',
  char_count int not null default 0,
  needs_ocr boolean not null default false,
  extraction_method text not null default 'text' check (extraction_method in ('text', 'vision')),
  created_at timestamptz not null default now(),
  primary key (document_id, page_number)
);

-- ---------------------------------------------------------------------------
-- accreditation_extraction_jobs: resumable AI processing runs
-- ---------------------------------------------------------------------------
create table public.accreditation_extraction_jobs (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.accreditation_documents (id) on delete cascade,
  status public.extraction_job_status not null default 'queued',
  method text check (method in ('text', 'vision', 'mixed')),
  ai_provider text,
  ai_model text,
  pages_total int not null default 0,
  chunk_plan jsonb not null default '[]'::jsonb,
  chunks_total int not null default 0,
  chunks_done int not null default 0,
  journals_detected int not null default 0,
  document_meta jsonb,
  warnings text[] not null default '{}',
  error_message text,
  input_tokens int not null default 0,
  output_tokens int not null default 0,
  is_demo boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  updated_at timestamptz not null default now()
);

create index accreditation_extraction_jobs_document_idx on public.accreditation_extraction_jobs (document_id, created_at desc);
create unique index accreditation_extraction_jobs_one_running on public.accreditation_extraction_jobs (document_id)
  where status in ('queued', 'extracting_text', 'analyzing');

create trigger accreditation_extraction_jobs_updated_at
  before update on public.accreditation_extraction_jobs
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- accreditation_extraction_records: one row per journal detected by AI.
-- Nothing here is visible to users until an operator approves and applies it.
-- ---------------------------------------------------------------------------
create table public.accreditation_extraction_records (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.accreditation_extraction_jobs (id) on delete cascade,
  document_id uuid not null references public.accreditation_documents (id) on delete cascade,
  chunk_index int not null default 0,
  row_number text,
  journal_name text,
  print_issn text,
  online_issn text,
  publisher text,
  rank smallint check (rank is null or rank between 1 and 6),
  volume text,
  issue text,
  start_year smallint check (start_year is null or start_year between 1990 and 2100),
  end_volume text,
  end_issue text,
  end_year smallint check (end_year is null or end_year between 1990 and 2100),
  effective_start date,
  effective_end date,
  accreditation_type text check (accreditation_type in ('baru', 'ulang', 'naik', 'turun', 'tetap', 'lainnya')),
  accreditation_note text,
  source_page int check (source_page is null or source_page >= 1),
  evidence_text text,
  confidence numeric(4, 3) check (confidence is null or confidence between 0 and 1),
  field_confidence jsonb,
  flags text[] not null default '{}',
  -- Issues reported by the AI itself (uncertain fields, row cut at a chunk boundary);
  -- refresh_extraction_flags() keeps these and adds the database-derived flags.
  ai_flags text[] not null default '{}',
  matched_journal_id uuid references public.journals (id) on delete set null,
  match_method text check (match_method in ('print_issn', 'online_issn', 'manual')),
  comparison jsonb,
  name_resolution text not null default 'keep_existing' check (name_resolution in ('keep_existing', 'use_document')),
  supersede_previous boolean not null default false,
  review_status public.record_review_status not null default 'pending',
  reviewer_note text,
  is_edited boolean not null default false,
  original_values jsonb,
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  applied_at timestamptz,
  applied_journal_id uuid references public.journals (id) on delete set null,
  applied_accreditation_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index extraction_records_document_idx on public.accreditation_extraction_records (document_id, review_status);
create index extraction_records_job_idx on public.accreditation_extraction_records (job_id);
create index extraction_records_print_issn_idx on public.accreditation_extraction_records (print_issn);
create index extraction_records_online_issn_idx on public.accreditation_extraction_records (online_issn);

create or replace function public.extraction_records_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.print_issn := coalesce(public.normalize_issn(new.print_issn), nullif(btrim(new.print_issn), ''));
  new.online_issn := coalesce(public.normalize_issn(new.online_issn), nullif(btrim(new.online_issn), ''));
  new.journal_name := nullif(btrim(regexp_replace(coalesce(new.journal_name, ''), '\s+', ' ', 'g')), '');
  -- Derive the effective period from the accreditation years when dates are absent.
  -- On edit, a changed year re-derives a date that was not edited explicitly.
  if tg_op = 'UPDATE' then
    if new.start_year is distinct from old.start_year and new.effective_start is not distinct from old.effective_start then
      new.effective_start := null;
    end if;
    if new.end_year is distinct from old.end_year and new.effective_end is not distinct from old.effective_end then
      new.effective_end := null;
    end if;
  end if;
  if new.effective_start is null and new.start_year is not null then
    new.effective_start := make_date(new.start_year, 1, 1);
  end if;
  if new.effective_end is null and new.end_year is not null then
    new.effective_end := make_date(new.end_year, 12, 31);
  end if;
  return new;
end;
$$;

create trigger extraction_records_before_write
  before insert or update on public.accreditation_extraction_records
  for each row execute function public.extraction_records_before_write();

create trigger extraction_records_updated_at
  before update on public.accreditation_extraction_records
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- journal_accreditations: verified accreditation history (never deleted)
-- ---------------------------------------------------------------------------
create table public.journal_accreditations (
  id uuid primary key default gen_random_uuid(),
  journal_id uuid not null references public.journals (id) on delete restrict,
  accreditation_document_id uuid not null references public.accreditation_documents (id) on delete restrict,
  rank smallint not null check (rank between 1 and 6),
  decree_number text,
  decree_date date,
  volume text,
  issue text,
  end_volume text,
  end_issue text,
  start_year smallint,
  end_year smallint,
  effective_start date,
  effective_end date,
  accreditation_type text,
  accreditation_status public.accreditation_status not null default 'valid',
  verification_status public.verification_status not null default 'unverified',
  source_page int,
  extraction_record_id uuid references public.accreditation_extraction_records (id) on delete set null,
  superseded_by uuid references public.journal_accreditations (id) on delete set null,
  notes text,
  verified_by uuid references public.profiles (id) on delete set null,
  verified_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint journal_accreditations_period check (
    effective_start is null or effective_end is null or effective_end >= effective_start
  ),
  constraint journal_accreditations_unique_per_document unique (journal_id, accreditation_document_id)
);

alter table public.accreditation_extraction_records
  add constraint extraction_records_applied_accreditation_fk
  foreign key (applied_accreditation_id) references public.journal_accreditations (id) on delete set null;

create index journal_accreditations_journal_idx on public.journal_accreditations (journal_id, effective_end desc);
create index journal_accreditations_rank_idx on public.journal_accreditations (rank);
create index journal_accreditations_document_idx on public.journal_accreditations (accreditation_document_id);
create index journal_accreditations_state_idx on public.journal_accreditations (verification_status, accreditation_status);

create or replace function public.journal_accreditations_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.effective_start is null and new.start_year is not null then
    new.effective_start := make_date(new.start_year, 1, 1);
  end if;
  if new.effective_end is null and new.end_year is not null then
    new.effective_end := make_date(new.end_year, 12, 31);
  end if;
  if new.verification_status = 'verified' and (tg_op = 'INSERT' or old.verification_status <> 'verified') then
    new.verified_at := coalesce(new.verified_at, now());
    new.verified_by := coalesce(new.verified_by, auth.uid());
  elsif new.verification_status <> 'verified' then
    new.verified_at := null;
    new.verified_by := null;
  end if;
  return new;
end;
$$;

create trigger journal_accreditations_before_write
  before insert or update on public.journal_accreditations
  for each row execute function public.journal_accreditations_before_write();

create trigger journal_accreditations_updated_at
  before update on public.journal_accreditations
  for each row execute function public.set_updated_at();

-- History is preserved: block deletes for everyone except maintenance contexts.
create or replace function public.prevent_history_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not public.is_privileged_context() then
    raise exception 'Riwayat % tidak boleh dihapus. Ubah statusnya bila perlu.', tg_table_name
      using errcode = '42501';
  end if;
  return old;
end;
$$;

create trigger journal_accreditations_no_delete
  before delete on public.journal_accreditations
  for each row execute function public.prevent_history_delete();
create trigger accreditation_documents_no_delete
  before delete on public.accreditation_documents
  for each row execute function public.prevent_history_delete();

-- ---------------------------------------------------------------------------
-- accreditation_document_journals: which journals each SK lists
-- ---------------------------------------------------------------------------
create table public.accreditation_document_journals (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.accreditation_documents (id) on delete restrict,
  journal_id uuid not null references public.journals (id) on delete restrict,
  extraction_record_id uuid references public.accreditation_extraction_records (id) on delete set null,
  listed_name text,
  listed_rank smallint check (listed_rank is null or listed_rank between 1 and 6),
  source_page int,
  created_at timestamptz not null default now(),
  unique (document_id, journal_id)
);

create index accreditation_document_journals_journal_idx on public.accreditation_document_journals (journal_id);

-- Audit triggers
create trigger audit_accreditation_documents after insert or update on public.accreditation_documents
  for each row execute function public.audit_row_change();
create trigger audit_extraction_records after update on public.accreditation_extraction_records
  for each row execute function public.audit_row_change();
create trigger audit_journal_accreditations after insert or update or delete on public.journal_accreditations
  for each row execute function public.audit_row_change();
create trigger audit_extraction_jobs after insert on public.accreditation_extraction_jobs
  for each row execute function public.audit_row_change();

-- ---------------------------------------------------------------------------
-- Current accreditation state per journal.
--   accredited   : exactly one verified, valid rank covers today
--   conflict     : several verified, valid records with different ranks cover today
--   period_ended : verified records exist but none covers today (NOT "lost accreditation")
--   unverified   : only unverified records exist
--   none         : no accreditation records
-- ---------------------------------------------------------------------------
create or replace view public.journal_current_accreditation
with (security_invoker = true) as
with verified as (
  select ja.*, d.decree_number as doc_decree_number, d.decree_date as doc_decree_date, d.internal_number
  from public.journal_accreditations ja
  join public.accreditation_documents d on d.id = ja.accreditation_document_id
  where ja.verification_status = 'verified'
    and ja.accreditation_status = 'valid'
    and d.status = 'published'
),
covering as (
  select * from verified
  where effective_end is not null
    and effective_end >= current_date
    and (effective_start is null or effective_start <= current_date)
),
variants as (
  select journal_id, count(distinct rank) as rank_variants
  from covering group by journal_id
),
best_cover as (
  select distinct on (journal_id) *
  from covering
  order by journal_id, coalesce(decree_date, doc_decree_date) desc nulls last, effective_start desc nulls last
),
latest_verified as (
  select distinct on (journal_id) *
  from verified
  order by journal_id, effective_end desc nulls last, coalesce(decree_date, doc_decree_date) desc nulls last
),
pending as (
  select journal_id, count(*) as pending_count
  from public.journal_accreditations
  where verification_status = 'unverified' or accreditation_status = 'under_review'
  group by journal_id
)
select
  j.id as journal_id,
  case
    when coalesce(v.rank_variants, 0) > 1 then 'conflict'
    when bc.id is not null then 'accredited'
    when lv.id is not null then 'period_ended'
    when p.journal_id is not null then 'unverified'
    else 'none'
  end as state,
  case when coalesce(v.rank_variants, 0) > 1 then null else coalesce(bc.rank, lv.rank) end as rank,
  coalesce(bc.id, lv.id) as accreditation_id,
  coalesce(bc.accreditation_document_id, lv.accreditation_document_id) as document_id,
  coalesce(bc.decree_number, bc.doc_decree_number, lv.decree_number, lv.doc_decree_number) as decree_number,
  coalesce(bc.decree_date, bc.doc_decree_date, lv.decree_date, lv.doc_decree_date) as decree_date,
  coalesce(bc.effective_start, lv.effective_start) as effective_start,
  coalesce(bc.effective_end, lv.effective_end) as effective_end,
  coalesce(bc.volume, lv.volume) as volume,
  coalesce(bc.issue, lv.issue) as issue,
  coalesce(bc.end_volume, lv.end_volume) as end_volume,
  coalesce(bc.end_issue, lv.end_issue) as end_issue,
  coalesce(bc.verified_at, lv.verified_at) as verified_at,
  coalesce(p.pending_count, 0) as pending_count
from public.journals j
left join variants v on v.journal_id = j.id
left join best_cover bc on bc.journal_id = j.id
left join latest_verified lv on lv.journal_id = j.id
left join pending p on p.journal_id = j.id;
