-- =============================================================================
-- PAMONGSCOPE — 0500 AI analysis & user workspace
-- =============================================================================

-- ---------------------------------------------------------------------------
-- article_analyses: one AI Journal Matcher run (private to its owner)
-- ---------------------------------------------------------------------------
create table public.article_analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 5 and 500),
  abstract text check (char_length(abstract) <= 10000),
  keywords text[] not null default '{}',
  field_of_study text,
  category_ids uuid[] not null default '{}',
  preferences jsonb not null default '{}'::jsonb,
  source_type text not null default 'manual' check (source_type in ('manual', 'pdf', 'docx')),
  source_filename text,
  extracted_text text check (char_length(extracted_text) <= 120000),
  status public.analysis_status not null default 'draft',
  completeness text check (completeness in ('sufficient', 'partial', 'insufficient')),
  missing_information text[] not null default '{}',
  analysis jsonb,
  ai_provider text,
  ai_model text,
  candidate_count int not null default 0,
  scored_count int not null default 0,
  error_message text,
  input_tokens int not null default 0,
  output_tokens int not null default 0,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);

create index article_analyses_user_idx on public.article_analyses (user_id, created_at desc);

create trigger article_analyses_updated_at
  before update on public.article_analyses
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- journal_recommendations: scored candidates from the PAMONGSCOPE database only
-- ---------------------------------------------------------------------------
create table public.journal_recommendations (
  id uuid primary key default gen_random_uuid(),
  analysis_id uuid not null references public.article_analyses (id) on delete cascade,
  journal_id uuid not null references public.journals (id) on delete cascade,
  position int not null,
  total_score numeric(5, 2) check (total_score is null or total_score between 0 and 100),
  match_category text not null check (match_category in (
    'sangat_sesuai', 'sesuai', 'cukup_sesuai', 'kurang_sesuai', 'tidak_dinilai'
  )),
  scope_score numeric(5, 2),
  topic_score numeric(5, 2),
  methodology_score numeric(5, 2),
  keyword_score numeric(5, 2),
  subject_score numeric(5, 2),
  weights jsonb not null,
  explanation text,
  matching_factors text[] not null default '{}',
  mismatch_factors text[] not null default '{}',
  missing_information text[] not null default '{}',
  scope_available boolean not null default true,
  meets_preferences boolean not null default true,
  preference_notes text[] not null default '{}',
  journal_snapshot jsonb,
  created_at timestamptz not null default now(),
  unique (analysis_id, journal_id)
);

create index journal_recommendations_analysis_idx on public.journal_recommendations (analysis_id, position);
create index journal_recommendations_journal_idx on public.journal_recommendations (journal_id);

-- ---------------------------------------------------------------------------
-- ai_processing_logs: every AI call (usage, failures, rate limiting)
-- ---------------------------------------------------------------------------
create table public.ai_processing_logs (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles (id) on delete set null,
  feature text not null check (feature in (
    'sk_extraction', 'article_analysis', 'journal_matching', 'connection_test'
  )),
  reference_id uuid,
  provider text,
  model text,
  status text not null check (status in ('success', 'error', 'refused', 'config_missing', 'rate_limited', 'invalid_output')),
  input_tokens int not null default 0,
  output_tokens int not null default 0,
  duration_ms int,
  error_message text,
  created_at timestamptz not null default now()
);

create index ai_processing_logs_user_idx on public.ai_processing_logs (user_id, created_at desc);
create index ai_processing_logs_created_idx on public.ai_processing_logs (created_at desc);

-- ---------------------------------------------------------------------------
-- saved_journals & comparison_sessions
-- ---------------------------------------------------------------------------
create table public.saved_journals (
  user_id uuid not null references public.profiles (id) on delete cascade,
  journal_id uuid not null references public.journals (id) on delete cascade,
  note text check (char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  primary key (user_id, journal_id)
);

create index saved_journals_journal_idx on public.saved_journals (journal_id);

create table public.comparison_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null default 'Perbandingan',
  journal_ids uuid[] not null default '{}' check (cardinality(journal_ids) <= 5),
  analysis_id uuid references public.article_analyses (id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index comparison_sessions_one_active on public.comparison_sessions (user_id) where is_active;

create trigger comparison_sessions_updated_at
  before update on public.comparison_sessions
  for each row execute function public.set_updated_at();
