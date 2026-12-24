-- =============================================================================
-- PAMONGSCOPE — 0600 Business functions (search, matching, SK workflow, stats)
-- =============================================================================


-- ---------------------------------------------------------------------------
-- Journal Explorer search
-- ---------------------------------------------------------------------------
create or replace function public.search_journals(
  p_query text default null,
  p_ranks int[] default null,
  p_states text[] default null,
  p_apc text[] default null,
  p_indexing text[] default null,
  p_category_ids uuid[] default null,
  p_journal_ids uuid[] default null,
  p_sort text default 'relevance',
  p_limit int default 20,
  p_offset int default 0
)
returns table (
  id uuid,
  name text,
  former_names text[],
  print_issn text,
  online_issn text,
  publisher text,
  institution text,
  website_url text,
  submission_url text,
  logo_url text,
  apc_status public.apc_status,
  apc_amount numeric,
  apc_currency text,
  publication_frequency text,
  languages text[],
  indexing text[],
  subject_areas text[],
  has_scope boolean,
  scope_excerpt text,
  accreditation_state text,
  rank smallint,
  decree_number text,
  decree_date date,
  effective_start date,
  effective_end date,
  accreditation_verified_at timestamptz,
  metadata_verified boolean,
  categories jsonb,
  relevance real,
  updated_at timestamptz,
  total_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with q as (
    select
      nullif(btrim(p_query), '') as raw,
      public.build_search_tsquery(p_query) as tsq,
      public.normalize_issn(p_query) as issn,
      public.normalize_journal_name(p_query) as nq
  ),
  base as (
    select
      j.id, j.name, j.former_names, j.print_issn, j.online_issn, j.publisher, j.institution,
      m.website_url, m.submission_url, m.logo_url,
      coalesce(m.apc_status, 'unknown'::public.apc_status) as apc_status,
      m.apc_amount, coalesce(m.apc_currency, 'IDR') as apc_currency,
      m.publication_frequency,
      coalesce(m.languages, '{}') as languages,
      coalesce(m.indexing, '{}') as indexing,
      coalesce(m.subject_areas, '{}') as subject_areas,
      s.focus_scope is not null as has_scope,
      left(s.focus_scope, 280) as scope_excerpt,
      coalesce(ca.state, 'none') as accreditation_state,
      ca.rank::smallint as rank,
      ca.decree_number, ca.decree_date, ca.effective_start, ca.effective_end,
      ca.verified_at as accreditation_verified_at,
      coalesce(m.metadata_verified, false) as metadata_verified,
      coalesce((
        select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'slug', c.slug) order by r.is_primary desc, c.sort_order)
        from public.journal_category_relations r
        join public.journal_categories c on c.id = r.category_id
        where r.journal_id = j.id
      ), '[]'::jsonb) as categories,
      (case
        when q.raw is null then 0
        else coalesce(ts_rank_cd(j.search_document, q.tsq), 0)
             + coalesce(extensions.similarity(j.name_normalized, q.nq), 0)
             + case when q.issn is not null and q.issn in (j.print_issn, j.online_issn) then 10 else 0 end
      end)::real as relevance,
      j.updated_at,
      case when ca.state = 'accredited' then ca.rank else 99 end as rank_sort
    from public.journals j
    cross join q
    left join public.journal_metadata m on m.journal_id = j.id
    left join public.journal_scopes s on s.journal_id = j.id and s.is_current
    left join public.journal_current_accreditation ca on ca.journal_id = j.id
    where j.status = 'active'
      and (
        q.raw is null
        or (q.issn is not null and q.issn in (j.print_issn, j.online_issn))
        or (q.tsq is not null and j.search_document @@ q.tsq)
        or (q.nq is not null and j.name_normalized like '%' || q.nq || '%')
        or (q.nq is not null and extensions.similarity(j.name_normalized, q.nq) > 0.4)
      )
      and (
        (p_ranks is null and p_states is null)
        or (p_ranks is not null and ca.state = 'accredited' and ca.rank = any (p_ranks))
        or (p_states is not null and coalesce(ca.state, 'none') = any (p_states))
      )
      and (
        p_apc is null
        or ('free' = any (p_apc) and (m.apc_status = 'free' or (m.apc_status = 'paid' and m.apc_amount = 0)))
        or ('lt500k' = any (p_apc) and m.apc_status = 'paid' and m.apc_currency = 'IDR' and m.apc_amount > 0 and m.apc_amount < 500000)
        or ('500k_1m' = any (p_apc) and m.apc_status = 'paid' and m.apc_currency = 'IDR' and m.apc_amount between 500000 and 1000000)
        or ('1m_3m' = any (p_apc) and m.apc_status = 'paid' and m.apc_currency = 'IDR' and m.apc_amount > 1000000 and m.apc_amount <= 3000000)
        or ('gt3m' = any (p_apc) and m.apc_status = 'paid' and m.apc_currency = 'IDR' and m.apc_amount > 3000000)
        or ('unknown' = any (p_apc) and (
              m.journal_id is null or m.apc_status = 'unknown'
              or (m.apc_status = 'paid' and (m.apc_amount is null or m.apc_currency <> 'IDR'))))
      )
      and (p_indexing is null or coalesce(m.indexing, '{}') && p_indexing)
      and (p_category_ids is null or exists (
        select 1 from public.journal_category_relations r
        where r.journal_id = j.id and r.category_id = any (p_category_ids)))
      and (p_journal_ids is null or j.id = any (p_journal_ids))
  )
  select
    b.id, b.name, b.former_names, b.print_issn, b.online_issn, b.publisher, b.institution,
    b.website_url, b.submission_url, b.logo_url, b.apc_status, b.apc_amount, b.apc_currency,
    b.publication_frequency, b.languages, b.indexing, b.subject_areas, b.has_scope, b.scope_excerpt,
    b.accreditation_state, b.rank, b.decree_number, b.decree_date, b.effective_start, b.effective_end,
    b.accreditation_verified_at, b.metadata_verified, b.categories, b.relevance, b.updated_at,
    count(*) over () as total_count
  from base b
  order by
    case when p_sort = 'name_asc' then b.name end asc,
    case when p_sort = 'name_desc' then b.name end desc,
    case when p_sort = 'rank_best' then b.rank_sort end asc,
    case when p_sort = 'rank_worst' then case when b.rank_sort = 99 then -1 else b.rank_sort end end desc,
    case when p_sort = 'updated' then b.updated_at end desc,
    b.relevance desc,
    b.name asc
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

