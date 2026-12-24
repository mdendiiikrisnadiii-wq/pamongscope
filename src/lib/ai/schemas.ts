import { z } from "zod";

/**
 * Structured-output contracts between PAMONGSCOPE and the AI provider.
 *
 * Rules for these schemas:
 * - Every property is required and uses `nullable()` for "not found", so the
 *   model must say "null" explicitly instead of silently omitting a field.
 * - Numeric ranges are re-checked in code after parsing (structured outputs do
 *   not enforce every JSON-Schema constraint), so keep the schema permissive and
 *   the post-processing strict.
 */

// ---------------------------------------------------------------------------
// SK (Surat Keputusan) akreditasi extraction — one call per page chunk
// ---------------------------------------------------------------------------

export const SK_DOCUMENT_KINDS = ["initial", "update", "correction", "revocation", "supporting", "unknown"] as const;
export const SK_ACCREDITATION_TYPES = ["baru", "ulang", "naik", "turun", "tetap", "lainnya"] as const;

export const skFieldConfidenceSchema = z.object({
  journal_name: z.number().describe("0..1 confidence that the journal name was read correctly"),
  issn: z.number().describe("0..1 confidence for the ISSN values"),
  rank: z.number().describe("0..1 confidence for the SINTA rank"),
  period: z.number().describe("0..1 confidence for volume/issue/year period"),
});

export const skJournalRowSchema = z.object({
  printed_row_number: z.string().nullable().describe("The row's number as printed in the NO column (numbering may restart per section); null if none"),
  journal_name: z.string().nullable().describe("Journal name exactly as printed; null if unreadable"),
  print_issn: z.string().nullable().describe("p-ISSN as printed (NNNN-NNNN); null if absent"),
  online_issn: z.string().nullable().describe("e-ISSN as printed (NNNN-NNNN); null if absent"),
  publisher: z.string().nullable().describe("Publisher / managing institution if printed in the row"),
  rank: z
    .number()
    .int()
    .nullable()
    .describe("SINTA rank 1-6 the decree assigns (for 'dari Peringkat 3 ke Peringkat 2' this is 2); null if unclear"),
  previous_rank: z
    .number()
    .int()
    .nullable()
    .describe("Rank the row says the journal moves from ('dari Peringkat 3' -> 3; 'Tetap di Peringkat 2' -> 2); null if not stated"),
  volume: z.string().nullable().describe("Starting volume of the accreditation period"),
  issue: z.string().nullable().describe("Starting issue/number of the accreditation period"),
  start_year: z.number().int().nullable().describe("Starting year of the accreditation period"),
  end_volume: z.string().nullable(),
  end_issue: z.string().nullable(),
  end_year: z.number().int().nullable(),
  accreditation_type: z.enum(SK_ACCREDITATION_TYPES).nullable().describe("baru/ulang/naik/turun/tetap if stated"),
  note: z.string().nullable().describe("Other notes printed in the row (e.g. 'perubahan nama')"),
  source_page: z.number().int().describe("1-based page number in the ORIGINAL document where the row appears"),
  evidence_text: z.string().describe("Verbatim text of the row as read (max ~300 chars)"),
  confidence: z.number().describe("0..1 overall confidence for this row"),
  field_confidence: skFieldConfidenceSchema,
  uncertain_fields: z.array(z.string()).describe("Names of fields that were hard to read or ambiguous"),
});

export const skDocumentMetaSchema = z.object({
  decree_number: z.string().nullable(),
  decree_date: z.string().nullable().describe("ISO date YYYY-MM-DD if printed; null otherwise"),
  issuing_authority: z.string().nullable(),
  legal_basis: z.array(z.string()).describe("Each 'Mengingat'/'Menimbang' legal basis item, short form"),
  decree_subject: z.string().nullable().describe("Subject/title of the decree ('tentang ...')"),
  period_label: z.string().nullable().describe("Accreditation period label if stated (e.g. 'Periode II Tahun 2025')"),
  document_kind: z.enum(SK_DOCUMENT_KINDS),
  references_previous_decree: z.string().nullable().describe("Decree number this SK amends/corrects/revokes, if any"),
  meta_source_page: z.number().int().nullable(),
});

export const skChunkOutputSchema = z.object({
  document_meta: skDocumentMetaSchema,
  journals: z.array(skJournalRowSchema),
  page_notes: z.array(
    z.object({
      page: z.number().int(),
      note: z.string(),
    }),
  ),
  first_row_continues_previous_chunk: z.boolean(),
  last_row_continues_next_chunk: z.boolean(),
});

export type SkChunkOutput = z.infer<typeof skChunkOutputSchema>;
export type SkJournalRow = z.infer<typeof skJournalRowSchema>;
export type SkDocumentMeta = z.infer<typeof skDocumentMetaSchema>;

// ---------------------------------------------------------------------------
// Article analysis (10 aspects required by the specification)
// ---------------------------------------------------------------------------

export const ARTICLE_TYPES = [
  "empirical_quantitative",
  "empirical_qualitative",
  "mixed_methods",
  "literature_review",
  "systematic_review",
  "case_study",
  "conceptual",
  "policy_analysis",
  "legal_normative",
  "community_service",
  "other",
] as const;

export const articleAnalysisSchema = z.object({
  title: z.string().describe("The research title exactly as given by the user"),
  abstract_summary: z
    .string()
    .nullable()
    .describe("A faithful 1-3 sentence summary of the abstract, no new facts; null if no abstract"),
  main_topic: z.string(),
  research_objective: z.string().nullable(),
  key_concepts: z.array(z.string()).describe("Important variables or concepts named in the article"),
  field_of_study: z.string().describe("Primary discipline, e.g. 'Administrasi Publik'"),
  sub_fields: z.array(z.string()),
  keywords: z.array(z.string()).describe("User keywords plus terms literally present in the text"),
  methodology: z.string().nullable().describe("Method as stated in the text; null if not stated"),
  article_type: z.enum(ARTICLE_TYPES),
  contribution: z.string().nullable().describe("Contribution as claimed by the text; null if not stated"),
  language: z.enum(["id", "en", "mixed", "other"]),
  completeness: z.enum(["sufficient", "partial", "insufficient"]),
  missing_information: z
    .array(z.string())
    .describe("Concrete items the user should add for a reliable match (Indonesian sentences)"),
  search_terms: z
    .array(z.string())
    .describe("6-15 short search phrases (Indonesian AND English) for retrieving candidate journals"),
});

export type ArticleAnalysis = z.infer<typeof articleAnalysisSchema>;

// ---------------------------------------------------------------------------
// Journal scoring — the model only scores journals it is given (by id)
// ---------------------------------------------------------------------------

export const journalScoreSchema = z.object({
  journal_id: z.string().describe("Must be one of the candidate ids provided; never invent ids"),
  scope_score: z.number().nullable().describe("0-100; null when the journal has no focus & scope data"),
  topic_score: z.number().describe("0-100 research topic similarity"),
  methodology_score: z.number().describe("0-100 methodology / article type fit"),
  subject_score: z.number().describe("0-100 subject area alignment"),
  explanation: z
    .string()
    .describe("2-3 Indonesian sentences explaining the fit, citing the journal's scope wording"),
  matching_factors: z.array(z.string()),
  mismatch_factors: z.array(z.string()),
  missing_information: z.array(z.string()).describe("Journal data that was unavailable for assessment"),
});

export const journalScoringSchema = z.object({
  scores: z.array(journalScoreSchema),
});

export type JournalScore = z.infer<typeof journalScoreSchema>;
export type JournalScoring = z.infer<typeof journalScoringSchema>;
