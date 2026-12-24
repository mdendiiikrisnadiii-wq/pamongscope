-- =============================================================================
-- PAMONGSCOPE 0800 — resumable SK extraction pipeline
--
-- The browser drives processing one chunk at a time (each request = one AI call,
-- so every step fits inside a serverless function's time limit). These
-- functions make claiming and finishing a chunk atomic:
--   claim_extraction_chunk()   locks the job row and hands out the next chunk
--   finish_extraction_chunk()  stores the chunk's records and advances the job
--   retry_failed_extraction()  re-queues failed chunks of a finished job
--
-- chunk_plan entries: {index, first_page, last_page, mode: text|vision,
--                      status: pending|running|done|failed, attempts, rows,
--                      error, claimed_at}
-- AI output is stored as extraction records only. Nothing here touches the
-- official journal tables; publishing is apply_extraction_records(), which an
-- administrator triggers after review.
-- =============================================================================

create or replace function public.claim_extraction_chunk(p_job_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job public.accreditation_extraction_jobs;
  v_plan jsonb;
  v_chunk jsonb;
  v_busy boolean := false;
  i int;
begin
  if not public.is_admin() then
    raise exception 'Hanya administrator yang dapat memproses dokumen SK.' using errcode = '42501';
  end if;

  select * into v_job from public.accreditation_extraction_jobs where id = p_job_id for update;
  if not found then
    raise exception 'Job ekstraksi tidak ditemukan.' using errcode = 'P0002';
  end if;
  if v_job.status <> 'analyzing' then
    return jsonb_build_object('state', 'inactive', 'job_status', v_job.status);
  end if;

  v_plan := v_job.chunk_plan;
  for i in 0 .. coalesce(jsonb_array_length(v_plan), 0) - 1 loop
    v_chunk := v_plan -> i;
    if v_chunk ->> 'status' = 'pending'
       or (v_chunk ->> 'status' = 'running'
           and (v_chunk ->> 'claimed_at')::timestamptz < now() - interval '6 minutes') then
      v_chunk := v_chunk || jsonb_build_object(
        'status', 'running',
        'claimed_at', now(),
        'attempts', coalesce((v_chunk ->> 'attempts')::int, 0) + 1
      );
      update public.accreditation_extraction_jobs
        set chunk_plan = jsonb_set(v_plan, array[i::text], v_chunk)
        where id = p_job_id;
      return jsonb_build_object('state', 'claimed', 'position', i, 'chunk', v_chunk);
    elsif v_chunk ->> 'status' = 'running' then
      v_busy := true;
    end if;
  end loop;

  return jsonb_build_object('state', case when v_busy then 'busy' else 'idle' end);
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
      field_confidence, ai_flags
    )
    select
      p_job_id, v_job.document_id, (v_chunk ->> 'index')::int, r.row_number, r.journal_name,
      r.print_issn, r.online_issn, r.publisher, r.rank, r.volume, r.issue, r.start_year,
      r.end_volume, r.end_issue, r.end_year, r.accreditation_type, r.accreditation_note,
      r.source_page, r.evidence_text, r.confidence, r.field_confidence, coalesce(r.ai_flags, '{}')
    from jsonb_to_recordset(coalesce(p_records, '[]'::jsonb)) as r(
      row_number text, journal_name text, print_issn text, online_issn text, publisher text,
      rank smallint, volume text, issue text, start_year smallint, end_volume text,
      end_issue text, end_year smallint, accreditation_type text, accreditation_note text,
      source_page int, evidence_text text, confidence numeric, field_confidence jsonb,
      ai_flags text[]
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
    update public.accreditation_extraction_jobs
      set status = 'completed', finished_at = now()
      where id = p_job_id;
    update public.accreditation_documents
      set status = 'in_review'
      where id = v_job.document_id and status in ('processing', 'extracted', 'uploaded');
    perform public.refresh_extraction_flags(v_job.document_id);
    perform public.write_audit_event(
      'extraction_completed', 'accreditation_documents', v_job.document_id::text,
      jsonb_build_object('job_id', p_job_id, 'journals_detected', v_detected, 'failed_chunks', v_failed)
    );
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

create or replace function public.retry_failed_extraction(p_job_id uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job public.accreditation_extraction_jobs;
  v_plan jsonb;
  v_count int;
begin
  if not public.is_admin() then
    raise exception 'Hanya administrator.' using errcode = '42501';
  end if;
  select * into v_job from public.accreditation_extraction_jobs where id = p_job_id for update;
  if not found then
    raise exception 'Job ekstraksi tidak ditemukan.' using errcode = 'P0002';
  end if;
  select count(*) into v_count from jsonb_array_elements(v_job.chunk_plan) c where c ->> 'status' = 'failed';
  if v_count = 0 then
    return 0;
  end if;
  select jsonb_agg(case when c ->> 'status' = 'failed'
                        then c || jsonb_build_object('status', 'pending', 'attempts', 0)
                        else c end order by ord)
    into v_plan
  from jsonb_array_elements(v_job.chunk_plan) with ordinality as t(c, ord);

  update public.accreditation_extraction_jobs
    set chunk_plan = v_plan, status = 'analyzing', finished_at = null, error_message = null
    where id = p_job_id;
  update public.accreditation_documents set status = 'processing' where id = v_job.document_id;
  return v_count;
end;
$$;

revoke execute on function public.claim_extraction_chunk(uuid) from public, anon;
revoke execute on function public.finish_extraction_chunk(uuid, int, text, jsonb, jsonb, text, text[], int, int, text, text, boolean) from public, anon;
revoke execute on function public.retry_failed_extraction(uuid) from public, anon;
grant execute on function public.claim_extraction_chunk(uuid) to authenticated, service_role;
grant execute on function public.finish_extraction_chunk(uuid, int, text, jsonb, jsonb, text, text[], int, int, text, text, boolean) to authenticated, service_role;
grant execute on function public.retry_failed_extraction(uuid) to authenticated, service_role;