-- ---------------------------------------------------------------------------
-- AI Journal Matcher: candidate retrieval from the internal database only
-- ---------------------------------------------------------------------------
create or replace function public.match_journal_candidates(
  p_terms text[],
  p_category_ids uuid[] default null,
  p_limit int default 25
)
returns table (journal_id uuid, text_rank real, category_match boolean, has_scope boolean)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_query tsquery;
  v_term text;
begin
  foreach v_term in array coalesce(p_terms, '{}') loop
    if btrim(v_term) <> '' then
      v_query := case when v_query is null then public.build_search_tsquery(v_term)
                      else v_query || public.build_search_tsquery(v_term) end;
    end if;
  end loop;

  return query
    select
      j.id,
      (case when v_query is null then 0 else ts_rank_cd(j.search_document, v_query, 32) end)::real as text_rank,
      (p_category_ids is not null and exists (
        select 1 from public.journal_category_relations r
        where r.journal_id = j.id and r.category_id = any (p_category_ids))) as category_match,
      exists (select 1 from public.journal_scopes s where s.journal_id = j.id and s.is_current) as has_scope
    from public.journals j
    where j.status = 'active'
      and (
        (v_query is not null and j.search_document @@ v_query)
        or (p_category_ids is not null and exists (
          select 1 from public.journal_category_relations r
          where r.journal_id = j.id and r.category_id = any (p_category_ids)))
      )
    order by
      (case when v_query is null then 0 else ts_rank_cd(j.search_document, v_query, 32) end)
        + case when p_category_ids is not null and exists (
            select 1 from public.journal_category_relations r
            where r.journal_id = j.id and r.category_id = any (p_category_ids)) then 0.05 else 0 end desc,
      j.name
    limit least(greatest(coalesce(p_limit, 25), 1), 60);
end;
$$;

