-- =============================================================================
-- PAMONGSCOPE — 0100 Foundation: extensions, enum types, generic helpers
-- =============================================================================

create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;

-- ---------------------------------------------------------------------------
-- Enum types
-- ---------------------------------------------------------------------------
create type public.app_role as enum ('user', 'admin');
create type public.user_type as enum ('dosen', 'praja', 'lainnya');
create type public.account_status as enum ('pending', 'active', 'suspended');

create type public.journal_status as enum ('active', 'inactive', 'merged');
create type public.apc_status as enum ('free', 'paid', 'unknown');

create type public.document_type as enum (
  'initial',      -- penetapan peringkat akreditasi
  'update',       -- pembaruan / perubahan peringkat
  'correction',   -- ralat / koreksi
  'revocation',   -- pencabutan
  'supporting'    -- dokumen pendukung
);
create type public.document_status as enum (
  'uploaded', 'processing', 'extracted', 'in_review', 'published', 'rejected', 'archived'
);
create type public.extraction_job_status as enum (
  'queued', 'extracting_text', 'analyzing', 'completed', 'failed', 'cancelled'
);
create type public.record_review_status as enum (
  'pending', 'approved', 'rejected', 'needs_correction', 'applied'
);
create type public.accreditation_status as enum (
  'valid',        -- berlaku sesuai SK
  'superseded',   -- digantikan oleh keputusan lain (ditetapkan operator)
  'revoked',      -- dicabut (ditetapkan operator)
  'under_review'  -- status belum jelas, menunggu pemeriksaan
);
create type public.verification_status as enum ('unverified', 'verified', 'rejected');
create type public.analysis_status as enum (
  'draft', 'analyzing', 'needs_more_info', 'matching', 'completed', 'failed'
);

-- ---------------------------------------------------------------------------
-- Generic helpers
-- ---------------------------------------------------------------------------

-- updated_at maintenance
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Normalise an ISSN to the canonical "NNNN-NNNC" form; null when not 8 chars.
create or replace function public.normalize_issn(p text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select case
    when p is null then null
    when length(regexp_replace(upper(p), '[^0-9X]', '', 'g')) = 8
      then substr(regexp_replace(upper(p), '[^0-9X]', '', 'g'), 1, 4) || '-' ||
           substr(regexp_replace(upper(p), '[^0-9X]', '', 'g'), 5, 4)
    else null
  end;
$$;

-- ISSN check digit validation (ISO 3297, modulus 11).
create or replace function public.issn_is_valid(p text)
returns boolean
language plpgsql
immutable
parallel safe
set search_path = ''
as $$
declare
  v text := regexp_replace(upper(coalesce(p, '')), '[^0-9X]', '', 'g');
  total int := 0;
  i int;
  check_char text;
  expected int;
begin
  if length(v) <> 8 or substr(v, 1, 7) !~ '^[0-9]{7}$' then
    return false;
  end if;
  for i in 1..7 loop
    total := total + (substr(v, i, 1))::int * (9 - i);
  end loop;
  expected := (11 - (total % 11)) % 11;
  check_char := substr(v, 8, 1);
  if expected = 10 then
    return check_char = 'X';
  end if;
  return check_char = expected::text;
end;
$$;

-- Normalised journal name for fuzzy comparison (lowercase, unaccented, no punctuation).
create or replace function public.normalize_journal_name(p text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select nullif(
    trim(regexp_replace(lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(p, ''))),
                        '[^a-z0-9]+', ' ', 'g')),
    '');
$$;

-- Bilingual (Indonesian + English) full text query builder.
-- Words are AND-ed inside one language; the language variants are OR-ed.
create or replace function public.build_search_tsquery(p_query text)
returns tsquery
language sql
immutable
parallel safe
set search_path = ''
as $$
  select case
    when p_query is null or btrim(p_query) = '' then null
    else websearch_to_tsquery('pg_catalog.simple', p_query)
      || websearch_to_tsquery('pg_catalog.indonesian', p_query)
      || websearch_to_tsquery('pg_catalog.english', p_query)
  end;
$$;

-- Bilingual tsvector for scope-like free text.
create or replace function public.bilingual_tsvector(p_text text)
returns tsvector
language sql
immutable
parallel safe
set search_path = ''
as $$
  select to_tsvector('pg_catalog.simple', coalesce(p_text, ''))
      || to_tsvector('pg_catalog.indonesian', coalesce(p_text, ''))
      || to_tsvector('pg_catalog.english', coalesce(p_text, ''));
$$;
