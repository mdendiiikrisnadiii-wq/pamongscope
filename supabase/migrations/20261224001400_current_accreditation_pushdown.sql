-- journal_current_accreditation: same definition, with the two shared CTEs
-- marked NOT MATERIALIZED. Materialized CTEs kept a journal_id filter from
-- reaching the base tables, so looking up one journal scanned every
-- accreditation; per-row callers (flag refresh over a 2,700-row decree, journal
-- pages) became quadratic. Inlined, the planner pushes journal_id down to the
-- indexes, and full scans (journal search) stay set-based.

create or replace view public.journal_current_accreditation
with (security_invoker = true) as
with verified as not materialized (
  select ja.*, d.decree_number as doc_decree_number, d.decree_date as doc_decree_date, d.internal_number
  from public.journal_accreditations ja
  join public.accreditation_documents d on d.id = ja.accreditation_document_id
  where ja.verification_status = 'verified'
    and ja.accreditation_status = 'valid'
    and d.status = 'published'
),
covering as not materialized (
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
