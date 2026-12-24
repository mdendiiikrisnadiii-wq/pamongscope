-- =============================================================================
-- PAMONGSCOPE — 0700 Row Level Security, privileges and storage
-- Principle: users read only verified/published data and their own workspace;
-- every write to the official journal/SK database requires an active admin.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Enable RLS everywhere
-- ---------------------------------------------------------------------------
alter table public.application_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.audit_logs enable row level security;
alter table public.user_activity_logs enable row level security;
alter table public.journals enable row level security;
alter table public.journal_metadata enable row level security;
alter table public.journal_sources enable row level security;
alter table public.journal_scopes enable row level security;
alter table public.journal_categories enable row level security;
alter table public.journal_category_relations enable row level security;
alter table public.accreditation_documents enable row level security;
alter table public.accreditation_document_pages enable row level security;
alter table public.accreditation_extraction_jobs enable row level security;
alter table public.accreditation_extraction_records enable row level security;
alter table public.journal_accreditations enable row level security;
alter table public.accreditation_document_journals enable row level security;
alter table public.article_analyses enable row level security;
alter table public.journal_recommendations enable row level security;
alter table public.ai_processing_logs enable row level security;
alter table public.saved_journals enable row level security;
alter table public.comparison_sessions enable row level security;

-- ---------------------------------------------------------------------------
-- Privileges (RLS still applies on top of these)
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant select on public.application_settings to anon;
grant select on public.journal_current_accreditation to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;
grant execute on function public.public_landing_stats() to anon;
grant execute on function public.handle_new_user() to supabase_auth_admin;
grant execute on function public.handle_auth_email_change() to supabase_auth_admin;
grant execute on function public.get_setting(text, jsonb) to supabase_auth_admin;

-- Maintenance-only function
revoke execute on function public.purge_expired_analyses() from authenticated;

-- ---------------------------------------------------------------------------
-- application_settings
-- ---------------------------------------------------------------------------
create policy "settings: public keys readable" on public.application_settings
  for select to anon using (is_public);
create policy "settings: authenticated read" on public.application_settings
  for select to authenticated using (true);
create policy "settings: admin insert" on public.application_settings
  for insert to authenticated with check (public.is_admin());
create policy "settings: admin update" on public.application_settings
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "settings: admin delete" on public.application_settings
  for delete to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------------
-- profiles (sensitive columns additionally guarded by trigger)
-- ---------------------------------------------------------------------------
create policy "profiles: read own or admin" on public.profiles
  for select to authenticated using (id = (select auth.uid()) or public.is_admin());
create policy "profiles: update own or admin" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) or public.is_admin())
  with check (id = (select auth.uid()) or public.is_admin());

-- ---------------------------------------------------------------------------
-- audit & activity
-- ---------------------------------------------------------------------------
create policy "audit: admin read" on public.audit_logs
  for select to authenticated using (public.is_admin());

create policy "activity: read own or admin" on public.user_activity_logs
  for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
create policy "activity: insert own" on public.user_activity_logs
  for insert to authenticated with check (user_id = (select auth.uid()) and public.is_active_user());

-- ---------------------------------------------------------------------------
-- Journal database: active users read active journals; admins manage
-- ---------------------------------------------------------------------------
create policy "journals: read" on public.journals
  for select to authenticated using (public.is_admin() or (status = 'active' and public.is_active_user()));
create policy "journals: admin insert" on public.journals
  for insert to authenticated with check (public.is_admin());
create policy "journals: admin update" on public.journals
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "journal_metadata: read" on public.journal_metadata
  for select to authenticated using (
    public.is_admin() or (public.is_active_user() and exists (
      select 1 from public.journals j where j.id = journal_id and j.status = 'active')));
create policy "journal_metadata: admin insert" on public.journal_metadata
  for insert to authenticated with check (public.is_admin());
create policy "journal_metadata: admin update" on public.journal_metadata
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "journal_sources: read" on public.journal_sources
  for select to authenticated using (
    public.is_admin() or (public.is_active_user() and exists (
      select 1 from public.journals j where j.id = journal_id and j.status = 'active')));
create policy "journal_sources: admin insert" on public.journal_sources
  for insert to authenticated with check (public.is_admin());
create policy "journal_sources: admin update" on public.journal_sources
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "journal_sources: admin delete" on public.journal_sources
  for delete to authenticated using (public.is_admin());

create policy "journal_scopes: read" on public.journal_scopes
  for select to authenticated using (
    public.is_admin() or (public.is_active_user() and exists (
      select 1 from public.journals j where j.id = journal_id and j.status = 'active')));
create policy "journal_scopes: admin insert" on public.journal_scopes
  for insert to authenticated with check (public.is_admin());
create policy "journal_scopes: admin update" on public.journal_scopes
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "journal_categories: read" on public.journal_categories
  for select to authenticated using (public.is_admin() or (is_active and public.is_active_user()));
create policy "journal_categories: admin insert" on public.journal_categories
  for insert to authenticated with check (public.is_admin());
create policy "journal_categories: admin update" on public.journal_categories
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "journal_categories: admin delete" on public.journal_categories
  for delete to authenticated using (public.is_admin());

create policy "journal_category_relations: read" on public.journal_category_relations
  for select to authenticated using (
    public.is_admin() or (public.is_active_user() and exists (
      select 1 from public.journals j where j.id = journal_id and j.status = 'active')));
create policy "journal_category_relations: admin insert" on public.journal_category_relations
  for insert to authenticated with check (public.is_admin());
