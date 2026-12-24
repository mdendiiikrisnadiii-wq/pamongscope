-- =============================================================================
-- PAMONGSCOPE 0900 — journal administration helpers
-- admin_save_journal(): one form = one transaction (journal + metadata +
-- categories + a new Focus & Scope version when the text changes). Every
-- table write is captured by the audit triggers.
-- =============================================================================

create or replace function public.admin_save_journal(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_meta jsonb := coalesce(p -> 'metadata', '{}'::jsonb);
  v_scope jsonb := p -> 'scope';
  v_current_scope public.journal_scopes;
  v_categories uuid[];
  v_primary uuid := nullif(p ->> 'primary_category_id', '')::uuid;
  v_verified boolean := coalesce((v_meta ->> 'metadata_verified')::boolean, false);
  v_was_verified boolean;
begin
  if not public.is_admin() then
    raise exception 'Hanya administrator yang dapat mengubah data jurnal.' using errcode = '42501';
  end if;

  select coalesce(array_agg(distinct x::uuid), '{}') into v_categories
  from jsonb_array_elements_text(coalesce(p -> 'category_ids', '[]'::jsonb)) x;
  if v_primary is not null and not (v_primary = any (v_categories)) then
    v_categories := array_append(v_categories, v_primary);
  end if;

  if v_id is null then
    insert into public.journals (name, print_issn, online_issn, publisher, institution, description, former_names, created_by, updated_by)
    values (
      p ->> 'name', nullif(p ->> 'print_issn', ''), nullif(p ->> 'online_issn', ''),
      nullif(p ->> 'publisher', ''), nullif(p ->> 'institution', ''), nullif(p ->> 'description', ''),
      coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(p -> 'former_names', '[]'::jsonb)) x where btrim(x) <> ''), '{}'),
      v_uid, v_uid
    )
    returning id into v_id;
  else
    update public.journals set
      name = p ->> 'name',
      print_issn = nullif(p ->> 'print_issn', ''),
      online_issn = nullif(p ->> 'online_issn', ''),
      publisher = nullif(p ->> 'publisher', ''),
      institution = nullif(p ->> 'institution', ''),
      description = nullif(p ->> 'description', ''),
      former_names = coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(p -> 'former_names', '[]'::jsonb)) x where btrim(x) <> ''), '{}'),
      updated_by = v_uid
    where id = v_id and status <> 'merged';
    if not found then
      raise exception 'Jurnal tidak ditemukan atau sudah digabung.';
    end if;
  end if;

  select metadata_verified into v_was_verified from public.journal_metadata where journal_id = v_id;

  insert into public.journal_metadata as m (
    journal_id, website_url, submission_url, author_guidelines_url, template_url, logo_url, editorial_email,
    apc_status, apc_amount, apc_currency, apc_notes, publication_frequency, issues_per_year,
    languages, indexing, article_types, subject_areas, keywords, first_published_year,
    metadata_verified, metadata_verified_at, metadata_verified_by, updated_by
  ) values (
    v_id,
    nullif(v_meta ->> 'website_url', ''), nullif(v_meta ->> 'submission_url', ''),
    nullif(v_meta ->> 'author_guidelines_url', ''), nullif(v_meta ->> 'template_url', ''),
    nullif(v_meta ->> 'logo_url', ''), nullif(v_meta ->> 'editorial_email', ''),
    coalesce(nullif(v_meta ->> 'apc_status', ''), 'unknown')::public.apc_status,
    nullif(v_meta ->> 'apc_amount', '')::numeric,
    coalesce(nullif(v_meta ->> 'apc_currency', ''), 'IDR'),
    nullif(v_meta ->> 'apc_notes', ''), nullif(v_meta ->> 'publication_frequency', ''),
    nullif(v_meta ->> 'issues_per_year', '')::smallint,
    coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(v_meta -> 'languages', '[]'::jsonb)) x), '{}'),
    coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(v_meta -> 'indexing', '[]'::jsonb)) x), '{}'),
    coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(v_meta -> 'article_types', '[]'::jsonb)) x), '{}'),
    coalesce((select array_agg(btrim(x)) from jsonb_array_elements_text(coalesce(v_meta -> 'subject_areas', '[]'::jsonb)) x where btrim(x) <> ''), '{}'),
    coalesce((select array_agg(btrim(x)) from jsonb_array_elements_text(coalesce(v_meta -> 'keywords', '[]'::jsonb)) x where btrim(x) <> ''), '{}'),
    nullif(v_meta ->> 'first_published_year', '')::smallint,
    v_verified,
    case when v_verified then now() end,
    case when v_verified then v_uid end,
    v_uid
  )
  on conflict (journal_id) do update set
    website_url = excluded.website_url,
    submission_url = excluded.submission_url,
    author_guidelines_url = excluded.author_guidelines_url,
    template_url = excluded.template_url,
    logo_url = excluded.logo_url,
    editorial_email = excluded.editorial_email,
    apc_status = excluded.apc_status,
    apc_amount = excluded.apc_amount,
    apc_currency = excluded.apc_currency,
    apc_notes = excluded.apc_notes,
    publication_frequency = excluded.publication_frequency,
    issues_per_year = excluded.issues_per_year,
    languages = excluded.languages,
    indexing = excluded.indexing,
    article_types = excluded.article_types,
    subject_areas = excluded.subject_areas,
    keywords = excluded.keywords,
    first_published_year = excluded.first_published_year,
    metadata_verified = excluded.metadata_verified,
    -- Keep the original verification stamp while the data stays verified.
    metadata_verified_at = case
      when not excluded.metadata_verified then null
      when coalesce(v_was_verified, false) then m.metadata_verified_at
      else now() end,
    metadata_verified_by = case
      when not excluded.metadata_verified then null
      when coalesce(v_was_verified, false) then m.metadata_verified_by
      else v_uid end,
    updated_by = v_uid;

  -- Categories: replace the set.
  delete from public.journal_category_relations
    where journal_id = v_id and not (category_id = any (v_categories));
  insert into public.journal_category_relations (journal_id, category_id, is_primary)
    select v_id, c, coalesce(c = v_primary, false) from unnest(v_categories) c
    on conflict (journal_id, category_id) do update set is_primary = excluded.is_primary;

  -- Focus & Scope: a new version only when the text changed; history is kept.
  if v_scope is not null and nullif(btrim(v_scope ->> 'focus_scope'), '') is not null then
    select * into v_current_scope from public.journal_scopes where journal_id = v_id and is_current;
    if v_current_scope.id is null or btrim(v_current_scope.focus_scope) <> btrim(v_scope ->> 'focus_scope') then
      insert into public.journal_scopes (journal_id, focus_scope, language, source_url, is_current, verified, verified_by, verified_at, created_by)
      values (
        v_id, btrim(v_scope ->> 'focus_scope'), nullif(v_scope ->> 'language', ''), nullif(v_scope ->> 'source_url', ''),
        true, coalesce((v_scope ->> 'verified')::boolean, false),
        case when coalesce((v_scope ->> 'verified')::boolean, false) then v_uid end,
        case when coalesce((v_scope ->> 'verified')::boolean, false) then now() end,
        v_uid
      );
    else
      update public.journal_scopes set
        language = nullif(v_scope ->> 'language', ''),
        source_url = nullif(v_scope ->> 'source_url', ''),
        verified = coalesce((v_scope ->> 'verified')::boolean, false),
        verified_by = case when coalesce((v_scope ->> 'verified')::boolean, false) then coalesce(verified_by, v_uid) end,
        verified_at = case when coalesce((v_scope ->> 'verified')::boolean, false) then coalesce(verified_at, now()) end
      where id = v_current_scope.id;
    end if;
  end if;

  perform public.refresh_journal_search_document(v_id);
  return v_id;
