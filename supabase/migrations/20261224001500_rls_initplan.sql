-- RLS performance: is_admin() and is_active_user() are SECURITY DEFINER
-- functions, so the planner cannot inline them and calls them once per row of
-- every table a query touches. Wrapped in a scalar subquery they run once per
-- statement (an InitPlan). auth.uid() is constant within a statement, so the
-- result is identical. Measured on a 2,700-journal database, the journal search
-- spent most of its time in these calls.

alter policy "document_journals: admin insert" on public.accreditation_document_journals
  with check ((select public.is_admin()));

alter policy "document_journals: admin update" on public.accreditation_document_journals
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

alter policy "document_journals: read" on public.accreditation_document_journals
  using (((select public.is_admin()) OR ((select public.is_active_user()) AND (EXISTS ( SELECT 1
   FROM public.accreditation_documents d
  WHERE ((d.id = accreditation_document_journals.document_id) AND (d.status = 'published'::public.document_status)))))));

alter policy "document_pages: admin all" on public.accreditation_document_pages
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

alter policy "documents: admin insert" on public.accreditation_documents
  with check (((select public.is_admin()) AND (uploaded_by = ( SELECT auth.uid() AS uid))));

alter policy "documents: admin update" on public.accreditation_documents
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

alter policy "documents: read" on public.accreditation_documents
  using (((select public.is_admin()) OR ((status = 'published'::public.document_status) AND (select public.is_active_user()))));

alter policy "extraction_jobs: admin insert" on public.accreditation_extraction_jobs
  with check ((select public.is_admin()));

alter policy "extraction_jobs: admin select" on public.accreditation_extraction_jobs
  using ((select public.is_admin()));

alter policy "extraction_jobs: admin update" on public.accreditation_extraction_jobs
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

alter policy "extraction_records: admin insert" on public.accreditation_extraction_records
  with check ((select public.is_admin()));

alter policy "extraction_records: admin select" on public.accreditation_extraction_records
  using ((select public.is_admin()));

alter policy "extraction_records: admin update" on public.accreditation_extraction_records
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

alter policy "ai_logs: read own or admin" on public.ai_processing_logs
  using (((user_id = ( SELECT auth.uid() AS uid)) OR (select public.is_admin())));

alter policy "settings: admin delete" on public.application_settings
  using ((select public.is_admin()));

alter policy "settings: admin insert" on public.application_settings
  with check ((select public.is_admin()));

alter policy "settings: admin update" on public.application_settings
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

alter policy "analyses: owner insert" on public.article_analyses
  with check (((user_id = ( SELECT auth.uid() AS uid)) AND (select public.is_active_user())));

alter policy "analyses: owner update" on public.article_analyses
  using (((user_id = ( SELECT auth.uid() AS uid)) AND (select public.is_active_user())))
  with check ((user_id = ( SELECT auth.uid() AS uid)));

alter policy "audit: admin read" on public.audit_logs
  using ((select public.is_admin()));

alter policy "comparison: owner insert" on public.comparison_sessions
  with check (((user_id = ( SELECT auth.uid() AS uid)) AND (select public.is_active_user())));

alter policy "accreditations: admin insert" on public.journal_accreditations
  with check ((select public.is_admin()));

alter policy "accreditations: admin update" on public.journal_accreditations
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

alter policy "accreditations: read" on public.journal_accreditations
  using (((select public.is_admin()) OR ((select public.is_active_user()) AND (verification_status = 'verified'::public.verification_status) AND (EXISTS ( SELECT 1
   FROM public.accreditation_documents d
  WHERE ((d.id = journal_accreditations.accreditation_document_id) AND (d.status = 'published'::public.document_status)))) AND (EXISTS ( SELECT 1
   FROM public.journals j
  WHERE ((j.id = journal_accreditations.journal_id) AND (j.status = 'active'::public.journal_status)))))));

alter policy "journal_categories: admin delete" on public.journal_categories
  using ((select public.is_admin()));

alter policy "journal_categories: admin insert" on public.journal_categories
  with check ((select public.is_admin()));

alter policy "journal_categories: admin update" on public.journal_categories
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

alter policy "journal_categories: read" on public.journal_categories
  using (((select public.is_admin()) OR (is_active AND (select public.is_active_user()))));

