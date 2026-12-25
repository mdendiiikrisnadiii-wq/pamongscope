import { z } from "zod";

/**
 * Structured-output contracts between PAMONGSCOPE and the AI provider.
 *
 * Rules for these schemas:
 * - Every property is required and uses `nullable()` for "not found", so the
 *   model must say "null" explicitly instead of silently omitting a field.
 *   Each nullable property is a union type that grows the compiled grammar, so
 *   keep them few (at most 16 per schema; see the SK wire format below).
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

// ---------------------------------------------------------------------------
// Wire format of the SK schema sent to the API
// ---------------------------------------------------------------------------
//
// Structured outputs compile every nullable property (a union type) into the
// decoding grammar. Claude Opus 5.5 and earlier accept at most 16 such
// properties per request, and on later models a large compiled schema is
// rejected the same way: HTTP 400 "Schema is too complex for compilation".
// The SK schema above has 22, so on the wire every text field uses "" for
// "not printed" and fromSkChunkWire() turns it back into null. Numbers and the
// accreditation type stay nullable (6 unions).

const printed = (what: string) => z.string().describe(`${what}. Empty string "" if not printed or not legible.`);

const skJournalRowWireSchema = z.object({
  printed_row_number: printed("The row's number as printed in the NO column (numbering may restart per section)"),
  journal_name: printed("Journal name exactly as printed"),
  print_issn: printed("p-ISSN as printed (NNNN-NNNN)"),
  online_issn: printed("e-ISSN as printed (NNNN-NNNN)"),
  publisher: printed("Publisher / managing institution if printed in the row"),
  rank: skJournalRowSchema.shape.rank,
  previous_rank: skJournalRowSchema.shape.previous_rank,
  volume: printed("Starting volume of the accreditation period"),
  issue: printed("Starting issue/number of the accreditation period"),
  start_year: skJournalRowSchema.shape.start_year,
  end_volume: printed("Final volume of the accreditation period"),
  end_issue: printed("Final issue/number of the accreditation period"),
  end_year: skJournalRowSchema.shape.end_year,
  accreditation_type: skJournalRowSchema.shape.accreditation_type,
  note: printed("Other notes printed in the row (e.g. 'perubahan nama')"),
  source_page: skJournalRowSchema.shape.source_page,
  evidence_text: skJournalRowSchema.shape.evidence_text,
  confidence: skJournalRowSchema.shape.confidence,
  field_confidence: skFieldConfidenceSchema,
  uncertain_fields: skJournalRowSchema.shape.uncertain_fields,
});

const skDocumentMetaWireSchema = z.object({
  decree_number: printed("The decree's own number (under 'KEPUTUSAN ... NOMOR')"),
  decree_date: printed("ISO date YYYY-MM-DD of the decree"),
  issuing_authority: printed("Authority issuing the decree"),
  legal_basis: skDocumentMetaSchema.shape.legal_basis,
  decree_subject: printed("Subject/title of the decree ('tentang ...')"),
  period_label: printed("Accreditation period label if stated (e.g. 'Periode II Tahun 2025')"),
  document_kind: skDocumentMetaSchema.shape.document_kind,
  references_previous_decree: printed("Decree number this SK amends/corrects/revokes"),
  meta_source_page: skDocumentMetaSchema.shape.meta_source_page,
});

export const skChunkWireSchema = skChunkOutputSchema.extend({
  document_meta: skDocumentMetaWireSchema,
  journals: z.array(skJournalRowWireSchema),
});

export type SkChunkWire = z.infer<typeof skChunkWireSchema>;

/** "" (or a literal "null") means not printed. */
function orNull(value: string): string | null {
  const v = value.trim();
  return v === "" || v.toLowerCase() === "null" ? null : value;
}

export function fromSkChunkWire(wire: SkChunkWire): SkChunkOutput {
  const m = wire.document_meta;
  return {
    ...wire,
    document_meta: {
      ...m,
      decree_number: orNull(m.decree_number),
      decree_date: orNull(m.decree_date),
      issuing_authority: orNull(m.issuing_authority),
      decree_subject: orNull(m.decree_subject),
      period_label: orNull(m.period_label),
      references_previous_decree: orNull(m.references_previous_decree),
    },
    journals: wire.journals.map((r) => ({
      ...r,
      printed_row_number: orNull(r.printed_row_number),
      journal_name: orNull(r.journal_name),
      print_issn: orNull(r.print_issn),
      online_issn: orNull(r.online_issn),
      publisher: orNull(r.publisher),
      volume: orNull(r.volume),
      issue: orNull(r.issue),
      end_volume: orNull(r.end_volume),
      end_issue: orNull(r.end_issue),
      note: orNull(r.note),
    })),
  };
}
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
