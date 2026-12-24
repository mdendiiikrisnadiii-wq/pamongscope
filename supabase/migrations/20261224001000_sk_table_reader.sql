-- Annex table reader (deterministic extraction from the PDF text layer) and
-- the data it adds: the rank a decree says a journal moves from, and where each
-- extracted row came from (AI or the table reader).

alter table public.accreditation_extraction_records
  add column previous_rank smallint check (previous_rank is null or previous_rank between 1 and 6),
  add column extraction_source text not null default 'ai' check (extraction_source in ('ai', 'parser', 'manual'));

alter table public.journal_accreditations
  add column previous_rank smallint check (previous_rank is null or previous_rank between 1 and 6);

comment on column public.accreditation_extraction_records.previous_rank is
  'Rank the decree says the journal moves from (naik/turun/tetap); null for new accreditations.';
comment on column public.accreditation_extraction_records.extraction_source is
  'ai = read by the AI provider; parser = literal copy from the PDF text layer by the annex table reader.';

alter table public.accreditation_extraction_jobs drop constraint accreditation_extraction_jobs_method_check;
alter table public.accreditation_extraction_jobs
  add constraint accreditation_extraction_jobs_method_check check (method in ('text', 'vision', 'mixed', 'parser'));

alter table public.accreditation_document_pages drop constraint accreditation_document_pages_extraction_method_check;
alter table public.accreditation_document_pages
  add constraint accreditation_document_pages_extraction_method_check check (extraction_method in ('text', 'vision', 'parser'));

