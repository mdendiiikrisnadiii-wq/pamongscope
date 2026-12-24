export type ChunkMode = "text" | "vision" | "parser";

export interface ChunkPlanEntry {
  index: number;
  first_page: number;
  last_page: number;
  mode: ChunkMode;
  status: "pending" | "running" | "done" | "failed";
  attempts: number;
  rows: number;
  error: string | null;
  claimed_at?: string;
}

/**
 * Split a document into AI chunks: contiguous pages of the same mode (text vs
 * scanned/vision), at most `perChunk` pages each. Keeping modes separate means
 * text pages are sent as cheap text and only scanned pages go through vision.
 */
export function planChunks(
  pages: { page_number: number; needs_ocr: boolean }[],
  perChunk: number,
): ChunkPlanEntry[] {
  const size = Math.max(1, Math.min(10, Math.floor(perChunk) || 1));
  const sorted = [...pages].sort((a, b) => a.page_number - b.page_number);
  const plan: ChunkPlanEntry[] = [];
  let current: ChunkPlanEntry | null = null;

  for (const page of sorted) {
    const mode: ChunkMode = page.needs_ocr ? "vision" : "text";
    const fits =
      current &&
      current.mode === mode &&
      current.last_page === page.page_number - 1 &&
      current.last_page - current.first_page + 1 < size;
    if (fits && current) {
      current.last_page = page.page_number;
    } else {
      current = {
        index: plan.length,
        first_page: page.page_number,
        last_page: page.page_number,
        mode,
        status: "pending",
        attempts: 0,
        rows: 0,
        error: null,
      };
      plan.push(current);
    }
  }
  return plan;
}

export function planMethod(plan: ChunkPlanEntry[]): "text" | "vision" | "mixed" | "parser" {
  const modes = new Set(plan.map((c) => c.mode));
  if (modes.has("parser")) return "parser";
  if (modes.size > 1) return "mixed";
  return modes.has("vision") ? "vision" : "text";
}

/**
 * Plan entries for pages already read by the annex table reader: one done entry
 * per contiguous page range, numbered from `startIndex`.
 */
export function planParserRanges(pageNumbers: number[], rowsByPage: Map<number, number>, startIndex: number): ChunkPlanEntry[] {
  const sorted = [...new Set(pageNumbers)].sort((a, b) => a - b);
  const plan: ChunkPlanEntry[] = [];
  for (const page of sorted) {
    const last = plan.at(-1);
    if (last && last.last_page === page - 1) {
      last.last_page = page;
      last.rows += rowsByPage.get(page) ?? 0;
    } else {
      plan.push({
        index: startIndex + plan.length,
        first_page: page,
        last_page: page,
        mode: "parser",
        status: "done",
        attempts: 0,
        rows: rowsByPage.get(page) ?? 0,
        error: null,
      });
    }
  }
  return plan;
}
