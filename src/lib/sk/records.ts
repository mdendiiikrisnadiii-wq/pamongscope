import type { SkChunkOutput, SkDocumentMeta, SkJournalRow } from "@/lib/ai/schemas";

import type { ParsedDocumentMeta, ParsedTableRow } from "./table-parser";

/**
 * Pure mapping from AI chunk output to extraction-record rows. Values the AI
 * returned outside valid ranges become null (and are then flagged for review by
 * the database), never "corrected" by guessing.
 */

export interface ExtractionRecordInput {
  row_number: string | null;
  journal_name: string | null;
  print_issn: string | null;
  online_issn: string | null;
  publisher: string | null;
  rank: number | null;
  previous_rank: number | null;
  volume: string | null;
  issue: string | null;
  start_year: number | null;
  end_volume: string | null;
  end_issue: string | null;
  end_year: number | null;
  accreditation_type: string | null;
  accreditation_note: string | null;
  source_page: number | null;
  evidence_text: string | null;
  confidence: number | null;
  field_confidence: Record<string, number>;
  ai_flags: string[];
}

const ACCREDITATION_TYPES = new Set(["baru", "ulang", "naik", "turun", "tetap", "lainnya"]);

function clean(value: string | null | undefined, max = 500): string | null {
  if (value == null) return null;
  const v = value.replace(/\s+/g, " ").trim();
  return v ? v.slice(0, max) : null;
}

function clamp01(n: number | null | undefined): number | null {
  if (typeof n !== "number" || Number.isNaN(n)) return null;
  // Models sometimes answer on a 0-100 scale.
  const v = n > 1 && n <= 100 ? n / 100 : n;
  return Math.round(Math.min(1, Math.max(0, v)) * 1000) / 1000;
}

function validYear(n: number | null | undefined): number | null {
  return typeof n === "number" && Number.isInteger(n) && n >= 1990 && n <= 2100 ? n : null;
}

function validRank(n: number | null | undefined): number | null {
  return typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 6 ? n : null;
}

/**
 * Resolve the row's page in the original document. Vision chunks are separate
 * PDFs, so a model may answer with the position inside the attachment.
 */
export function resolveSourcePage(
  page: number | null | undefined,
  first: number,
  last: number,
): { page: number; uncertain: boolean } {
  if (typeof page === "number" && Number.isInteger(page)) {
    if (page >= first && page <= last) return { page, uncertain: false };
    const span = last - first + 1;
    if (first > 1 && page >= 1 && page <= span) return { page: first + page - 1, uncertain: false };
  }
  return { page: first, uncertain: true };
}

export function toExtractionRecords(
  output: SkChunkOutput,
  chunk: { first_page: number; last_page: number },
): ExtractionRecordInput[] {
  return output.journals.map((row: SkJournalRow, i) => {
    const flags: string[] = [];
    const { page, uncertain } = resolveSourcePage(row.source_page, chunk.first_page, chunk.last_page);
    if (uncertain) flags.push("page_uncertain");
    if (row.uncertain_fields.length > 0) flags.push("ai_uncertain");
    if (i === 0 && output.first_row_continues_previous_chunk) flags.push("chunk_boundary");
    if (i === output.journals.length - 1 && output.last_row_continues_next_chunk) flags.push("chunk_boundary");

    const type = row.accreditation_type && ACCREDITATION_TYPES.has(row.accreditation_type) ? row.accreditation_type : null;
    const fieldConfidence: Record<string, number> = {};
    for (const [key, value] of Object.entries(row.field_confidence ?? {})) {
      const c = clamp01(value);
      if (c != null) fieldConfidence[key] = c;
    }
    const uncertainList = row.uncertain_fields.filter(Boolean).slice(0, 10);

    return {
      row_number: clean(row.printed_row_number, 20) ?? String(i + 1),
      journal_name: clean(row.journal_name),
      print_issn: clean(row.print_issn, 20),
      online_issn: clean(row.online_issn, 20),
      publisher: clean(row.publisher),
      rank: validRank(row.rank),
      previous_rank: validRank(row.previous_rank),
      volume: clean(row.volume, 40),
      issue: clean(row.issue, 40),
      start_year: validYear(row.start_year),
      end_volume: clean(row.end_volume, 40),
      end_issue: clean(row.end_issue, 40),
      end_year: validYear(row.end_year),
      accreditation_type: type,
      accreditation_note: clean(
        [row.note, uncertainList.length ? `AI ragu pada: ${uncertainList.join(", ")}` : null].filter(Boolean).join(" · "),
        1000,
      ),
      source_page: page,
      evidence_text: clean(row.evidence_text, 600),
      confidence: clamp01(row.confidence),
      field_confidence: fieldConfidence,
      ai_flags: [...new Set(flags)],
    };
  });
}

