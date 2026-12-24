import { describe, expect, it } from "vitest";

import type { SkChunkOutput, SkJournalRow } from "@/lib/ai/schemas";
import { cleanDocumentMeta, resolveSourcePage, toExtractionRecords } from "@/lib/sk/records";

const row = (over: Partial<SkJournalRow> = {}): SkJournalRow => ({
  printed_row_number: null,
  journal_name: "Jurnal Ilmu Pemerintahan",
  print_issn: "2049-3630",
  online_issn: "0317-8471",
  publisher: null,
  rank: 2,
  previous_rank: null,
  volume: "5",
  issue: "1",
  start_year: 2024,
  end_volume: "9",
  end_issue: "2",
  end_year: 2028,
  accreditation_type: null,
  note: null,
  source_page: 3,
  evidence_text: "1 Jurnal Ilmu Pemerintahan 2049-3630 0317-8471 Peringkat 2",
  confidence: 0.92,
  field_confidence: { journal_name: 0.95, issn: 0.9, rank: 0.95, period: 0.9 },
  uncertain_fields: [],
  ...over,
});

const output = (journals: SkJournalRow[], over: Partial<SkChunkOutput> = {}): SkChunkOutput => ({
  document_meta: {
    decree_number: null,
    decree_date: null,
    issuing_authority: null,
    legal_basis: [],
    decree_subject: null,
    period_label: null,
    document_kind: "unknown",
    references_previous_decree: null,
    meta_source_page: null,
  },
  journals,
  page_notes: [],
  first_row_continues_previous_chunk: false,
  last_row_continues_next_chunk: false,
  ...over,
});

describe("toExtractionRecords", () => {
  it("keeps valid values and computes no flags for a clean row", () => {
    const [r] = toExtractionRecords(output([row()]), { first_page: 3, last_page: 4 });
    expect(r).toMatchObject({ journal_name: "Jurnal Ilmu Pemerintahan", rank: 2, start_year: 2024, end_year: 2028, source_page: 3, confidence: 0.92 });
    expect(r.ai_flags).toEqual([]);
  });

  it("nulls out-of-range values instead of correcting them", () => {
    const [r] = toExtractionRecords(output([row({ rank: 7, start_year: 1889, end_year: 3000, confidence: 1.7 })]), { first_page: 3, last_page: 3 });
    expect(r.rank).toBeNull();
    expect(r.start_year).toBeNull();
    expect(r.end_year).toBeNull();
    expect(r.confidence).toBe(0.017); // 1.7 read as a 0–100 scale
  });

  it("maps attachment-relative pages from vision chunks back to document pages", () => {
    expect(resolveSourcePage(2, 11, 12)).toEqual({ page: 12, uncertain: false });
    expect(resolveSourcePage(11, 11, 12)).toEqual({ page: 11, uncertain: false });
    expect(resolveSourcePage(40, 11, 12)).toEqual({ page: 11, uncertain: true });
  });

  it("flags AI uncertainty and rows cut at chunk boundaries", () => {
    const recs = toExtractionRecords(
      output([row({ uncertain_fields: ["rank"] }), row(), row()], { first_row_continues_previous_chunk: true, last_row_continues_next_chunk: true }),
      { first_page: 3, last_page: 4 },
    );
    expect(recs[0].ai_flags).toEqual(expect.arrayContaining(["ai_uncertain", "chunk_boundary"]));
    expect(recs[1].ai_flags).toEqual([]);
    expect(recs[2].ai_flags).toEqual(["chunk_boundary"]);
    expect(recs[0].accreditation_note).toContain("AI ragu pada: rank");
  });
});

describe("cleanDocumentMeta", () => {
  it("drops empty values and invalid dates so later chunks cannot blank earlier findings", () => {
    expect(cleanDocumentMeta(output([]).document_meta)).toBeNull();
    const meta = cleanDocumentMeta({
      ...output([]).document_meta,
      decree_number: " 12/E/KPT/2026 ",
      decree_date: "2026-13-45",
      legal_basis: ["UU 12/2012", ""],
      document_kind: "update",
    });
    expect(meta).toEqual({ decree_number: "12/E/KPT/2026", legal_basis: ["UU 12/2012"], document_kind: "update" });
  });
});
