import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { describe, expect, it } from "vitest";
import type { z } from "zod";

import {
  articleAnalysisSchema,
  fromSkChunkWire,
  journalScoringSchema,
  skChunkOutputSchema,
  skChunkWireSchema,
  type SkChunkWire,
} from "@/lib/ai/schemas";

/**
 * Structured outputs reject a schema with more than 16 union-typed properties
 * (anyOf, or a type array such as ["string", "null"]) on Claude Opus 5.5 and
 * earlier, and later models reject large compiled schemas with the same
 * "Schema is too complex for compilation" 400. Count what the SDK really sends.
 */
function complexity(schema: z.ZodType) {
  const json = betaZodOutputFormat(schema as never).schema as Record<string, unknown>;
  let unions = 0;
  let optional = 0;
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(walk);
    const n = node as Record<string, unknown>;
    if (n.properties && typeof n.properties === "object") {
      const required = new Set((n.required as string[] | undefined) ?? []);
      for (const [key, value] of Object.entries(n.properties as Record<string, Record<string, unknown>>)) {
        if (!required.has(key)) optional++;
        if (value.anyOf || Array.isArray(value.type)) unions++;
        walk(value);
      }
    }
    if (n.items) walk(n.items);
    if (n.anyOf) walk(n.anyOf);
    if (n.$defs) walk(Object.values(n.$defs as object));
  };
  walk(json);
  return { unions, optional };
}

describe("schemas sent to the API stay compilable", () => {
  it.each([
    ["SK chunk (wire)", skChunkWireSchema],
    ["article analysis", articleAnalysisSchema],
    ["journal scoring", journalScoringSchema],
  ] as const)("%s has at most 16 union-typed properties and none optional", (_name, schema) => {
    const { unions, optional } = complexity(schema);
    expect(unions).toBeLessThanOrEqual(16);
    expect(optional).toBe(0);
  });

  it("the internal SK shape would not fit, which is why the wire format exists", () => {
    expect(complexity(skChunkOutputSchema).unions).toBeGreaterThan(16);
    expect(complexity(skChunkWireSchema).unions).toBeLessThanOrEqual(8);
  });
});

describe("fromSkChunkWire", () => {
  const row = {
    printed_row_number: "12",
    journal_name: "Jurnal Tata Kelola",
    print_issn: "",
    online_issn: "2715-1234",
    publisher: " ",
    rank: 3,
    previous_rank: null,
    volume: "5",
    issue: "1",
    start_year: 2024,
    end_volume: "null",
    end_issue: "",
    end_year: null,
    accreditation_type: "baru",
    note: "",
    source_page: 7,
    evidence_text: "12 Jurnal Tata Kelola 2715-1234 Peringkat 3",
    confidence: 0.9,
    field_confidence: { journal_name: 0.9, issn: 0.9, rank: 0.9, period: 0.8 },
    uncertain_fields: [],
  } satisfies SkChunkWire["journals"][number];

  const wire: SkChunkWire = {
    document_meta: {
      decree_number: "355/DST/D.D1/HM.01.01/2026",
      decree_date: "2026-07-24",
      issuing_authority: "",
      legal_basis: [],
      decree_subject: "",
      period_label: "",
      document_kind: "initial",
      references_previous_decree: "",
      meta_source_page: 2,
    },
    journals: [row],
    page_notes: [],
    first_row_continues_previous_chunk: false,
    last_row_continues_next_chunk: false,
  };

  it("turns blank text fields back into null and keeps printed values", () => {
    const out = fromSkChunkWire(skChunkWireSchema.parse(wire));
    expect(skChunkOutputSchema.safeParse(out).success).toBe(true);
    const r = out.journals[0];
    expect(r.print_issn).toBeNull();
    expect(r.publisher).toBeNull();
    expect(r.end_volume).toBeNull();
    expect(r.note).toBeNull();
    expect(r.online_issn).toBe("2715-1234");
    expect(r.printed_row_number).toBe("12");
    expect(r.rank).toBe(3);
    expect(out.document_meta.decree_number).toBe("355/DST/D.D1/HM.01.01/2026");
    expect(out.document_meta.issuing_authority).toBeNull();
    expect(out.document_meta.meta_source_page).toBe(2);
  });
});
