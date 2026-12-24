-- A journal name of two or three characters can be what the decree prints
-- (an acronym). It used to be a blocking "unreadable" flag, which no edit could
-- clear; it is now a review flag. Names under two characters still block.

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

    if r.journal_name is null or char_length(btrim(r.journal_name)) < 2 then
      v_flags := array_append(v_flags, 'name_unreadable');
    elsif char_length(btrim(r.journal_name)) < 4 then
      -- Some decrees print very short names (e.g. an acronym); check, do not block.
      v_flags := array_append(v_flags, 'name_short');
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
