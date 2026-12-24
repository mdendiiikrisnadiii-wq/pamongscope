-- search_journals as PL/pgSQL. A SQL-language function is planned with its
-- arguments as generic parameters, so filters such as "p_ranks is null or ..."
-- cannot be simplified and the planner chose nested loops over the
-- accreditation view; on 2,700 journals an unfiltered search took minutes.
-- PL/pgSQL plans the query with the actual argument values (custom plans).
-- The query itself is unchanged.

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
language plpgsql
stable
security invoker
set search_path = ''
as $$
#variable_conflict use_column
begin
  return query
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
end;
$$;
