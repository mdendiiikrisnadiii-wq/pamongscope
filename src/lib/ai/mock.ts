import "server-only";

import type { ArticleAnalysis, JournalScoring, SkChunkOutput, SkJournalRow } from "./schemas";
import type { AIProvider, AIResult, ArticleInput, ScoringInput, SkChunkInput } from "./types";

/**
 * DEMO / TEST provider.
 *
 * Deterministic heuristics so automated tests and local development can run the
 * whole workflow without an API key. It is refused in production
 * (see getAIProvider) and every record it produces is stored with is_demo = true
 * and labelled "DEMO" in the UI. It never invents journals: SK rows come only
 * from text that is literally present in the uploaded PDF, and scores are plain
 * token overlap.
 */

const MONTHS: Record<string, string> = {
  januari: "01", februari: "02", maret: "03", april: "04", mei: "05", juni: "06",
  juli: "07", agustus: "08", september: "09", oktober: "10", november: "11", desember: "12",
};

const ISSN_RE = /\b\d{4}-\d{3}[\dXx]\b/g;
const RANK_RE = /\b(?:peringkat|sinta|s)\s*[-:]?\s*([1-6])\b/i;

function result<T>(data: T, started: number): AIResult<T> {
  return {
    data,
    usage: { inputTokens: 0, outputTokens: 0 },
    model: "mock-demo",
    durationMs: Date.now() - started,
    isDemo: true,
  };
}

function parseIndonesianDate(text: string): string | null {
  const m = text.match(/\b(\d{1,2})\s+(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)\s+(\d{4})\b/i);
  if (!m) return null;
  return `${m[3]}-${MONTHS[m[2].toLowerCase()] ?? "01"}-${m[1].padStart(2, "0")}`;
}

function parseRow(line: string, page: number): SkJournalRow | null {
  const issns = line.match(ISSN_RE) ?? [];
  const rankMatch = line.match(RANK_RE);
  if (issns.length === 0 && !rankMatch) return null;

  const firstIssnAt = issns.length ? line.indexOf(issns[0] ?? "") : rankMatch ? line.search(RANK_RE) : -1;
  const rawName = (firstIssnAt > 0 ? line.slice(0, firstIssnAt) : line)
    .replace(/^\s*\d+[.)]?\s*/, "")
    .replace(/[|;,]+\s*$/, "")
    .trim();
  const withoutIssn = line.replace(ISSN_RE, " ");
  const years = [...withoutIssn.matchAll(/\b(19\d{2}|20\d{2})\b/g)].map((m) => Number(m[1]));
  const vols = [...line.matchAll(/\bvol(?:ume)?\.?\s*(\w+)/gi)].map((m) => m[1]);
  const nos = [...line.matchAll(/\b(?:no|nomor)\.?\s*(\w+)/gi)].map((m) => m[1]);
  const lowerLine = line.toLowerCase();

  const uncertain: string[] = [];
  if (!rawName) uncertain.push("journal_name");
  if (issns.length < 2) uncertain.push("issn");
  if (!rankMatch) uncertain.push("rank");
  if (years.length === 0) uncertain.push("period");

  const printedNo = /^\s*(\d{1,4})[.)]?\s/.exec(line)?.[1] ?? null;
  return {
    printed_row_number: printedNo,
    journal_name: rawName || null,
    print_issn: issns.length >= 2 || (issns.length === 1 && /p-?issn/i.test(line)) ? (issns[0] ?? null) : null,
    online_issn: issns.length >= 2 ? (issns[1] ?? null) : issns.length === 1 && !/p-?issn/i.test(line) ? (issns[0] ?? null) : null,
    publisher: null,
    rank: rankMatch ? Number(rankMatch[1]) : null,
    previous_rank: null,
    volume: vols[0] ?? null,
    issue: nos[0] ?? null,
    start_year: years[0] ?? null,
    end_volume: vols[1] ?? null,
    end_issue: nos[1] ?? null,
    end_year: years[1] ?? null,
    accreditation_type: lowerLine.includes("baru")
      ? "baru"
      : lowerLine.includes("naik")
        ? "naik"
        : lowerLine.includes("turun")
          ? "turun"
          : null,
    note: null,
    source_page: page,
    evidence_text: line.trim().slice(0, 300),
    confidence: uncertain.length === 0 ? 0.9 : 0.6,
    field_confidence: {
      journal_name: rawName ? 0.9 : 0.2,
      issn: issns.length ? 0.9 : 0.2,
      rank: rankMatch ? 0.9 : 0.2,
      period: years.length ? 0.8 : 0.2,
    },
    uncertain_fields: uncertain,
  };
}

const STOPWORDS = new Set(
  "dan atau yang di ke dari pada untuk dengan dalam terhadap sebagai oleh ini itu adalah serta the of and in on for to a an with by at from is are study analysis analisis studi".split(" "),
);