alter policy "journal_category_relations: admin delete" on public.journal_category_relations
  using ((select public.is_admin()));

alter policy "journal_category_relations: admin insert" on public.journal_category_relations
  with check ((select public.is_admin()));

alter policy "journal_category_relations: admin update" on public.journal_category_relations
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

alter policy "journal_category_relations: read" on public.journal_category_relations
  using (((select public.is_admin()) OR ((select public.is_active_user()) AND (EXISTS ( SELECT 1
   FROM public.journals j
  WHERE ((j.id = journal_category_relations.journal_id) AND (j.status = 'active'::public.journal_status)))))));

alter policy "journal_metadata: admin insert" on public.journal_metadata
  with check ((select public.is_admin()));

alter policy "journal_metadata: admin update" on public.journal_metadata
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

alter policy "journal_metadata: read" on public.journal_metadata
  using (((select public.is_admin()) OR ((select public.is_active_user()) AND (EXISTS ( SELECT 1
   FROM public.journals j
  WHERE ((j.id = journal_metadata.journal_id) AND (j.status = 'active'::public.journal_status)))))));

alter policy "recommendations: owner insert" on public.journal_recommendations
  with check (((select public.is_active_user()) AND (EXISTS ( SELECT 1
   FROM public.article_analyses a
  WHERE ((a.id = journal_recommendations.analysis_id) AND (a.user_id = ( SELECT auth.uid() AS uid)))))));

alter policy "journal_scopes: admin insert" on public.journal_scopes
  with check ((select public.is_admin()));

alter policy "journal_scopes: admin update" on public.journal_scopes
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

alter policy "journal_scopes: read" on public.journal_scopes
  using (((select public.is_admin()) OR ((select public.is_active_user()) AND (EXISTS ( SELECT 1
   FROM public.journals j
  WHERE ((j.id = journal_scopes.journal_id) AND (j.status = 'active'::public.journal_status)))))));

alter policy "journal_sources: admin delete" on public.journal_sources
  using ((select public.is_admin()));

alter policy "journal_sources: admin insert" on public.journal_sources
  with check ((select public.is_admin()));

alter policy "journal_sources: admin update" on public.journal_sources
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

alter policy "journal_sources: read" on public.journal_sources
  using (((select public.is_admin()) OR ((select public.is_active_user()) AND (EXISTS ( SELECT 1
   FROM public.journals j
  WHERE ((j.id = journal_sources.journal_id) AND (j.status = 'active'::public.journal_status)))))));

alter policy "journals: admin insert" on public.journals
  with check ((select public.is_admin()));

alter policy "journals: admin update" on public.journals
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

alter policy "journals: read" on public.journals
  using (((select public.is_admin()) OR ((status = 'active'::public.journal_status) AND (select public.is_active_user()))));

alter policy "profiles: read own or admin" on public.profiles
  using (((id = ( SELECT auth.uid() AS uid)) OR (select public.is_admin())));

alter policy "profiles: update own or admin" on public.profiles
  using (((id = ( SELECT auth.uid() AS uid)) OR (select public.is_admin())))
  with check (((id = ( SELECT auth.uid() AS uid)) OR (select public.is_admin())));

alter policy "saved: owner insert" on public.saved_journals
  with check (((user_id = ( SELECT auth.uid() AS uid)) AND (select public.is_active_user())));

alter policy "activity: insert own" on public.user_activity_logs
  with check (((user_id = ( SELECT auth.uid() AS uid)) AND (select public.is_active_user())));

alter policy "activity: read own or admin" on public.user_activity_logs
  using (((user_id = ( SELECT auth.uid() AS uid)) OR (select public.is_admin())));

alter policy "article-uploads: owner insert" on storage.objects
  with check (((bucket_id = 'article-uploads'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text) AND (select public.is_active_user())));

alter policy "sk-documents: admin full access" on storage.objects
  using (((bucket_id = 'sk-documents'::text) AND (select public.is_admin())))
  with check (((bucket_id = 'sk-documents'::text) AND (select public.is_admin())));

alter policy "sk-documents: read published" on storage.objects
  using (((bucket_id = 'sk-documents'::text) AND (select public.is_active_user()) AND (EXISTS ( SELECT 1
   FROM public.accreditation_documents d
  WHERE ((d.storage_path = objects.name) AND (d.status = 'published'::public.document_status))))));