-- ---------------------------------------------------------------------------
-- Completing a job: shared by chunk processing and the table reader.
-- ---------------------------------------------------------------------------
create or replace function public.finalize_extraction_job(p_job_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job public.accreditation_extraction_jobs;
  v_open int;
  v_failed int;
  v_detected int;
begin
  if not (public.is_admin() or public.is_privileged_context()) then
    raise exception 'Hanya administrator.' using errcode = '42501';
  end if;
  select * into v_job from public.accreditation_extraction_jobs where id = p_job_id for update;
  if not found then
    raise exception 'Job ekstraksi tidak ditemukan.' using errcode = 'P0002';
  end if;
  if v_job.status not in ('extracting_text', 'analyzing') then
    -- Already completed, cancelled or failed: never reopen or overwrite.
    return v_job.status = 'completed';
  end if;
  select count(*) filter (where c ->> 'status' in ('pending', 'running')),
         count(*) filter (where c ->> 'status' = 'failed')
    into v_open, v_failed
  from jsonb_array_elements(coalesce(v_job.chunk_plan, '[]'::jsonb)) c;
  if v_open > 0 then
    return false;
  end if;
  select count(*) into v_detected from public.accreditation_extraction_records where job_id = p_job_id;

  update public.accreditation_extraction_jobs
    set status = 'completed', finished_at = now(), journals_detected = v_detected
    where id = p_job_id;
  update public.accreditation_documents
    set status = 'in_review'
    where id = v_job.document_id and status in ('processing', 'extracted', 'uploaded');
  perform public.refresh_extraction_flags(v_job.document_id);
  perform public.write_audit_event(
    'extraction_completed', 'accreditation_documents', v_job.document_id::text,
    jsonb_build_object('job_id', p_job_id, 'journals_detected', v_detected, 'failed_chunks', v_failed)
  );
  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- Rows read by the annex table reader, stored in batches at the start of a job.
-- ---------------------------------------------------------------------------
create or replace function public.store_parser_records(
  p_job_id uuid,
  p_records jsonb,
  p_meta jsonb default null,
  p_warnings text[] default '{}'
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job public.accreditation_extraction_jobs;
  v_rows int;
begin
  if not public.is_admin() then
    raise exception 'Hanya administrator yang dapat memproses dokumen SK.' using errcode = '42501';
  end if;
  select * into v_job from public.accreditation_extraction_jobs where id = p_job_id for update;
  if not found then
    raise exception 'Job ekstraksi tidak ditemukan.' using errcode = 'P0002';
  end if;
  if v_job.status not in ('extracting_text', 'analyzing') then
    raise exception 'Job ekstraksi sudah tidak berjalan.';
  end if;

  insert into public.accreditation_extraction_records (
    job_id, document_id, chunk_index, row_number, journal_name, print_issn, online_issn,
    publisher, rank, previous_rank, volume, issue, start_year, end_volume, end_issue, end_year,
    accreditation_type, accreditation_note, source_page, evidence_text, confidence,
    field_confidence, ai_flags, extraction_source
  )
  select
    p_job_id, v_job.document_id, r.chunk_index, r.row_number, r.journal_name, r.print_issn, r.online_issn,
    r.publisher, r.rank, r.previous_rank, r.volume, r.issue, r.start_year, r.end_volume, r.end_issue, r.end_year,
    r.accreditation_type, r.accreditation_note, r.source_page, r.evidence_text, r.confidence,
    coalesce(r.field_confidence, '{}'::jsonb), coalesce(r.ai_flags, '{}'), 'parser'
  from jsonb_to_recordset(coalesce(p_records, '[]'::jsonb)) as r(
    chunk_index int, row_number text, journal_name text, print_issn text, online_issn text, publisher text,
    rank smallint, previous_rank smallint, volume text, issue text, start_year smallint, end_volume text,
    end_issue text, end_year smallint, accreditation_type text, accreditation_note text,
    source_page int, evidence_text text, confidence numeric, field_confidence jsonb, ai_flags text[]
  );
  get diagnostics v_rows = row_count;

  update public.accreditation_extraction_jobs set
    journals_detected = (select count(*) from public.accreditation_extraction_records where job_id = p_job_id),
    document_meta = case
      when p_meta is null then document_meta
      else jsonb_strip_nulls(p_meta) || coalesce(document_meta, '{}'::jsonb)
    end,
    warnings = (select coalesce(array_agg(distinct w), '{}') from unnest(warnings || coalesce(p_warnings, '{}')) w)
  where id = p_job_id;
  return v_rows;
end;
$$;

-- ---------------------------------------------------------------------------
-- AI usage per feature for the AI Configuration page (avoids row limits).
-- ---------------------------------------------------------------------------
create or replace function public.ai_usage_summary(p_since timestamptz)
returns table (
  feature text,
  calls bigint,
  failures bigint,
  input_tokens bigint,
  output_tokens bigint,
  avg_duration_ms numeric
)
language sql
stable
security definer
set search_path = ''
as $$
  select l.feature::text,
         count(*),
         count(*) filter (where l.status <> 'success'),
         coalesce(sum(l.input_tokens), 0),
         coalesce(sum(l.output_tokens), 0),
         round(avg(l.duration_ms) filter (where l.status = 'success'))
  from public.ai_processing_logs l
  where public.is_admin() and l.created_at >= p_since
  group by l.feature;
$$;

revoke all on function public.finalize_extraction_job(uuid) from public, anon;
revoke all on function public.store_parser_records(uuid, jsonb, jsonb, text[]) from public, anon;
revoke all on function public.ai_usage_summary(timestamptz) from public, anon;
grant execute on function public.finalize_extraction_job(uuid) to authenticated;
grant execute on function public.store_parser_records(uuid, jsonb, jsonb, text[]) to authenticated;
grant execute on function public.ai_usage_summary(timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- Updated functions (previous_rank, indexed name lookup, shared job completion).
-- ---------------------------------------------------------------------------
create or replace function public.refresh_extraction_flags(p_document_id uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_flags text[];
  v_ids uuid[];
  v_match uuid;
  v_method text;
  v_journal record;
  v_current record;
  v_overlaps jsonb;
  v_name_sim real;
  v_comparison jsonb;
  v_count int := 0;
begin
  if not (public.is_admin() or public.is_privileged_context()) then
    raise exception 'Hanya administrator.' using errcode = '42501';
  end if;

  perform set_config('pamongscope.skip_audit', 'on', true);
  -- Lets the trigram GIN index answer the name-similarity lookup below.
  perform set_config('pg_trgm.similarity_threshold', '0.85', true);

  for r in
    select * from public.accreditation_extraction_records
    where document_id = p_document_id and review_status <> 'applied'
  loop
    v_flags := coalesce(r.ai_flags, '{}');
    v_match := null;
    v_method := null;
    v_overlaps := '[]'::jsonb;
    v_comparison := null;
    v_name_sim := null;

    if r.journal_name is null or char_length(r.journal_name) < 4 then
      v_flags := array_append(v_flags, 'name_unreadable');
    end if;
    if r.print_issn is null and r.online_issn is null then
      v_flags := array_append(v_flags, 'issn_missing');
    elsif (r.print_issn is not null and not public.issn_is_valid(r.print_issn))
       or (r.online_issn is not null and not public.issn_is_valid(r.online_issn)) then
      v_flags := array_append(v_flags, 'issn_invalid');
    end if;
    if r.rank is null then
      v_flags := array_append(v_flags, 'rank_unclear');
    end if;
    if r.effective_end is null then
      v_flags := array_append(v_flags, 'period_incomplete');
    end if;
    if r.confidence is not null and r.confidence < 0.7 then
      v_flags := array_append(v_flags, 'low_confidence');
    end if;

    if exists (
      select 1 from public.accreditation_extraction_records o
      where o.document_id = r.document_id and o.id <> r.id and o.review_status <> 'rejected'
        and (
          (r.print_issn is not null and r.print_issn in (o.print_issn, o.online_issn))
          or (r.online_issn is not null and r.online_issn in (o.print_issn, o.online_issn))
        )
    ) then
      v_flags := array_append(v_flags, 'duplicate_in_document');
    end if;

    if r.match_method = 'manual' and r.matched_journal_id is not null then
      v_match := r.matched_journal_id;
      v_method := 'manual';
    elsif r.print_issn is not null or r.online_issn is not null then
      select array_agg(distinct j.id) into v_ids
      from public.journals j
      where j.status <> 'merged'
        and (
          (r.print_issn is not null and r.print_issn in (j.print_issn, j.online_issn))
          or (r.online_issn is not null and r.online_issn in (j.print_issn, j.online_issn))
        );
      if coalesce(cardinality(v_ids), 0) > 1 then
        v_flags := array_append(v_flags, 'issn_conflict');
      elsif coalesce(cardinality(v_ids), 0) = 1 then
        v_match := v_ids[1];
        select case when r.print_issn is not null and r.print_issn in (j.print_issn, j.online_issn)
                    then 'print_issn' else 'online_issn' end
          into v_method
          from public.journals j where j.id = v_match;
      end if;
    end if;

    if v_match is null and 'issn_conflict' <> all (v_flags) and r.journal_name is not null then
      if exists (
        select 1 from public.journals j
        where j.status <> 'merged'
          and j.name_normalized operator(extensions.%) public.normalize_journal_name(r.journal_name)
          and extensions.similarity(j.name_normalized, public.normalize_journal_name(r.journal_name)) >= 0.85
      ) then
        v_flags := array_append(v_flags, 'name_match_only');
      else
        v_flags := array_append(v_flags, 'new_journal');
      end if;
    end if;

    if v_match is not null then
      select * into v_journal from public.journals where id = v_match;
      v_flags := array_append(v_flags, 'matches_existing');

      select greatest(
               coalesce(extensions.similarity(v_journal.name_normalized, public.normalize_journal_name(r.journal_name)), 0),
               coalesce((select max(extensions.similarity(public.normalize_journal_name(f), public.normalize_journal_name(r.journal_name)))
                         from unnest(v_journal.former_names) f), 0))
        into v_name_sim;
      if r.journal_name is not null and v_name_sim < 0.6 then
        v_flags := array_append(v_flags, 'possible_rename');
      end if;

      select * into v_current from public.journal_current_accreditation where journal_id = v_match;
      if v_current.state = 'accredited' and r.rank is not null and v_current.rank <> r.rank then
        v_flags := array_append(v_flags, 'rank_change');
      end if;
      -- The decree states the rank it moves from ("dari Peringkat 3 ke Peringkat 2",
      -- "Tetap di Peringkat 2"); compare that with what the database holds.
      if v_current.state = 'accredited' and r.previous_rank is not null and v_current.rank <> r.previous_rank then
        v_flags := array_append(v_flags, 'previous_rank_mismatch');
      end if;

      select coalesce(jsonb_agg(jsonb_build_object(
               'accreditation_id', ja.id, 'rank', ja.rank, 'decree_number', ja.decree_number,
               'effective_start', ja.effective_start, 'effective_end', ja.effective_end,
               'document_id', ja.accreditation_document_id)), '[]'::jsonb)
        into v_overlaps
        from public.journal_accreditations ja
        where ja.journal_id = v_match
          and ja.accreditation_document_id <> r.document_id
          and ja.verification_status = 'verified'
          and ja.accreditation_status = 'valid'
          and daterange(coalesce(ja.effective_start, '-infinity'::date), coalesce(ja.effective_end, 'infinity'::date), '[]')
              && daterange(coalesce(r.effective_start, '-infinity'::date), coalesce(r.effective_end, 'infinity'::date), '[]');

      if exists (
        select 1 from jsonb_array_elements(v_overlaps) e
        where r.rank is not null and (e ->> 'rank')::int <> r.rank
      ) then
        v_flags := array_append(v_flags, 'conflicts_existing');
      end if;

      if exists (
        select 1 from public.journal_accreditations ja
        where ja.journal_id = v_match and ja.accreditation_document_id = r.document_id
      ) then
        v_flags := array_append(v_flags, 'already_applied');
      end if;

      v_comparison := jsonb_build_object(
            'journal_name', v_journal.name,
            'former_names', to_jsonb(v_journal.former_names),
            'print_issn', v_journal.print_issn,
            'online_issn', v_journal.online_issn,
            'publisher', v_journal.publisher,
            'current_state', v_current.state,
            'current_rank', v_current.rank,
            'current_decree_number', v_current.decree_number,
            'current_effective_start', v_current.effective_start,
            'current_effective_end', v_current.effective_end,
            'overlapping', v_overlaps,
            'name_similarity', round(v_name_sim::numeric, 3)
      );
    end if;

    update public.accreditation_extraction_records
      set flags = v_flags,
          matched_journal_id = v_match,
          match_method = v_method,
          comparison = v_comparison
      where id = r.id;
    v_count := v_count + 1;
  end loop;

  perform set_config('pamongscope.skip_audit', 'off', true);
  return v_count;
end;
$$;

create or replace function public.apply_extraction_records(
  p_document_id uuid,
  p_record_ids uuid[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_doc public.accreditation_documents;
  r public.accreditation_extraction_records;
  v_uid uuid := auth.uid();
  v_journal_id uuid;
  v_ids uuid[];
  v_existing public.journals;
  v_acc_id uuid;
  v_problem text;
  v_superseded int;
  v_journals_created int := 0;
  v_acc_created int := 0;
  v_history_updated int := 0;
  v_superseded_total int := 0;
  v_failed int := 0;
  v_applied int := 0;
  v_report jsonb;
begin
  if not public.is_admin() then
    raise exception 'Hanya administrator yang dapat menerapkan hasil ekstraksi.' using errcode = '42501';
  end if;

  select * into v_doc from public.accreditation_documents where id = p_document_id for update;
  if not found then
    raise exception 'Dokumen SK tidak ditemukan.';
  end if;
  if v_doc.status in ('rejected', 'archived') then
    raise exception 'Dokumen berstatus % tidak dapat diterapkan.', v_doc.status;
  end if;

  perform public.refresh_extraction_flags(p_document_id);

  for r in
    select * from public.accreditation_extraction_records
    where document_id = p_document_id
      and review_status = 'approved'
      and applied_at is null
      and (p_record_ids is null or id = any (p_record_ids))
    order by chunk_index, created_at
    for update
  loop
    v_problem := null;
    v_journal_id := null;

    if r.journal_name is null then v_problem := 'nama jurnal kosong';
    elsif r.rank is null then v_problem := 'peringkat belum ditentukan';
    elsif r.print_issn is null and r.online_issn is null then v_problem := 'ISSN belum tersedia';
    elsif (r.print_issn is not null and r.print_issn !~ '^[0-9]{4}-[0-9]{3}[0-9X]$')
       or (r.online_issn is not null and r.online_issn !~ '^[0-9]{4}-[0-9]{3}[0-9X]$') then v_problem := 'format ISSN tidak valid';
    elsif r.effective_end is null then v_problem := 'periode akreditasi belum lengkap';
    elsif 'issn_conflict' = any (r.flags) then v_problem := 'ISSN cocok dengan lebih dari satu jurnal';
    end if;

    if v_problem is null then
      if r.match_method = 'manual' and r.matched_journal_id is not null then
        v_journal_id := r.matched_journal_id;
      else
        select array_agg(distinct j.id) into v_ids
        from public.journals j
        where j.status <> 'merged'
          and ((r.print_issn is not null and r.print_issn in (j.print_issn, j.online_issn))
            or (r.online_issn is not null and r.online_issn in (j.print_issn, j.online_issn)));
        if coalesce(cardinality(v_ids), 0) > 1 then
          v_problem := 'ISSN cocok dengan lebih dari satu jurnal';
        elsif coalesce(cardinality(v_ids), 0) = 1 then
          v_journal_id := v_ids[1];
        end if;
      end if;
    end if;

    if v_problem is null and v_journal_id is not null and exists (
      select 1 from public.journal_accreditations
      where journal_id = v_journal_id and accreditation_document_id = p_document_id
    ) then
      v_problem := 'jurnal ini sudah tercatat untuk dokumen SK yang sama (duplikat)';
    end if;

    if v_problem is not null then
      update public.accreditation_extraction_records
        set review_status = 'needs_correction',
            reviewer_note = 'Tidak dapat diterapkan: ' || v_problem
        where id = r.id;
      v_failed := v_failed + 1;
      continue;
    end if;

    if v_journal_id is null then
      insert into public.journals (name, print_issn, online_issn, publisher, created_by, updated_by)
      values (r.journal_name, r.print_issn, r.online_issn, r.publisher, v_uid, v_uid)
      returning id into v_journal_id;
      insert into public.journal_metadata (journal_id, indexing, updated_by)
      values (v_journal_id, array['sinta'], v_uid);
      v_journals_created := v_journals_created + 1;
    else
      select * into v_existing from public.journals where id = v_journal_id for update;
      update public.journals j
        set print_issn = case
              when j.print_issn is null and r.print_issn is not null
                   and r.print_issn is distinct from j.online_issn
                   and not exists (select 1 from public.journals o where o.id <> j.id and o.status <> 'merged'
                                   and r.print_issn in (o.print_issn, o.online_issn))
              then r.print_issn else j.print_issn end,
            online_issn = case
              when j.online_issn is null and r.online_issn is not null
                   and r.online_issn is distinct from j.print_issn
                   and not exists (select 1 from public.journals o where o.id <> j.id and o.status <> 'merged'
                                   and r.online_issn in (o.print_issn, o.online_issn))
              then r.online_issn else j.online_issn end,
            publisher = coalesce(j.publisher, r.publisher),
            name = case when r.name_resolution = 'use_document' and r.journal_name <> j.name
                        then r.journal_name else j.name end,
            former_names = case when r.name_resolution = 'use_document' and r.journal_name <> j.name
                                     and not (j.name = any (j.former_names))
                                then array_append(j.former_names, j.name) else j.former_names end,
            updated_by = v_uid
        where j.id = v_journal_id;
      insert into public.journal_metadata (journal_id, indexing, updated_by)
      values (v_journal_id, array['sinta'], v_uid)
      on conflict (journal_id) do update
        set indexing = case when 'sinta' = any (public.journal_metadata.indexing)
                            then public.journal_metadata.indexing
                            else array_append(public.journal_metadata.indexing, 'sinta') end;
      v_history_updated := v_history_updated + 1;
    end if;

    insert into public.journal_accreditations (
      journal_id, accreditation_document_id, rank, decree_number, decree_date,
      volume, issue, end_volume, end_issue, start_year, end_year,
      effective_start, effective_end, accreditation_type, previous_rank,
      accreditation_status, verification_status, source_page, extraction_record_id,
      notes, verified_by, verified_at, created_by
    ) values (
      v_journal_id, p_document_id, r.rank, v_doc.decree_number, v_doc.decree_date,
      r.volume, r.issue, r.end_volume, r.end_issue, r.start_year, r.end_year,
      r.effective_start, r.effective_end, r.accreditation_type, r.previous_rank,
      case when 'conflicts_existing' = any (r.flags) and not r.supersede_previous
           then 'under_review'::public.accreditation_status else 'valid'::public.accreditation_status end,
      'verified', r.source_page, r.id,
      r.accreditation_note, v_uid, now(), v_uid
    ) returning id into v_acc_id;
    v_acc_created := v_acc_created + 1;

    if r.supersede_previous then
      update public.journal_accreditations ja
        set accreditation_status = 'superseded', superseded_by = v_acc_id
        where ja.journal_id = v_journal_id
          and ja.id <> v_acc_id
          and ja.accreditation_status in ('valid', 'under_review')
          and daterange(coalesce(ja.effective_start, '-infinity'::date), coalesce(ja.effective_end, 'infinity'::date), '[]')
              && daterange(coalesce(r.effective_start, '-infinity'::date), coalesce(r.effective_end, 'infinity'::date), '[]');
      get diagnostics v_superseded = row_count;
      v_superseded_total := v_superseded_total + v_superseded;
    end if;

    insert into public.accreditation_document_journals (document_id, journal_id, extraction_record_id, listed_name, listed_rank, source_page)
    values (p_document_id, v_journal_id, r.id, r.journal_name, r.rank, r.source_page)
    on conflict (document_id, journal_id) do nothing;

    if not exists (
      select 1 from public.journal_sources
      where journal_id = v_journal_id and accreditation_document_id = p_document_id
    ) then
      insert into public.journal_sources (journal_id, source_type, title, accreditation_document_id, accessed_at, created_by)
      values (v_journal_id, 'sk_document',
              coalesce('SK ' || v_doc.decree_number, v_doc.internal_number),
              p_document_id, current_date, v_uid);
    end if;

    update public.accreditation_extraction_records
      set review_status = 'applied', applied_at = now(),
          applied_journal_id = v_journal_id, applied_accreditation_id = v_acc_id
      where id = r.id;
    v_applied := v_applied + 1;
  end loop;

  if v_applied > 0 then
    update public.accreditation_documents
      set status = 'published',
          published_at = coalesce(published_at, now()),
          published_by = coalesce(published_by, v_uid)
      where id = p_document_id;
  end if;

  select jsonb_build_object(
    'run_at', now(),
    'detected', count(*),
    'verified', count(*) filter (where review_status in ('approved', 'applied')),
    'applied_total', count(*) filter (where review_status = 'applied'),
    'needs_correction', count(*) filter (where review_status = 'needs_correction'),
    'rejected', count(*) filter (where review_status = 'rejected'),
    'pending', count(*) filter (where review_status = 'pending'),
    'duplicates', count(*) filter (where 'duplicate_in_document' = any (flags)),
    'applied_this_run', v_applied,
    'failed_this_run', v_failed,
    'journals_created', v_journals_created,
    'accreditations_created', v_acc_created,
    'history_updated', v_history_updated,
    'superseded', v_superseded_total
  ) into v_report
  from public.accreditation_extraction_records
  where document_id = p_document_id;

  update public.accreditation_documents set publish_report = v_report where id = p_document_id;

  insert into public.audit_logs (actor_id, action, table_name, record_id, context)
  values (v_uid, 'apply_extraction_records', 'accreditation_documents', p_document_id::text, v_report);

  return v_report;
end;
$$;

create or replace function public.finish_extraction_chunk(
  p_job_id uuid,
  p_position int,
  p_outcome text,               -- done | failed | split | retry
  p_records jsonb default '[]'::jsonb,
  p_meta jsonb default null,
  p_error text default null,
  p_warnings text[] default '{}',
  p_input_tokens int default 0,
  p_output_tokens int default 0,
  p_provider text default null,
  p_model text default null,
  p_is_demo boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job public.accreditation_extraction_jobs;
  v_plan jsonb;
  v_chunk jsonb;
  v_rows int := 0;
  v_first int;
  v_last int;
  v_mid int;
  v_next_index int;
  v_open int;
  v_failed int;
  v_detected int;
  v_failed_ranges text;
  v_done int;
begin
  if not public.is_admin() then
    raise exception 'Hanya administrator yang dapat memproses dokumen SK.' using errcode = '42501';
  end if;
  if p_outcome not in ('done', 'failed', 'split', 'retry') then
    raise exception 'Status chunk tidak dikenal: %', p_outcome;
  end if;

  select * into v_job from public.accreditation_extraction_jobs where id = p_job_id for update;
  if not found then
    raise exception 'Job ekstraksi tidak ditemukan.' using errcode = 'P0002';
  end if;
  v_plan := v_job.chunk_plan;
  v_chunk := v_plan -> p_position;
  if v_chunk is null or v_chunk ->> 'status' <> 'running' then
    -- Another request already finished this chunk; ignore to stay idempotent.
    return jsonb_build_object('state', 'ignored');
  end if;

  if p_outcome = 'done' then
    insert into public.accreditation_extraction_records (
      job_id, document_id, chunk_index, row_number, journal_name, print_issn, online_issn,
      publisher, rank, volume, issue, start_year, end_volume, end_issue, end_year,
      accreditation_type, accreditation_note, source_page, evidence_text, confidence,
      field_confidence, ai_flags, previous_rank, extraction_source
    )
    select
      p_job_id, v_job.document_id, (v_chunk ->> 'index')::int, r.row_number, r.journal_name,
      r.print_issn, r.online_issn, r.publisher, r.rank, r.volume, r.issue, r.start_year,
      r.end_volume, r.end_issue, r.end_year, r.accreditation_type, r.accreditation_note,
      r.source_page, r.evidence_text, r.confidence, r.field_confidence, coalesce(r.ai_flags, '{}'),
      case when r.previous_rank between 1 and 6 then r.previous_rank end, 'ai'
    from jsonb_to_recordset(coalesce(p_records, '[]'::jsonb)) as r(
      row_number text, journal_name text, print_issn text, online_issn text, publisher text,
      rank smallint, volume text, issue text, start_year smallint, end_volume text,
      end_issue text, end_year smallint, accreditation_type text, accreditation_note text,
      source_page int, evidence_text text, confidence numeric, field_confidence jsonb,
      ai_flags text[], previous_rank smallint
    );
    get diagnostics v_rows = row_count;
    v_chunk := v_chunk || jsonb_build_object('status', 'done', 'rows', v_rows, 'error', null);
    v_plan := jsonb_set(v_plan, array[p_position::text], v_chunk);
  elsif p_outcome = 'retry' then
    -- Transient failure: back to the queue until the attempt budget is spent.
    if coalesce((v_chunk ->> 'attempts')::int, 1) >= 3 then
      v_chunk := v_chunk || jsonb_build_object('status', 'failed', 'error', p_error);
    else
      v_chunk := v_chunk || jsonb_build_object('status', 'pending', 'error', p_error);
    end if;
    v_plan := jsonb_set(v_plan, array[p_position::text], v_chunk);
  elsif p_outcome = 'split' then
    v_first := (v_chunk ->> 'first_page')::int;
    v_last := (v_chunk ->> 'last_page')::int;
    if v_last <= v_first then
      v_chunk := v_chunk || jsonb_build_object('status', 'failed', 'error', p_error);
      v_plan := jsonb_set(v_plan, array[p_position::text], v_chunk);
    else
      v_mid := (v_first + v_last) / 2;
      select coalesce(max((c ->> 'index')::int), 0) + 1 into v_next_index from jsonb_array_elements(v_plan) c;
      v_plan := jsonb_set(v_plan, array[p_position::text],
        v_chunk || jsonb_build_object('last_page', v_mid, 'status', 'pending', 'attempts', 0, 'error', null));
      v_plan := v_plan || jsonb_build_array(jsonb_build_object(
        'index', v_next_index, 'first_page', v_mid + 1, 'last_page', v_last,
        'mode', v_chunk ->> 'mode', 'status', 'pending', 'attempts', 0, 'rows', 0, 'error', null));
    end if;
  else
    v_chunk := v_chunk || jsonb_build_object('status', 'failed', 'error', p_error);
    v_plan := jsonb_set(v_plan, array[p_position::text], v_chunk);
  end if;

  select count(*) filter (where c ->> 'status' in ('pending', 'running')),
         count(*) filter (where c ->> 'status' = 'failed'),
         count(*) filter (where c ->> 'status' = 'done'),
         string_agg(case when c ->> 'status' = 'failed'
                         then (c ->> 'first_page') || '–' || (c ->> 'last_page') end, ', ')
    into v_open, v_failed, v_done, v_failed_ranges
  from jsonb_array_elements(v_plan) c;

  select count(*) into v_detected from public.accreditation_extraction_records where job_id = p_job_id;

  update public.accreditation_extraction_jobs set
    chunk_plan = v_plan,
    chunks_total = jsonb_array_length(v_plan),
    chunks_done = v_done,
    journals_detected = v_detected,
    document_meta = case
      when p_meta is null then document_meta
      else jsonb_strip_nulls(p_meta) || coalesce(document_meta, '{}'::jsonb)
    end,
    warnings = (select coalesce(array_agg(distinct w), '{}') from unnest(warnings || coalesce(p_warnings, '{}')) w),
    input_tokens = input_tokens + coalesce(p_input_tokens, 0),
    output_tokens = output_tokens + coalesce(p_output_tokens, 0),
    ai_provider = coalesce(p_provider, ai_provider),
    ai_model = coalesce(p_model, ai_model),
    is_demo = is_demo or coalesce(p_is_demo, false),
    error_message = case when v_failed > 0 then 'Halaman gagal diproses: ' || v_failed_ranges else null end
  where id = p_job_id;

  if v_open = 0 then
    perform public.finalize_extraction_job(p_job_id);
  end if;

  return jsonb_build_object(
    'state', case when v_open = 0 then 'completed' else 'continuing' end,
    'rows', v_rows,
    'open', v_open,
    'failed', v_failed,
    'detected', v_detected,
    'chunks_done', v_done,
    'chunks_total', jsonb_array_length(v_plan)
  );
end;
$$;