end;
$$;

create or replace function public.admin_set_journal_status(p_journal_id uuid, p_status text, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Hanya administrator yang dapat mengubah status jurnal.' using errcode = '42501';
  end if;
  if p_status not in ('active', 'inactive') then
    raise exception 'Status jurnal tidak valid.';
  end if;
  if p_status = 'inactive' and coalesce(btrim(p_reason), '') = '' then
    raise exception 'Alasan penonaktifan wajib diisi.';
  end if;
  update public.journals
    set status = p_status::public.journal_status,
        deactivation_reason = case when p_status = 'inactive' then btrim(p_reason) end,
        updated_by = auth.uid()
    where id = p_journal_id and status <> 'merged';
  if not found then
    raise exception 'Jurnal tidak ditemukan atau sudah digabung.';
  end if;
end;
$$;

create or replace function public.admin_set_accreditation_status(
  p_accreditation_id uuid,
  p_status text,
  p_note text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Hanya administrator yang dapat mengubah status akreditasi.' using errcode = '42501';
  end if;
  if p_status not in ('valid', 'superseded', 'revoked', 'under_review') then
    raise exception 'Status akreditasi tidak valid.';
  end if;
  if coalesce(btrim(p_note), '') = '' or char_length(btrim(p_note)) < 5 then
    raise exception 'Catatan perubahan status wajib diisi (minimal 5 karakter).';
  end if;
  update public.journal_accreditations
    set accreditation_status = p_status::public.accreditation_status,
        notes = concat_ws(E'\n', notes, to_char(now() at time zone 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') || ' — ' || btrim(p_note))
    where id = p_accreditation_id;
  if not found then
    raise exception 'Data akreditasi tidak ditemukan.';
  end if;
end;
$$;

revoke execute on function public.admin_save_journal(jsonb) from public, anon;
revoke execute on function public.admin_set_journal_status(uuid, text, text) from public, anon;
revoke execute on function public.admin_set_accreditation_status(uuid, text, text) from public, anon;
grant execute on function public.admin_save_journal(jsonb) to authenticated, service_role;
grant execute on function public.admin_set_journal_status(uuid, text, text) to authenticated, service_role;
grant execute on function public.admin_set_accreditation_status(uuid, text, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Admin list with data-quality filters (journals in every status).
-- ---------------------------------------------------------------------------
create or replace function public.admin_list_journals(
  p_query text default null,
  p_status text default null,
  p_issue text default null,
  p_rank int default null,
  p_sort text default 'name_asc',
  p_limit int default 25,
  p_offset int default 0
)
returns table (
  id uuid,
  name text,
  print_issn text,
  online_issn text,
  publisher text,
  status text,
  accreditation_state text,
  rank smallint,
  decree_number text,
  effective_end date,
  pending_count bigint,
  has_scope boolean,
  scope_verified boolean,
  metadata_verified boolean,
  website_url text,
  apc_status text,
  category_count bigint,
  updated_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_issn text := public.normalize_issn(p_query);
  v_q text := nullif(btrim(p_query), '');
begin
  if not public.is_admin() then
    raise exception 'Hanya administrator.' using errcode = '42501';
  end if;
  return query
  with base as (
    select
      j.id, j.name, j.print_issn, j.online_issn, j.publisher, j.status::text as status,
      coalesce(ca.state, 'none') as accreditation_state,
      ca.rank::smallint as rank, ca.decree_number, ca.effective_end, coalesce(ca.pending_count, 0) as pending_count,
      s.id is not null as has_scope,
      coalesce(s.verified, false) as scope_verified,
      coalesce(m.metadata_verified, false) as metadata_verified,
      m.website_url,
      coalesce(m.apc_status::text, 'unknown') as apc_status,
      (select count(*) from public.journal_category_relations r where r.journal_id = j.id) as category_count,
      j.updated_at
    from public.journals j
    left join public.journal_metadata m on m.journal_id = j.id
    left join public.journal_scopes s on s.journal_id = j.id and s.is_current
    left join public.journal_current_accreditation ca on ca.journal_id = j.id
    where (p_status is null and j.status <> 'merged' or j.status::text = p_status)
      and (
        v_q is null
        or (v_issn is not null and v_issn in (j.print_issn, j.online_issn))
        or j.name ilike '%' || v_q || '%'
        or j.name_normalized like '%' || public.normalize_journal_name(v_q) || '%'
        or coalesce(j.publisher, '') ilike '%' || v_q || '%'
        or exists (select 1 from unnest(j.former_names) f where f ilike '%' || v_q || '%')
      )
      and (p_rank is null or (ca.state = 'accredited' and ca.rank = p_rank))
  )
  select b.*, count(*) over () as total_count
  from base b
  where case p_issue
      when 'no_scope' then not b.has_scope
      when 'scope_unverified' then b.has_scope and not b.scope_verified
      when 'metadata_unverified' then not b.metadata_verified
      when 'no_website' then b.website_url is null
      when 'apc_unknown' then b.apc_status = 'unknown'
      when 'no_category' then b.category_count = 0
      when 'no_accreditation' then b.accreditation_state in ('none', 'unverified')
      when 'period_ended' then b.accreditation_state = 'period_ended'
      when 'conflict' then b.accreditation_state = 'conflict'
      when 'pending' then b.pending_count > 0
      else true
    end
  order by
    case when p_sort = 'name_asc' then b.name end asc,
    case when p_sort = 'updated' then b.updated_at end desc,
    case when p_sort = 'rank' then coalesce(b.rank, 99) end asc,
    b.name asc
  limit least(greatest(coalesce(p_limit, 25), 1), 200)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

create or replace function public.admin_journal_issue_counts()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v jsonb;
begin
  if not public.is_admin() then
    raise exception 'Hanya administrator.' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'total', count(*),
    'no_scope', count(*) filter (where s.id is null),
    'scope_unverified', count(*) filter (where s.id is not null and not s.verified),
    'metadata_unverified', count(*) filter (where not coalesce(m.metadata_verified, false)),
    'no_website', count(*) filter (where m.website_url is null),
    'apc_unknown', count(*) filter (where coalesce(m.apc_status::text, 'unknown') = 'unknown'),
    'no_category', count(*) filter (where not exists (select 1 from public.journal_category_relations r where r.journal_id = j.id)),
    'no_accreditation', count(*) filter (where coalesce(ca.state, 'none') in ('none', 'unverified')),
    'period_ended', count(*) filter (where ca.state = 'period_ended'),
    'conflict', count(*) filter (where ca.state = 'conflict'),
    'pending', count(*) filter (where coalesce(ca.pending_count, 0) > 0)
  ) into v
  from public.journals j
  left join public.journal_metadata m on m.journal_id = j.id
  left join public.journal_scopes s on s.journal_id = j.id and s.is_current
  left join public.journal_current_accreditation ca on ca.journal_id = j.id
  where j.status = 'active';
  return v;
end;
$$;

revoke execute on function public.admin_list_journals(text, text, text, int, text, int, int) from public, anon;
revoke execute on function public.admin_journal_issue_counts() from public, anon;
grant execute on function public.admin_list_journals(text, text, text, int, text, int, int) to authenticated, service_role;
grant execute on function public.admin_journal_issue_counts() to authenticated, service_role;
