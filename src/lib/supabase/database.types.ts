
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "accreditation_document_journals": {
                  Row: {
                    "created_at": string,"document_id": string,"extraction_record_id": string | null,"id": string,"journal_id": string,"listed_name": string | null,"listed_rank": number | null,"source_page": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"document_id": string,"extraction_record_id"?: string | null,"id"?: string,"journal_id": string,"listed_name"?: string | null,"listed_rank"?: number | null,"source_page"?: number | null
                  }
                  Update: {
                    "created_at"?: string,"document_id"?: string,"extraction_record_id"?: string | null,"id"?: string,"journal_id"?: string,"listed_name"?: string | null,"listed_rank"?: number | null,"source_page"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "accreditation_document_journals_document_id_fkey"
      columns: ["document_id"]
isOneToOne: false
      referencedRelation: "accreditation_documents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "accreditation_document_journals_extraction_record_id_fkey"
      columns: ["extraction_record_id"]
isOneToOne: false
      referencedRelation: "accreditation_extraction_records"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "accreditation_document_journals_journal_id_fkey"
      columns: ["journal_id"]
isOneToOne: false
      referencedRelation: "journal_current_accreditation"
      referencedColumns: ["journal_id"]
    },{
      foreignKeyName: "accreditation_document_journals_journal_id_fkey"
      columns: ["journal_id"]
isOneToOne: false
      referencedRelation: "journals"
      referencedColumns: ["id"]
    }
                  ]
                },"accreditation_document_pages": {
                  Row: {
                    "char_count": number,"created_at": string,"document_id": string,"extraction_method": string,"needs_ocr": boolean,"page_number": number,"text_content": string
                  }
                  ComputedFields: never
                  Insert: {
                    "char_count"?: number,"created_at"?: string,"document_id": string,"extraction_method"?: string,"needs_ocr"?: boolean,"page_number": number,"text_content"?: string
                  }
                  Update: {
                    "char_count"?: number,"created_at"?: string,"document_id"?: string,"extraction_method"?: string,"needs_ocr"?: boolean,"page_number"?: number,"text_content"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "accreditation_document_pages_document_id_fkey"
      columns: ["document_id"]
isOneToOne: false
      referencedRelation: "accreditation_documents"
      referencedColumns: ["id"]
    }
                  ]
                },"accreditation_documents": {
                  Row: {
                    "decree_date": string | null,"decree_number": string | null,"decree_subject": string | null,"document_type": Database["public"]['Enums']["document_type"],"file_name": string,"file_size": number,"id": string,"internal_number": string,"issuing_authority": string | null,"legal_basis": string | null,"mime_type": string,"notes": string | null,"page_count": number | null,"period_label": string | null,"publish_report": Json | null,"published_at": string | null,"published_by": string | null,"rejected_reason": string | null,"related_document_id": string | null,"relation_type": string | null,"scanned_page_count": number,"sha256": string | null,"status": Database["public"]['Enums']["document_status"],"storage_path": string,"title": string | null,"updated_at": string,"uploaded_at": string,"uploaded_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "decree_date"?: string | null,"decree_number"?: string | null,"decree_subject"?: string | null,"document_type"?: Database["public"]['Enums']["document_type"],"file_name": string,"file_size": number,"id"?: string,"internal_number"?: string,"issuing_authority"?: string | null,"legal_basis"?: string | null,"mime_type": string,"notes"?: string | null,"page_count"?: number | null,"period_label"?: string | null,"publish_report"?: Json | null,"published_at"?: string | null,"published_by"?: string | null,"rejected_reason"?: string | null,"related_document_id"?: string | null,"relation_type"?: string | null,"scanned_page_count"?: number,"sha256"?: string | null,"status"?: Database["public"]['Enums']["document_status"],"storage_path": string,"title"?: string | null,"updated_at"?: string,"uploaded_at"?: string,"uploaded_by"?: string | null
                  }
                  Update: {
                    "decree_date"?: string | null,"decree_number"?: string | null,"decree_subject"?: string | null,"document_type"?: Database["public"]['Enums']["document_type"],"file_name"?: string,"file_size"?: number,"id"?: string,"internal_number"?: string,"issuing_authority"?: string | null,"legal_basis"?: string | null,"mime_type"?: string,"notes"?: string | null,"page_count"?: number | null,"period_label"?: string | null,"publish_report"?: Json | null,"published_at"?: string | null,"published_by"?: string | null,"rejected_reason"?: string | null,"related_document_id"?: string | null,"relation_type"?: string | null,"scanned_page_count"?: number,"sha256"?: string | null,"status"?: Database["public"]['Enums']["document_status"],"storage_path"?: string,"title"?: string | null,"updated_at"?: string,"uploaded_at"?: string,"uploaded_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "accreditation_documents_published_by_fkey"
      columns: ["published_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "accreditation_documents_related_document_id_fkey"
      columns: ["related_document_id"]
isOneToOne: false
      referencedRelation: "accreditation_documents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "accreditation_documents_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"accreditation_extraction_jobs": {
                  Row: {
                    "ai_model": string | null,"ai_provider": string | null,"chunk_plan": NonNullable<Json>,"chunks_done": number,"chunks_total": number,"created_at": string,"created_by": string | null,"document_id": string,"document_meta": Json | null,"error_message": string | null,"finished_at": string | null,"id": string,"input_tokens": number,"is_demo": boolean,"journals_detected": number,"method": string | null,"output_tokens": number,"pages_total": number,"started_at": string | null,"status": Database["public"]['Enums']["extraction_job_status"],"updated_at": string,"warnings": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_model"?: string | null,"ai_provider"?: string | null,"chunk_plan"?: NonNullable<Json>,"chunks_done"?: number,"chunks_total"?: number,"created_at"?: string,"created_by"?: string | null,"document_id": string,"document_meta"?: Json | null,"error_message"?: string | null,"finished_at"?: string | null,"id"?: string,"input_tokens"?: number,"is_demo"?: boolean,"journals_detected"?: number,"method"?: string | null,"output_tokens"?: number,"pages_total"?: number,"started_at"?: string | null,"status"?: Database["public"]['Enums']["extraction_job_status"],"updated_at"?: string,"warnings"?: (string)[]
                  }
                  Update: {
                    "ai_model"?: string | null,"ai_provider"?: string | null,"chunk_plan"?: NonNullable<Json>,"chunks_done"?: number,"chunks_total"?: number,"created_at"?: string,"created_by"?: string | null,"document_id"?: string,"document_meta"?: Json | null,"error_message"?: string | null,"finished_at"?: string | null,"id"?: string,"input_tokens"?: number,"is_demo"?: boolean,"journals_detected"?: number,"method"?: string | null,"output_tokens"?: number,"pages_total"?: number,"started_at"?: string | null,"status"?: Database["public"]['Enums']["extraction_job_status"],"updated_at"?: string,"warnings"?: (string)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "accreditation_extraction_jobs_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "accreditation_extraction_jobs_document_id_fkey"
      columns: ["document_id"]
isOneToOne: false
      referencedRelation: "accreditation_documents"
      referencedColumns: ["id"]
    }
                  ]
                },"accreditation_extraction_records": {
                  Row: {
                    "accreditation_note": string | null,"accreditation_type": string | null,"ai_flags": (string)[],"applied_accreditation_id": string | null,"applied_at": string | null,"applied_journal_id": string | null,"chunk_index": number,"comparison": Json | null,"confidence": number | null,"created_at": string,"document_id": string,"effective_end": string | null,"effective_start": string | null,"end_issue": string | null,"end_volume": string | null,"end_year": number | null,"evidence_text": string | null,"extraction_source": string,"field_confidence": Json | null,"flags": (string)[],"id": string,"insert_seq": number,"is_edited": boolean,"issue": string | null,"job_id": string,"journal_name": string | null,"match_method": string | null,"matched_journal_id": string | null,"name_resolution": string,"online_issn": string | null,"original_values": Json | null,"previous_rank": number | null,"print_issn": string | null,"publisher": string | null,"rank": number | null,"review_status": Database["public"]['Enums']["record_review_status"],"reviewed_at": string | null,"reviewed_by": string | null,"reviewer_note": string | null,"row_number": string | null,"source_page": number | null,"start_year": number | null,"supersede_previous": boolean,"updated_at": string,"volume": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accreditation_note"?: string | null,"accreditation_type"?: string | null,"ai_flags"?: (string)[],"applied_accreditation_id"?: string | null,"applied_at"?: string | null,"applied_journal_id"?: string | null,"chunk_index"?: number,"comparison"?: Json | null,"confidence"?: number | null,"created_at"?: string,"document_id": string,"effective_end"?: string | null,"effective_start"?: string | null,"end_issue"?: string | null,"end_volume"?: string | null,"end_year"?: number | null,"evidence_text"?: string | null,"extraction_source"?: string,"field_confidence"?: Json | null,"flags"?: (string)[],"id"?: string,"insert_seq"?: number,"is_edited"?: boolean,"issue"?: string | null,"job_id": string,"journal_name"?: string | null,"match_method"?: string | null,"matched_journal_id"?: string | null,"name_resolution"?: string,"online_issn"?: string | null,"original_values"?: Json | null,"previous_rank"?: number | null,"print_issn"?: string | null,"publisher"?: string | null,"rank"?: number | null,"review_status"?: Database["public"]['Enums']["record_review_status"],"reviewed_at"?: string | null,"reviewed_by"?: string | null,"reviewer_note"?: string | null,"row_number"?: string | null,"source_page"?: number | null,"start_year"?: number | null,"supersede_previous"?: boolean,"updated_at"?: string,"volume"?: string | null
                  }
                  Update: {
                    "accreditation_note"?: string | null,"accreditation_type"?: string | null,"ai_flags"?: (string)[],"applied_accreditation_id"?: string | null,"applied_at"?: string | null,"applied_journal_id"?: string | null,"chunk_index"?: number,"comparison"?: Json | null,"confidence"?: number | null,"created_at"?: string,"document_id"?: string,"effective_end"?: string | null,"effective_start"?: string | null,"end_issue"?: string | null,"end_volume"?: string | null,"end_year"?: number | null,"evidence_text"?: string | null,"extraction_source"?: string,"field_confidence"?: Json | null,"flags"?: (string)[],"id"?: string,"insert_seq"?: number,"is_edited"?: boolean,"issue"?: string | null,"job_id"?: string,"journal_name"?: string | null,"match_method"?: string | null,"matched_journal_id"?: string | null,"name_resolution"?: string,"online_issn"?: string | null,"original_values"?: Json | null,"previous_rank"?: number | null,"print_issn"?: string | null,"publisher"?: string | null,"rank"?: number | null,"review_status"?: Database["public"]['Enums']["record_review_status"],"reviewed_at"?: string | null,"reviewed_by"?: string | null,"reviewer_note"?: string | null,"row_number"?: string | null,"source_page"?: number | null,"start_year"?: number | null,"supersede_previous"?: boolean,"updated_at"?: string,"volume"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "accreditation_extraction_records_applied_journal_id_fkey"
      columns: ["applied_journal_id"]
isOneToOne: false
      referencedRelation: "journal_current_accreditation"
      referencedColumns: ["journal_id"]
    },{
      foreignKeyName: "accreditation_extraction_records_applied_journal_id_fkey"
      columns: ["applied_journal_id"]
isOneToOne: false
      referencedRelation: "journals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "accreditation_extraction_records_document_id_fkey"
      columns: ["document_id"]
isOneToOne: false
      referencedRelation: "accreditation_documents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "accreditation_extraction_records_job_id_fkey"
      columns: ["job_id"]
isOneToOne: false
      referencedRelation: "accreditation_extraction_jobs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "accreditation_extraction_records_matched_journal_id_fkey"
      columns: ["matched_journal_id"]
isOneToOne: false
      referencedRelation: "journal_current_accreditation"
      referencedColumns: ["journal_id"]
    },{
      foreignKeyName: "accreditation_extraction_records_matched_journal_id_fkey"
      columns: ["matched_journal_id"]
isOneToOne: false
      referencedRelation: "journals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "accreditation_extraction_records_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "extraction_records_applied_accreditation_fk"
      columns: ["applied_accreditation_id"]
isOneToOne: false
      referencedRelation: "journal_accreditations"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_processing_logs": {
                  Row: {
                    "created_at": string,"duration_ms": number | null,"error_message": string | null,"feature": string,"id": number,"input_tokens": number,"model": string | null,"output_tokens": number,"provider": string | null,"reference_id": string | null,"status": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"duration_ms"?: number | null,"error_message"?: string | null,"feature": string,"id"?: never,"input_tokens"?: number,"model"?: string | null,"output_tokens"?: number,"provider"?: string | null,"reference_id"?: string | null,"status": string,"user_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"duration_ms"?: number | null,"error_message"?: string | null,"feature"?: string,"id"?: never,"input_tokens"?: number,"model"?: string | null,"output_tokens"?: number,"provider"?: string | null,"reference_id"?: string | null,"status"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_processing_logs_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"application_settings": {
                  Row: {
                    "description": string | null,"is_public": boolean,"key": string,"updated_at": string,"updated_by": string | null,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "description"?: string | null,"is_public"?: boolean,"key": string,"updated_at"?: string,"updated_by"?: string | null,"value": NonNullable<Json>
                  }
                  Update: {
                    "description"?: string | null,"is_public"?: boolean,"key"?: string,"updated_at"?: string,"updated_by"?: string | null,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"article_analyses": {
                  Row: {
                    "abstract": string | null,"ai_model": string | null,"ai_provider": string | null,"analysis": Json | null,"candidate_count": number,"category_ids": (string)[],"completed_at": string | null,"completeness": string | null,"created_at": string,"error_message": string | null,"extracted_text": string | null,"field_of_study": string | null,"id": string,"input_tokens": number,"is_demo": boolean,"keywords": (string)[],"missing_information": (string)[],"output_tokens": number,"preferences": NonNullable<Json>,"scored_count": number,"source_filename": string | null,"source_type": string,"status": Database["public"]['Enums']["analysis_status"],"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "abstract"?: string | null,"ai_model"?: string | null,"ai_provider"?: string | null,"analysis"?: Json | null,"candidate_count"?: number,"category_ids"?: (string)[],"completed_at"?: string | null,"completeness"?: string | null,"created_at"?: string,"error_message"?: string | null,"extracted_text"?: string | null,"field_of_study"?: string | null,"id"?: string,"input_tokens"?: number,"is_demo"?: boolean,"keywords"?: (string)[],"missing_information"?: (string)[],"output_tokens"?: number,"preferences"?: NonNullable<Json>,"scored_count"?: number,"source_filename"?: string | null,"source_type"?: string,"status"?: Database["public"]['Enums']["analysis_status"],"title": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "abstract"?: string | null,"ai_model"?: string | null,"ai_provider"?: string | null,"analysis"?: Json | null,"candidate_count"?: number,"category_ids"?: (string)[],"completed_at"?: string | null,"completeness"?: string | null,"created_at"?: string,"error_message"?: string | null,"extracted_text"?: string | null,"field_of_study"?: string | null,"id"?: string,"input_tokens"?: number,"is_demo"?: boolean,"keywords"?: (string)[],"missing_information"?: (string)[],"output_tokens"?: number,"preferences"?: NonNullable<Json>,"scored_count"?: number,"source_filename"?: string | null,"source_type"?: string,"status"?: Database["public"]['Enums']["analysis_status"],"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "article_analyses_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_logs": {
                  Row: {
                    "action": string,"actor_id": string | null,"changed_fields": (string)[] | null,"context": Json | null,"created_at": string,"id": number,"new_data": Json | null,"old_data": Json | null,"record_id": string | null,"table_name": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"changed_fields"?: (string)[] | null,"context"?: Json | null,"created_at"?: string,"id"?: never,"new_data"?: Json | null,"old_data"?: Json | null,"record_id"?: string | null,"table_name"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"changed_fields"?: (string)[] | null,"context"?: Json | null,"created_at"?: string,"id"?: never,"new_data"?: Json | null,"old_data"?: Json | null,"record_id"?: string | null,"table_name"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"comparison_sessions": {
                  Row: {
                    "analysis_id": string | null,"created_at": string,"id": string,"is_active": boolean,"journal_ids": (string)[],"name": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "analysis_id"?: string | null,"created_at"?: string,"id"?: string,"is_active"?: boolean,"journal_ids"?: (string)[],"name"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "analysis_id"?: string | null,"created_at"?: string,"id"?: string,"is_active"?: boolean,"journal_ids"?: (string)[],"name"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "comparison_sessions_analysis_id_fkey"
      columns: ["analysis_id"]
isOneToOne: false
      referencedRelation: "article_analyses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "comparison_sessions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"journal_accreditations": {
                  Row: {
                    "accreditation_document_id": string,"accreditation_status": Database["public"]['Enums']["accreditation_status"],"accreditation_type": string | null,"created_at": string,"created_by": string | null,"decree_date": string | null,"decree_number": string | null,"effective_end": string | null,"effective_start": string | null,"end_issue": string | null,"end_volume": string | null,"end_year": number | null,"extraction_record_id": string | null,"id": string,"issue": string | null,"journal_id": string,"notes": string | null,"previous_rank": number | null,"rank": number,"source_page": number | null,"start_year": number | null,"superseded_by": string | null,"updated_at": string,"verification_status": Database["public"]['Enums']["verification_status"],"verified_at": string | null,"verified_by": string | null,"volume": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accreditation_document_id": string,"accreditation_status"?: Database["public"]['Enums']["accreditation_status"],"accreditation_type"?: string | null,"created_at"?: string,"created_by"?: string | null,"decree_date"?: string | null,"decree_number"?: string | null,"effective_end"?: string | null,"effective_start"?: string | null,"end_issue"?: string | null,"end_volume"?: string | null,"end_year"?: number | null,"extraction_record_id"?: string | null,"id"?: string,"issue"?: string | null,"journal_id": string,"notes"?: string | null,"previous_rank"?: number | null,"rank": number,"source_page"?: number | null,"start_year"?: number | null,"superseded_by"?: string | null,"updated_at"?: string,"verification_status"?: Database["public"]['Enums']["verification_status"],"verified_at"?: string | null,"verified_by"?: string | null,"volume"?: string | null
                  }
                  Update: {
                    "accreditation_document_id"?: string,"accreditation_status"?: Database["public"]['Enums']["accreditation_status"],"accreditation_type"?: string | null,"created_at"?: string,"created_by"?: string | null,"decree_date"?: string | null,"decree_number"?: string | null,"effective_end"?: string | null,"effective_start"?: string | null,"end_issue"?: string | null,"end_volume"?: string | null,"end_year"?: number | null,"extraction_record_id"?: string | null,"id"?: string,"issue"?: string | null,"journal_id"?: string,"notes"?: string | null,"previous_rank"?: number | null,"rank"?: number,"source_page"?: number | null,"start_year"?: number | null,"superseded_by"?: string | null,"updated_at"?: string,"verification_status"?: Database["public"]['Enums']["verification_status"],"verified_at"?: string | null,"verified_by"?: string | null,"volume"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "journal_accreditations_accreditation_document_id_fkey"
      columns: ["accreditation_document_id"]
isOneToOne: false
      referencedRelation: "accreditation_documents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "journal_accreditations_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "journal_accreditations_extraction_record_id_fkey"
      columns: ["extraction_record_id"]
isOneToOne: false
      referencedRelation: "accreditation_extraction_records"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "journal_accreditations_journal_id_fkey"
      columns: ["journal_id"]
isOneToOne: false
      referencedRelation: "journal_current_accreditation"
      referencedColumns: ["journal_id"]
    },{
      foreignKeyName: "journal_accreditations_journal_id_fkey"
      columns: ["journal_id"]
isOneToOne: false
      referencedRelation: "journals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "journal_accreditations_superseded_by_fkey"
      columns: ["superseded_by"]
isOneToOne: false
      referencedRelation: "journal_accreditations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "journal_accreditations_verified_by_fkey"
      columns: ["verified_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"journal_categories": {
                  Row: {
                    "created_at": string,"description": string | null,"id": string,"is_active": boolean,"keywords": (string)[],"name": string,"slug": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"is_active"?: boolean,"keywords"?: (string)[],"name": string,"slug": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"is_active"?: boolean,"keywords"?: (string)[],"name"?: string,"slug"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"journal_category_relations": {
                  Row: {
                    "category_id": string,"created_at": string,"is_primary": boolean,"journal_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id": string,"created_at"?: string,"is_primary"?: boolean,"journal_id": string
                  }
                  Update: {
                    "category_id"?: string,"created_at"?: string,"is_primary"?: boolean,"journal_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "journal_category_relations_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "journal_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "journal_category_relations_journal_id_fkey"
      columns: ["journal_id"]
isOneToOne: false
      referencedRelation: "journal_current_accreditation"
      referencedColumns: ["journal_id"]
    },{
      foreignKeyName: "journal_category_relations_journal_id_fkey"
      columns: ["journal_id"]
isOneToOne: false
      referencedRelation: "journals"
      referencedColumns: ["id"]
    }
                  ]
                },"journal_metadata": {
                  Row: {
                    "apc_amount": number | null,"apc_currency": string,"apc_notes": string | null,"apc_status": Database["public"]['Enums']["apc_status"],"article_types": (string)[],"author_guidelines_url": string | null,"editorial_email": string | null,"first_published_year": number | null,"indexing": (string)[],"issues_per_year": number | null,"journal_id": string,"keywords": (string)[],"languages": (string)[],"logo_url": string | null,"metadata_verified": boolean,"metadata_verified_at": string | null,"metadata_verified_by": string | null,"publication_frequency": string | null,"subject_areas": (string)[],"submission_url": string | null,"template_url": string | null,"updated_at": string,"updated_by": string | null,"website_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "apc_amount"?: number | null,"apc_currency"?: string,"apc_notes"?: string | null,"apc_status"?: Database["public"]['Enums']["apc_status"],"article_types"?: (string)[],"author_guidelines_url"?: string | null,"editorial_email"?: string | null,"first_published_year"?: number | null,"indexing"?: (string)[],"issues_per_year"?: number | null,"journal_id": string,"keywords"?: (string)[],"languages"?: (string)[],"logo_url"?: string | null,"metadata_verified"?: boolean,"metadata_verified_at"?: string | null,"metadata_verified_by"?: string | null,"publication_frequency"?: string | null,"subject_areas"?: (string)[],"submission_url"?: string | null,"template_url"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"website_url"?: string | null
                  }
                  Update: {
                    "apc_amount"?: number | null,"apc_currency"?: string,"apc_notes"?: string | null,"apc_status"?: Database["public"]['Enums']["apc_status"],"article_types"?: (string)[],"author_guidelines_url"?: string | null,"editorial_email"?: string | null,"first_published_year"?: number | null,"indexing"?: (string)[],"issues_per_year"?: number | null,"journal_id"?: string,"keywords"?: (string)[],"languages"?: (string)[],"logo_url"?: string | null,"metadata_verified"?: boolean,"metadata_verified_at"?: string | null,"metadata_verified_by"?: string | null,"publication_frequency"?: string | null,"subject_areas"?: (string)[],"submission_url"?: string | null,"template_url"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"website_url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "journal_metadata_journal_id_fkey"
      columns: ["journal_id"]
isOneToOne: true
      referencedRelation: "journal_current_accreditation"
      referencedColumns: ["journal_id"]
    },{
      foreignKeyName: "journal_metadata_journal_id_fkey"
      columns: ["journal_id"]
isOneToOne: true
      referencedRelation: "journals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "journal_metadata_metadata_verified_by_fkey"
      columns: ["metadata_verified_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "journal_metadata_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"journal_recommendations": {
                  Row: {
                    "analysis_id": string,"created_at": string,"explanation": string | null,"id": string,"journal_id": string,"journal_snapshot": Json | null,"keyword_score": number | null,"match_category": string,"matching_factors": (string)[],"meets_preferences": boolean,"methodology_score": number | null,"mismatch_factors": (string)[],"missing_information": (string)[],"position": number,"preference_notes": (string)[],"scope_available": boolean,"scope_score": number | null,"subject_score": number | null,"topic_score": number | null,"total_score": number | null,"weights": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "analysis_id": string,"created_at"?: string,"explanation"?: string | null,"id"?: string,"journal_id": string,"journal_snapshot"?: Json | null,"keyword_score"?: number | null,"match_category": string,"matching_factors"?: (string)[],"meets_preferences"?: boolean,"methodology_score"?: number | null,"mismatch_factors"?: (string)[],"missing_information"?: (string)[],"position": number,"preference_notes"?: (string)[],"scope_available"?: boolean,"scope_score"?: number | null,"subject_score"?: number | null,"topic_score"?: number | null,"total_score"?: number | null,"weights": NonNullable<Json>
                  }
                  Update: {
                    "analysis_id"?: string,"created_at"?: string,"explanation"?: string | null,"id"?: string,"journal_id"?: string,"journal_snapshot"?: Json | null,"keyword_score"?: number | null,"match_category"?: string,"matching_factors"?: (string)[],"meets_preferences"?: boolean,"methodology_score"?: number | null,"mismatch_factors"?: (string)[],"missing_information"?: (string)[],"position"?: number,"preference_notes"?: (string)[],"scope_available"?: boolean,"scope_score"?: number | null,"subject_score"?: number | null,"topic_score"?: number | null,"total_score"?: number | null,"weights"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "journal_recommendations_analysis_id_fkey"
      columns: ["analysis_id"]
isOneToOne: false
      referencedRelation: "article_analyses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "journal_recommendations_journal_id_fkey"
      columns: ["journal_id"]
isOneToOne: false
      referencedRelation: "journal_current_accreditation"
      referencedColumns: ["journal_id"]
    },{
      foreignKeyName: "journal_recommendations_journal_id_fkey"
      columns: ["journal_id"]
isOneToOne: false
      referencedRelation: "journals"
      referencedColumns: ["id"]
    }
                  ]
                },"journal_scopes": {
                  Row: {
                    "created_at": string,"created_by": string | null,"focus_scope": string,"id": string,"is_current": boolean,"journal_id": string,"language": string | null,"source_id": string | null,"source_url": string | null,"verified": boolean,"verified_at": string | null,"verified_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"focus_scope": string,"id"?: string,"is_current"?: boolean,"journal_id": string,"language"?: string | null,"source_id"?: string | null,"source_url"?: string | null,"verified"?: boolean,"verified_at"?: string | null,"verified_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"focus_scope"?: string,"id"?: string,"is_current"?: boolean,"journal_id"?: string,"language"?: string | null,"source_id"?: string | null,"source_url"?: string | null,"verified"?: boolean,"verified_at"?: string | null,"verified_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "journal_scopes_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "journal_scopes_journal_id_fkey"
      columns: ["journal_id"]
isOneToOne: false
      referencedRelation: "journal_current_accreditation"
      referencedColumns: ["journal_id"]
    },{
      foreignKeyName: "journal_scopes_journal_id_fkey"
      columns: ["journal_id"]
isOneToOne: false
      referencedRelation: "journals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "journal_scopes_source_id_fkey"
      columns: ["source_id"]
isOneToOne: false
      referencedRelation: "journal_sources"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "journal_scopes_verified_by_fkey"
      columns: ["verified_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"journal_sources": {
                  Row: {
                    "accessed_at": string | null,"accreditation_document_id": string | null,"created_at": string,"created_by": string | null,"id": string,"journal_id": string,"notes": string | null,"source_type": string,"title": string | null,"url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accessed_at"?: string | null,"accreditation_document_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"journal_id": string,"notes"?: string | null,"source_type": string,"title"?: string | null,"url"?: string | null
                  }
                  Update: {
                    "accessed_at"?: string | null,"accreditation_document_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"journal_id"?: string,"notes"?: string | null,"source_type"?: string,"title"?: string | null,"url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "journal_sources_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "journal_sources_document_fk"
      columns: ["accreditation_document_id"]
isOneToOne: false
      referencedRelation: "accreditation_documents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "journal_sources_journal_id_fkey"
      columns: ["journal_id"]
isOneToOne: false
      referencedRelation: "journal_current_accreditation"
      referencedColumns: ["journal_id"]
    },{
      foreignKeyName: "journal_sources_journal_id_fkey"
      columns: ["journal_id"]
isOneToOne: false
      referencedRelation: "journals"
      referencedColumns: ["id"]
    }
                  ]
                },"journals": {
                  Row: {
                    "created_at": string,"created_by": string | null,"deactivated_at": string | null,"deactivation_reason": string | null,"description": string | null,"former_names": (string)[],"id": string,"institution": string | null,"merged_into": string | null,"name": string,"name_normalized": string | null,"online_issn": string | null,"print_issn": string | null,"publisher": string | null,"search_document": unknown,"status": Database["public"]['Enums']["journal_status"],"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"deactivated_at"?: string | null,"deactivation_reason"?: string | null,"description"?: string | null,"former_names"?: (string)[],"id"?: string,"institution"?: string | null,"merged_into"?: string | null,"name": string,"name_normalized"?: never,"online_issn"?: string | null,"print_issn"?: string | null,"publisher"?: string | null,"search_document"?: unknown,"status"?: Database["public"]['Enums']["journal_status"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"deactivated_at"?: string | null,"deactivation_reason"?: string | null,"description"?: string | null,"former_names"?: (string)[],"id"?: string,"institution"?: string | null,"merged_into"?: string | null,"name"?: string,"name_normalized"?: never,"online_issn"?: string | null,"print_issn"?: string | null,"publisher"?: string | null,"search_document"?: unknown,"status"?: Database["public"]['Enums']["journal_status"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "journals_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "journals_merged_into_fkey"
      columns: ["merged_into"]
isOneToOne: false
      referencedRelation: "journal_current_accreditation"
      referencedColumns: ["journal_id"]
    },{
      foreignKeyName: "journals_merged_into_fkey"
      columns: ["merged_into"]
isOneToOne: false
      referencedRelation: "journals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "journals_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"email": string,"full_name": string,"id": string,"identity_number": string | null,"institution": string | null,"last_seen_at": string | null,"role": Database["public"]['Enums']["app_role"],"status": Database["public"]['Enums']["account_status"],"status_reason": string | null,"unit": string | null,"updated_at": string,"user_type": Database["public"]['Enums']["user_type"]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"full_name"?: string,"id": string,"identity_number"?: string | null,"institution"?: string | null,"last_seen_at"?: string | null,"role"?: Database["public"]['Enums']["app_role"],"status"?: Database["public"]['Enums']["account_status"],"status_reason"?: string | null,"unit"?: string | null,"updated_at"?: string,"user_type"?: Database["public"]['Enums']["user_type"]
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"full_name"?: string,"id"?: string,"identity_number"?: string | null,"institution"?: string | null,"last_seen_at"?: string | null,"role"?: Database["public"]['Enums']["app_role"],"status"?: Database["public"]['Enums']["account_status"],"status_reason"?: string | null,"unit"?: string | null,"updated_at"?: string,"user_type"?: Database["public"]['Enums']["user_type"]
                  }
                  Relationships: [
                    
                  ]
                },"saved_journals": {
                  Row: {
                    "created_at": string,"journal_id": string,"note": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"journal_id": string,"note"?: string | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"journal_id"?: string,"note"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "saved_journals_journal_id_fkey"
      columns: ["journal_id"]
isOneToOne: false
      referencedRelation: "journal_current_accreditation"
      referencedColumns: ["journal_id"]
    },{
      foreignKeyName: "saved_journals_journal_id_fkey"
      columns: ["journal_id"]
isOneToOne: false
      referencedRelation: "journals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "saved_journals_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"user_activity_logs": {
                  Row: {
                    "activity": string,"created_at": string,"details": Json | null,"id": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activity": string,"created_at"?: string,"details"?: Json | null,"id"?: never,"user_id": string
                  }
                  Update: {
                    "activity"?: string,"created_at"?: string,"details"?: Json | null,"id"?: never,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_activity_logs_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "journal_current_accreditation": {
                  Row: {
                    "accreditation_id": string | null,"decree_date": string | null,"decree_number": string | null,"document_id": string | null,"effective_end": string | null,"effective_start": string | null,"end_issue": string | null,"end_volume": string | null,"issue": string | null,"journal_id": string,"pending_count": number,"rank": number | null,"state": string | null,"verified_at": string | null,"volume": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "admin_dashboard_stats":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_journal_issue_counts":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_list_journals":
{ Args: { "p_issue"?: string,"p_limit"?: number,"p_offset"?: number,"p_query"?: string,"p_rank"?: number,"p_sort"?: string,"p_status"?: string }; Returns: {
              "accreditation_state": string,"apc_status": string,"category_count": number,"decree_number": string,"effective_end": string,"has_scope": boolean,"id": string,"metadata_verified": boolean,"name": string,"online_issn": string,"pending_count": number,"print_issn": string,"publisher": string,"rank": number,"scope_verified": boolean,"status": string,"total_count": number,"updated_at": string,"website_url": string
            }[]
                           },
"admin_save_journal":
{ Args: { "p": Json }; Returns: string
                           },
"admin_set_accreditation_status":
{ Args: { "p_accreditation_id": string,"p_note": string,"p_status": string }; Returns: undefined
                           },
"admin_set_journal_status":
{ Args: { "p_journal_id": string,"p_reason"?: string,"p_status": string }; Returns: undefined
                           },
"ai_usage_summary":
{ Args: { "p_since": string }; Returns: {
              "avg_duration_ms": number,"calls": number,"failures": number,"feature": string,"input_tokens": number,"output_tokens": number
            }[]
                           },
"apply_extraction_records":
{ Args: { "p_document_id": string,"p_record_ids"?: (string)[] }; Returns: Json
                           },
"approve_clean_extraction_records":
{ Args: { "p_document_id": string,"p_informational_flags": (string)[] }; Returns: number
                           },
"bilingual_tsvector":
{ Args: { "p_text": string }; Returns: unknown
                           },
"bootstrap_first_admin":
{ Args: { "p_email": string,"p_force"?: boolean }; Returns: string
                           },
"build_search_tsquery":
{ Args: { "p_query": string }; Returns: unknown
                           },
"check_ai_rate_limit":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"claim_extraction_chunk":
{ Args: { "p_job_id": string }; Returns: Json
                           },
"compute_journal_search_document":
{ Args: { "p_journal_id": string }; Returns: unknown
                           },
"finalize_extraction_job":
{ Args: { "p_job_id": string }; Returns: boolean
                           },
"find_duplicate_journal_candidates":
{ Args: { "p_limit"?: number,"p_threshold"?: number }; Returns: {
              "issn_a": string,"issn_b": string,"journal_a": string,"journal_b": string,"name_a": string,"name_b": string,"similarity": number
            }[]
                           },
"finish_extraction_chunk":
{ Args: { "p_error"?: string,"p_input_tokens"?: number,"p_is_demo"?: boolean,"p_job_id": string,"p_meta"?: Json,"p_model"?: string,"p_outcome": string,"p_output_tokens"?: number,"p_position": number,"p_provider"?: string,"p_records"?: Json,"p_warnings"?: (string)[] }; Returns: Json
                           },
"get_setting":
{ Args: { "p_default"?: Json,"p_key": string }; Returns: Json
                           },
"is_active_user":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_privileged_context":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"issn_is_valid":
{ Args: { "p": string }; Returns: boolean
                           },
"match_journal_candidates":
{ Args: { "p_category_ids"?: (string)[],"p_limit"?: number,"p_terms": (string)[] }; Returns: {
              "category_match": boolean,"has_scope": boolean,"journal_id": string,"text_rank": number
            }[]
                           },
"merge_journals":
{ Args: { "p_keep": string,"p_reason"?: string,"p_remove": string }; Returns: Json
                           },
"next_document_number":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"normalize_issn":
{ Args: { "p": string }; Returns: string
                           },
"normalize_journal_name":
{ Args: { "p": string }; Returns: string
                           },
"public_landing_stats":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"purge_expired_analyses":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"refresh_extraction_flags":
{ Args: { "p_document_id": string,"p_issns"?: (string)[],"p_record_ids"?: (string)[] }; Returns: number
                           },
"refresh_journal_search_document":
{ Args: { "p_journal_id": string }; Returns: undefined
                           },
"retry_failed_extraction":
{ Args: { "p_job_id": string }; Returns: number
                           },
"search_journals":
{ Args: { "p_apc"?: (string)[],"p_category_ids"?: (string)[],"p_indexing"?: (string)[],"p_journal_ids"?: (string)[],"p_limit"?: number,"p_offset"?: number,"p_query"?: string,"p_ranks"?: (number)[],"p_sort"?: string,"p_states"?: (string)[] }; Returns: {
              "accreditation_state": string,"accreditation_verified_at": string,"apc_amount": number,"apc_currency": string,"apc_status": Database["public"]['Enums']["apc_status"],"categories": Json,"decree_date": string,"decree_number": string,"effective_end": string,"effective_start": string,"former_names": (string)[],"has_scope": boolean,"id": string,"indexing": (string)[],"institution": string,"languages": (string)[],"logo_url": string,"metadata_verified": boolean,"name": string,"online_issn": string,"print_issn": string,"publication_frequency": string,"publisher": string,"rank": number,"relevance": number,"scope_excerpt": string,"subject_areas": (string)[],"submission_url": string,"total_count": number,"updated_at": string,"website_url": string
            }[]
                           },
"store_parser_records":
{ Args: { "p_job_id": string,"p_meta"?: Json,"p_records": Json,"p_warnings"?: (string)[] }; Returns: number
                           },
"user_dashboard_stats":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"write_audit_event":
{ Args: { "p_action": string,"p_context"?: Json,"p_record_id"?: string,"p_table"?: string }; Returns: undefined
                           }
          }
          Enums: {
            "account_status": "pending"|"active"|"suspended","accreditation_status": "valid"|"superseded"|"revoked"|"under_review","analysis_status": "draft"|"analyzing"|"needs_more_info"|"matching"|"completed"|"failed","apc_status": "free"|"paid"|"unknown","app_role": "user"|"admin","document_status": "uploaded"|"processing"|"extracted"|"in_review"|"published"|"rejected"|"archived","document_type": "initial"|"update"|"correction"|"revocation"|"supporting","extraction_job_status": "queued"|"extracting_text"|"analyzing"|"completed"|"failed"|"cancelled","journal_status": "active"|"inactive"|"merged","record_review_status": "pending"|"approved"|"rejected"|"needs_correction"|"applied","user_type": "dosen"|"praja"|"lainnya","verification_status": "unverified"|"verified"|"rejected"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "account_status": ["pending", "active", "suspended"],"accreditation_status": ["valid", "superseded", "revoked", "under_review"],"analysis_status": ["draft", "analyzing", "needs_more_info", "matching", "completed", "failed"],"apc_status": ["free", "paid", "unknown"],"app_role": ["user", "admin"],"document_status": ["uploaded", "processing", "extracted", "in_review", "published", "rejected", "archived"],"document_type": ["initial", "update", "correction", "revocation", "supporting"],"extraction_job_status": ["queued", "extracting_text", "analyzing", "completed", "failed", "cancelled"],"journal_status": ["active", "inactive", "merged"],"record_review_status": ["pending", "approved", "rejected", "needs_correction", "applied"],"user_type": ["dosen", "praja", "lainnya"],"verification_status": ["unverified", "verified", "rejected"]
          }
        }
} as const