-- ---------------------------------------------------------------------------
-- SK workflow: recompute review flags and match against existing journals
-- Blocking flags (cannot be applied): name_unreadable, issn_missing, issn_invalid,
--   rank_unclear, period_incomplete, issn_conflict
-- Review flags (excluded from "approve all valid"): duplicate_in_document,
--   conflicts_existing, possible_rename, name_match_only, low_confidence, already_applied
-- Informational: matches_existing, rank_change, new_journal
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

-- ---------------------------------------------------------------------------
-- SK workflow: apply approved records to the official database (atomic)
-- ---------------------------------------------------------------------------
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
      effective_start, effective_end, accreditation_type,
      accreditation_status, verification_status, source_page, extraction_record_id,
      notes, verified_by, verified_at, created_by
    ) values (
      v_journal_id, p_document_id, r.rank, v_doc.decree_number, v_doc.decree_date,
      r.volume, r.issue, r.end_volume, r.end_issue, r.start_year, r.end_year,
      r.effective_start, r.effective_end, r.accreditation_type,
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

-- ---------------------------------------------------------------------------
-- Duplicate handling: merge two journal records after manual review
-- ---------------------------------------------------------------------------
create or replace function public.merge_journals(p_keep uuid, p_remove uuid, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_keep public.journals;
  v_remove public.journals;
  v_moved_acc int;
begin
  if not public.is_admin() then
    raise exception 'Hanya administrator.' using errcode = '42501';
  end if;
  if p_keep = p_remove then
    raise exception 'Jurnal yang digabung harus berbeda.';
  end if;

  select * into v_keep from public.journals where id = p_keep for update;
  select * into v_remove from public.journals where id = p_remove for update;
  if v_keep.id is null or v_remove.id is null then
    raise exception 'Jurnal tidak ditemukan.';
  end if;
  if v_keep.status = 'merged' or v_remove.status = 'merged' then
    raise exception 'Jurnal yang sudah digabung tidak dapat digabung lagi.';
  end if;

  -- Release the duplicate first so its ISSNs can move to the kept record.
  update public.journals
    set status = 'merged', merged_into = p_keep,
        deactivation_reason = coalesce(p_reason, 'Digabung sebagai duplikat')
    where id = p_remove;

  update public.journals
    set print_issn = coalesce(print_issn, case when v_remove.print_issn is distinct from online_issn then v_remove.print_issn end),
        online_issn = coalesce(online_issn, case when v_remove.online_issn is distinct from print_issn then v_remove.online_issn end),
        publisher = coalesce(publisher, v_remove.publisher),
        former_names = (select array_agg(distinct n) from unnest(former_names || v_remove.former_names || v_remove.name) n
                        where n is not null and n <> v_keep.name),
        updated_by = auth.uid()
    where id = p_keep;

  update public.journal_accreditations ja
    set journal_id = p_keep
    where ja.journal_id = p_remove
      and not exists (select 1 from public.journal_accreditations k
                      where k.journal_id = p_keep and k.accreditation_document_id = ja.accreditation_document_id);
  get diagnostics v_moved_acc = row_count;

  update public.accreditation_document_journals dj
    set journal_id = p_keep
    where dj.journal_id = p_remove
      and not exists (select 1 from public.accreditation_document_journals k
                      where k.journal_id = p_keep and k.document_id = dj.document_id);

  update public.journal_sources set journal_id = p_keep where journal_id = p_remove;
  update public.journal_scopes set journal_id = p_keep, is_current = false where journal_id = p_remove;

  insert into public.journal_category_relations (journal_id, category_id, is_primary)
    select p_keep, category_id, false from public.journal_category_relations where journal_id = p_remove
    on conflict do nothing;

  insert into public.saved_journals (user_id, journal_id, note, created_at)
    select user_id, p_keep, note, created_at from public.saved_journals where journal_id = p_remove
    on conflict do nothing;
  delete from public.saved_journals where journal_id = p_remove;

  update public.comparison_sessions
    set journal_ids = (select array_agg(distinct x) from unnest(array_replace(journal_ids, p_remove, p_keep)) x)
    where p_remove = any (journal_ids);

  insert into public.journal_metadata (journal_id) values (p_keep) on conflict do nothing;

  insert into public.audit_logs (actor_id, action, table_name, record_id, context)
  values (auth.uid(), 'merge_journals', 'journals', p_keep::text,
          jsonb_build_object('kept', p_keep, 'removed', p_remove, 'reason', p_reason, 'moved_accreditations', v_moved_acc));

  return jsonb_build_object('kept', p_keep, 'removed', p_remove, 'moved_accreditations', v_moved_acc);
end;
$$;

-- Potential duplicates (similar names, no ISSN collision needed)
create or replace function public.find_duplicate_journal_candidates(p_threshold real default 0.75, p_limit int default 100)
returns table (journal_a uuid, name_a text, issn_a text, journal_b uuid, name_b text, issn_b text, similarity real)
language sql
stable
security invoker
set search_path = ''
as $$
  select a.id, a.name, coalesce(a.print_issn, a.online_issn),
         b.id, b.name, coalesce(b.print_issn, b.online_issn),
         extensions.similarity(a.name_normalized, b.name_normalized)
  from public.journals a
  join public.journals b
    on a.id < b.id
   and a.name_normalized operator(extensions.%) b.name_normalized
  where a.status <> 'merged' and b.status <> 'merged'
    and extensions.similarity(a.name_normalized, b.name_normalized) >= p_threshold
  order by 7 desc
  limit least(greatest(p_limit, 1), 500);
$$;

-- ---------------------------------------------------------------------------
-- Rate limiting for AI endpoints (counts recent ai_processing_logs)
-- ---------------------------------------------------------------------------
create or replace function public.check_ai_rate_limit()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_cfg jsonb := public.get_setting('ai_rate_limit', '{"user_per_hour":20,"admin_per_hour":300}');
  v_limit int;
  v_used int;
begin
  if auth.uid() is null then
    return jsonb_build_object('allowed', false, 'used', 0, 'limit', 0);
  end if;
  v_limit := case when public.is_admin() then coalesce((v_cfg ->> 'admin_per_hour')::int, 300)
                  else coalesce((v_cfg ->> 'user_per_hour')::int, 20) end;
  select count(*) into v_used
  from public.ai_processing_logs
  where user_id = auth.uid()
    and created_at > now() - interval '1 hour'
    and status in ('success', 'error', 'invalid_output', 'refused');
  return jsonb_build_object('allowed', v_used < v_limit, 'used', v_used, 'limit', v_limit);
end;
$$;

-- ---------------------------------------------------------------------------
-- Statistics
-- ---------------------------------------------------------------------------
create or replace function public.public_landing_stats()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'journals_total', (select count(*) from public.journals where status = 'active'),
    'journals_accredited', (select count(*) from public.journal_current_accreditation ca
                            join public.journals j on j.id = ca.journal_id
                            where j.status = 'active' and ca.state = 'accredited'),
    'documents_published', (select count(*) from public.accreditation_documents where status = 'published'),
    'categories', (select count(*) from public.journal_categories where is_active),
    'by_rank', (select coalesce(jsonb_object_agg(rank, n), '{}'::jsonb) from (
                  select ca.rank, count(*) as n from public.journal_current_accreditation ca
                  join public.journals j on j.id = ca.journal_id
                  where j.status = 'active' and ca.state = 'accredited'
                  group by ca.rank) t),
    'last_published_at', (select max(published_at) from public.accreditation_documents where status = 'published')
  );
$$;

create or replace function public.admin_dashboard_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Hanya administrator.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'journals_total', (select count(*) from public.journals where status <> 'merged'),
    'journals_active', (select count(*) from public.journals where status = 'active'),
    'journals_inactive', (select count(*) from public.journals where status = 'inactive'),
    'documents_total', (select count(*) from public.accreditation_documents),
    'documents_published', (select count(*) from public.accreditation_documents where status = 'published'),
    'documents_pending', (select count(*) from public.accreditation_documents where status in ('uploaded', 'processing', 'extracted', 'in_review')),
    'accreditations_verified', (select count(*) from public.journal_accreditations where verification_status = 'verified'),
    'records_pending_review', (select count(*) from public.accreditation_extraction_records where review_status in ('pending', 'needs_correction')),
    'records_approved_unapplied', (select count(*) from public.accreditation_extraction_records where review_status = 'approved'),
    'journals_period_ended', (select count(*) from public.journal_current_accreditation ca join public.journals j on j.id = ca.journal_id where j.status = 'active' and ca.state = 'period_ended'),
    'journals_conflict', (select count(*) from public.journal_current_accreditation ca join public.journals j on j.id = ca.journal_id where j.status = 'active' and ca.state = 'conflict'),
    'accreditations_under_review', (select count(*) from public.journal_accreditations where accreditation_status = 'under_review'),
    'journals_without_scope', (select count(*) from public.journals j where j.status = 'active'
                               and not exists (select 1 from public.journal_scopes s where s.journal_id = j.id and s.is_current)),
    'journals_unverified_metadata', (select count(*) from public.journals j left join public.journal_metadata m on m.journal_id = j.id
                                     where j.status = 'active' and not coalesce(m.metadata_verified, false)),
    'by_rank', (select coalesce(jsonb_object_agg(rank, n), '{}'::jsonb) from (
                  select ca.rank, count(*) as n from public.journal_current_accreditation ca
                  join public.journals j on j.id = ca.journal_id
                  where j.status = 'active' and ca.state = 'accredited' group by ca.rank) t),
    'by_category', (select coalesce(jsonb_agg(jsonb_build_object('name', c.name, 'count', coalesce(t.n, 0)) order by c.sort_order), '[]'::jsonb)
                    from public.journal_categories c
                    left join (select r.category_id, count(*) as n from public.journal_category_relations r
                               join public.journals j on j.id = r.journal_id and j.status = 'active'
                               group by r.category_id) t on t.category_id = c.id
                    where c.is_active),
    'users_total', (select count(*) from public.profiles),
    'users_pending', (select count(*) from public.profiles where status = 'pending'),
    'users_by_type', (select coalesce(jsonb_object_agg(user_type, n), '{}'::jsonb) from (
                        select user_type, count(*) as n from public.profiles group by user_type) t),
    'analyses_total', (select count(*) from public.article_analyses),
    'analyses_30d', (select count(*) from public.article_analyses where created_at > now() - interval '30 days'),
    'ai_calls_24h', (select count(*) from public.ai_processing_logs where created_at > now() - interval '24 hours'),
    'ai_errors_24h', (select count(*) from public.ai_processing_logs where created_at > now() - interval '24 hours' and status <> 'success'),
    'recent_uploads', (select coalesce(jsonb_agg(t order by t.uploaded_at desc), '[]'::jsonb) from (
                         select d.id, d.internal_number, d.file_name, d.status, d.uploaded_at, d.decree_number
                         from public.accreditation_documents d order by d.uploaded_at desc limit 5) t),
    'recent_activity', (select coalesce(jsonb_agg(t order by t.created_at desc), '[]'::jsonb) from (
                          select a.id, a.action, a.table_name, a.record_id, a.created_at, p.full_name as actor_name
                          from public.audit_logs a left join public.profiles p on p.id = a.actor_id
                          order by a.created_at desc limit 8) t)
  );