/** Meta keys with real values only, so later chunks cannot blank earlier findings. */
export function cleanDocumentMeta(meta: SkDocumentMeta): Record<string, unknown> | null {
  const out: Record<string, unknown> = {};
  const decreeNumber = clean(meta.decree_number, 200);
  if (decreeNumber) out.decree_number = decreeNumber;
  if (meta.decree_date && /^\d{4}-\d{2}-\d{2}$/.test(meta.decree_date) && !Number.isNaN(Date.parse(meta.decree_date))) {
    out.decree_date = meta.decree_date;
  }
  const authority = clean(meta.issuing_authority, 300);
  if (authority) out.issuing_authority = authority;
  const basis = meta.legal_basis.map((b) => clean(b, 400)).filter(Boolean);
  if (basis.length) out.legal_basis = basis;
  const subject = clean(meta.decree_subject, 600);
  if (subject) out.decree_subject = subject;
  const period = clean(meta.period_label, 200);
  if (period) out.period_label = period;
  if (meta.document_kind !== "unknown") out.document_kind = meta.document_kind;
  const previous = clean(meta.references_previous_decree, 200);
  if (previous) out.references_previous_decree = previous;
  if (typeof meta.meta_source_page === "number" && meta.meta_source_page >= 1) out.meta_source_page = meta.meta_source_page;
  return Object.keys(out).length ? out : null;
}

export function pageNoteWarnings(output: SkChunkOutput): string[] {
  return output.page_notes
    .map((n) => clean(n.note, 300))
    .map((note, i) => (note ? `Hal. ${output.page_notes[i].page}: ${note}` : null))
    .filter((w): w is string => Boolean(w))
    .slice(0, 20);
}

const STATEMENT_KIND: Record<string, string> = {
  baru: "Akreditasi baru",
  tetap: "Peringkat tetap",
  naik: "Naik peringkat",
  turun: "Turun peringkat",
};

/**
 * Rows read by the annex table reader. Every value is a literal copy of the PDF
 * text layer; problems are passed on as flags so the reviewer sees them.
 */
export function parserRowsToRecords(
  rows: ParsedTableRow[],
  issnColumn: "print" | "online",
  chunkIndexForPage: (page: number) => number,
): (ExtractionRecordInput & { chunk_index: number })[] {
  return rows.map((row) => {
    const p = row.parsed;
    const flags = new Set<string>();
    if (row.problems.includes("split_row")) flags.add("split_row");
    if (row.problems.includes("rank_section_mismatch")) flags.add("rank_section_mismatch");
    if (row.problems.includes("statement_unparsed")) flags.add("statement_unparsed");
    const kind = p ? `${p.reaccreditation ? "Reakreditasi" : "Akreditasi"}: ${STATEMENT_KIND[p.movement]}` : null;
    const pages = row.pages.length > 1 ? `Baris pada hal. ${row.pages.join("–")}` : null;
    return {
      chunk_index: chunkIndexForPage(row.source_page),
      row_number: String(row.printed_no),
      journal_name: clean(row.journal_name),
      print_issn: issnColumn === "print" ? clean(row.issn, 20) : null,
      online_issn: issnColumn === "online" ? clean(row.issn, 20) : null,
      publisher: clean(row.publisher),
      rank: p?.rank ?? null,
      previous_rank: p?.previous_rank ?? null,
      volume: p ? clean(p.volume, 40) : null,
      issue: p ? clean(p.issue, 40) : null,
      start_year: p ? validYear(p.start_year) : null,
      end_volume: p ? clean(p.end_volume, 40) : null,
      end_issue: p ? clean(p.end_issue, 40) : null,
      end_year: p ? validYear(p.end_year) : null,
      accreditation_type: p ? p.movement : null,
      accreditation_note: clean([kind, row.statement ? `Tertulis: "${row.statement}"` : null, pages].filter(Boolean).join(" · "), 1000),
      source_page: row.source_page,
      evidence_text: clean(row.evidence_text, 600),
      // Literal copies: the reader either matched the whole status sentence or did not.
      confidence: p ? 1 : 0.5,
      field_confidence: {},
      ai_flags: [...flags],
    };
  });
}

/** Table-reader metadata in the same shape as the AI's cleaned metadata. */
export function parserMetaToDocumentMeta(meta: ParsedDocumentMeta): Record<string, unknown> | null {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) if (v != null && v !== "") out[k] = v;
  return Object.keys(out).length ? out : null;
}