function tokens(text: string | null | undefined): string[] {
  return (text ?? "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((t) => t.length > 2 && !STOPWORDS.has(t));
}

function overlapScore(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const set = new Set(b);
  const hits = new Set(a.filter((t) => set.has(t)));
  return Math.round(Math.min(1, hits.size / Math.max(3, Math.min(new Set(a).size, 12))) * 100);
}

export class MockProvider implements AIProvider {
  readonly id = "mock" as const;
  readonly model = "mock-demo";
  readonly isDemo = true;

  async extractSkChunk(input: SkChunkInput): Promise<AIResult<SkChunkOutput>> {
    const started = Date.now();
    if (input.mode === "vision") {
      const pages = [];
      for (let p = input.firstPage; p <= input.lastPage; p++) {
        pages.push({ page: p, note: "DEMO: penyedia mock tidak dapat membaca halaman hasil pindai (OCR memerlukan Claude API)." });
      }
      return result(
        {
          document_meta: emptyMeta(),
          journals: [],
          page_notes: pages,
          first_row_continues_previous_chunk: false,
          last_row_continues_next_chunk: false,
        },
        started,
      );
    }

    const allText = input.pages.map((p) => p.text).join("\n");
    const decree = allText.match(/nomor\s*:?\s*([0-9A-Za-z/.\-]+(?:\/[0-9A-Za-z.\-]+)*)/i);
    const journals: SkJournalRow[] = [];
    for (const page of input.pages) {
      for (const line of page.text.split(/\n+/)) {
        const row = parseRow(line, page.page_number);
        if (row) journals.push(row);
      }
    }
    return result(
      {
        document_meta: {
          ...emptyMeta(),
          decree_number: decree?.[1] ?? null,
          decree_date: parseIndonesianDate(allText),
          decree_subject: allText.match(/tentang\s+([^\n]+)/i)?.[1]?.trim() ?? null,
          document_kind: decree ? "initial" : "unknown",
          meta_source_page: decree ? input.pages[0].page_number : null,
        },
        journals,
        page_notes: [],
        first_row_continues_previous_chunk: false,
        last_row_continues_next_chunk: false,
      },
      started,
    );
  }

  async analyzeArticle(input: ArticleInput): Promise<AIResult<ArticleAnalysis>> {
    const started = Date.now();
    const abstractWords = tokens(input.abstract);
    const titleWords = tokens(input.title);
    const freq = new Map<string, number>();
    for (const t of [...titleWords, ...titleWords, ...abstractWords]) freq.set(t, (freq.get(t) ?? 0) + 1);
    const top = [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([t]) => t);
    const wordCount = (input.abstract ?? "").split(/\s+/).filter(Boolean).length;
    const completeness = wordCount >= 120 ? "sufficient" : wordCount >= 40 ? "partial" : "insufficient";
    const missing: string[] = [];
    if (completeness !== "sufficient") missing.push("Lengkapi abstrak (minimal memuat tujuan, metode, dan temuan utama).");
    if (input.keywords.length === 0) missing.push("Tambahkan 3–5 kata kunci.");
    return result(
      {
        title: input.title,
        abstract_summary: input.abstract ? input.abstract.slice(0, 240) : null,
        main_topic: input.title,
        research_objective: null,
        key_concepts: top.slice(0, 5),
        field_of_study: input.fieldOfStudy ?? "Belum ditentukan",
        sub_fields: [],
        keywords: [...new Set([...input.keywords, ...top.slice(0, 5)])],
        methodology: null,
        article_type: "other",
        contribution: null,
        language: "id",
        completeness,
        missing_information: missing,
        search_terms: [...new Set([...input.keywords, ...top])].slice(0, 12),
      },
      started,
    );
  }

  async scoreJournals(input: ScoringInput): Promise<AIResult<JournalScoring>> {
    const started = Date.now();
    const articleTokens = tokens(
      [input.analysis.title, input.analysis.abstract_summary, ...input.analysis.keywords, ...input.analysis.key_concepts].join(" "),
    );
    const fieldTokens = tokens(input.analysis.field_of_study);
    return result(
      {
        scores: input.candidates.map((c) => {
          const scope = c.focus_scope ? overlapScore(articleTokens, tokens(c.focus_scope)) : null;
          const topic = overlapScore(articleTokens, tokens([c.name, c.description, c.focus_scope, ...c.subject_areas].join(" ")));
          const subject = overlapScore(fieldTokens.length ? fieldTokens : articleTokens, tokens([...c.subject_areas, ...c.categories].join(" ")));
          return {
            journal_id: c.journal_id,
            scope_score: scope,
            topic_score: topic,
            methodology_score: c.article_types.length ? 50 : 40,
            subject_score: subject,
            explanation: "DEMO: skor dihitung dari kesamaan kata (token overlap), bukan analisis semantik Claude API.",
            matching_factors: [],
            mismatch_factors: [],
            missing_information: c.focus_scope ? [] : ["Focus & Scope jurnal belum tersedia."],
          };
        }),
      },
      started,
    );
  }

  async testConnection(): Promise<AIResult<{ reply: string }>> {
    return result({ reply: "mock" }, Date.now());
  }
}

function emptyMeta(): SkChunkOutput["document_meta"] {
  return {
    decree_number: null,
    decree_date: null,
    issuing_authority: null,
    legal_basis: [],
    decree_subject: null,
    period_label: null,
    document_kind: "unknown",
    references_previous_decree: null,
    meta_source_page: null,
  };
}