end;
$$;

create or replace function public.user_dashboard_stats()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'saved_count', (select count(*) from public.saved_journals where user_id = auth.uid()),
    'analyses_count', (select count(*) from public.article_analyses where user_id = auth.uid()),
    'comparison_count', coalesce((select cardinality(journal_ids) from public.comparison_sessions
                                  where user_id = auth.uid() and is_active limit 1), 0),
    'journals_total', (select count(*) from public.journals where status = 'active'),
    'journals_accredited', (select count(*) from public.journal_current_accreditation ca
                            join public.journals j on j.id = ca.journal_id
                            where j.status = 'active' and ca.state = 'accredited'),
    'documents_published', (select count(*) from public.accreditation_documents where status = 'published')
  )
  where auth.uid() is not null;
$$;

-- Retention: remove analyses older than the configured retention period.
-- Schedule with pg_cron in production: select cron.schedule('purge-analyses', '15 2 * * *', 'select public.purge_expired_analyses()');
create or replace function public.purge_expired_analyses()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_days int := coalesce((public.get_setting('analysis_retention_days', '365') #>> '{}')::int, 365);
  v_count int;
begin
  if not (public.is_privileged_context() or public.is_admin()) then
    raise exception 'Tidak diizinkan.' using errcode = '42501';
  end if;
  delete from public.article_analyses where created_at < now() - make_interval(days => v_days);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