create policy "journal_category_relations: admin update" on public.journal_category_relations
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "journal_category_relations: admin delete" on public.journal_category_relations
  for delete to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------------
-- SK database: documents become readable only after publication; extraction
-- jobs/records/pages are admin-only; users see verified accreditations only
-- ---------------------------------------------------------------------------
create policy "documents: read" on public.accreditation_documents
  for select to authenticated using (public.is_admin() or (status = 'published' and public.is_active_user()));
create policy "documents: admin insert" on public.accreditation_documents
  for insert to authenticated with check (public.is_admin() and uploaded_by = (select auth.uid()));
create policy "documents: admin update" on public.accreditation_documents
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "document_pages: admin all" on public.accreditation_document_pages
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "extraction_jobs: admin select" on public.accreditation_extraction_jobs
  for select to authenticated using (public.is_admin());
create policy "extraction_jobs: admin insert" on public.accreditation_extraction_jobs
  for insert to authenticated with check (public.is_admin());
create policy "extraction_jobs: admin update" on public.accreditation_extraction_jobs
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "extraction_records: admin select" on public.accreditation_extraction_records
  for select to authenticated using (public.is_admin());
create policy "extraction_records: admin insert" on public.accreditation_extraction_records
  for insert to authenticated with check (public.is_admin());
create policy "extraction_records: admin update" on public.accreditation_extraction_records
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "accreditations: read" on public.journal_accreditations
  for select to authenticated using (
    public.is_admin() or (
      public.is_active_user()
      and verification_status = 'verified'
      and exists (select 1 from public.accreditation_documents d
                  where d.id = accreditation_document_id and d.status = 'published')
      and exists (select 1 from public.journals j where j.id = journal_id and j.status = 'active')));
create policy "accreditations: admin insert" on public.journal_accreditations
  for insert to authenticated with check (public.is_admin());
create policy "accreditations: admin update" on public.journal_accreditations
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "document_journals: read" on public.accreditation_document_journals
  for select to authenticated using (
    public.is_admin() or (public.is_active_user() and exists (
      select 1 from public.accreditation_documents d where d.id = document_id and d.status = 'published')));
create policy "document_journals: admin insert" on public.accreditation_document_journals
  for insert to authenticated with check (public.is_admin());
create policy "document_journals: admin update" on public.accreditation_document_journals
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- AI analysis & workspace: strictly owner-only (admins see aggregates only)
-- ---------------------------------------------------------------------------
create policy "analyses: owner select" on public.article_analyses
  for select to authenticated using (user_id = (select auth.uid()));
create policy "analyses: owner insert" on public.article_analyses
  for insert to authenticated with check (user_id = (select auth.uid()) and public.is_active_user());
create policy "analyses: owner update" on public.article_analyses
  for update to authenticated
  using (user_id = (select auth.uid()) and public.is_active_user())
  with check (user_id = (select auth.uid()));
create policy "analyses: owner delete" on public.article_analyses
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "recommendations: owner select" on public.journal_recommendations
  for select to authenticated using (exists (
    select 1 from public.article_analyses a where a.id = analysis_id and a.user_id = (select auth.uid())));
create policy "recommendations: owner insert" on public.journal_recommendations
  for insert to authenticated with check (public.is_active_user() and exists (
    select 1 from public.article_analyses a where a.id = analysis_id and a.user_id = (select auth.uid())));
create policy "recommendations: owner delete" on public.journal_recommendations
  for delete to authenticated using (exists (
    select 1 from public.article_analyses a where a.id = analysis_id and a.user_id = (select auth.uid())));

create policy "ai_logs: read own or admin" on public.ai_processing_logs
  for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
create policy "ai_logs: insert own" on public.ai_processing_logs
  for insert to authenticated with check (user_id = (select auth.uid()));

create policy "saved: owner select" on public.saved_journals
  for select to authenticated using (user_id = (select auth.uid()));
create policy "saved: owner insert" on public.saved_journals
  for insert to authenticated with check (user_id = (select auth.uid()) and public.is_active_user());
create policy "saved: owner update" on public.saved_journals
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "saved: owner delete" on public.saved_journals
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "comparison: owner select" on public.comparison_sessions
  for select to authenticated using (user_id = (select auth.uid()));
create policy "comparison: owner insert" on public.comparison_sessions
  for insert to authenticated with check (user_id = (select auth.uid()) and public.is_active_user());
create policy "comparison: owner update" on public.comparison_sessions
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "comparison: owner delete" on public.comparison_sessions
  for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Storage buckets (private) and object policies
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('sk-documents', 'sk-documents', false, 52428800, array['application/pdf']),
  ('article-uploads', 'article-uploads', false, 10485760,
   array['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "sk-documents: admin full access" on storage.objects
  for all to authenticated
  using (bucket_id = 'sk-documents' and public.is_admin())
  with check (bucket_id = 'sk-documents' and public.is_admin());

create policy "sk-documents: read published" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'sk-documents'
    and public.is_active_user()
    and exists (select 1 from public.accreditation_documents d where d.storage_path = name and d.status = 'published')
  );

create policy "article-uploads: owner select" on storage.objects
  for select to authenticated
  using (bucket_id = 'article-uploads' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "article-uploads: owner insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'article-uploads'
              and (storage.foldername(name))[1] = (select auth.uid())::text
              and public.is_active_user());
create policy "article-uploads: owner delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'article-uploads' and (storage.foldername(name))[1] = (select auth.uid())::text);
