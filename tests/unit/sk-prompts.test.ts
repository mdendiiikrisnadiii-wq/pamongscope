import { describe, expect, it } from "vitest";

import { skTextChunkPrompt } from "@/lib/ai/prompts";

const pages = [
  { page_number: 7, text: "isi halaman 7" },
  { page_number: 8, text: "isi halaman 8" },
];

describe("skTextChunkPrompt", () => {
  it("gives the next page as read-only context and asks for the cut row whole", () => {
    const prompt = skTextChunkPrompt({
      pages,
      contextPage: { page_number: 9, text: "isi halaman 9" },
      previousChunkSawFirstPage: true,
      totalPages: 20,
      chunkIndex: 3,
      chunksTotal: 10,
    });
    expect(prompt).toContain('<next_page_context number="9">');
    expect(prompt).toContain("Do not report rows that start on it");
    expect(prompt).toContain("skip that fragment");
    expect(prompt).toContain("pages 7–8");
  });

  it("reports edge fragments with continuation flags when no neighbour saw them", () => {
    const prompt = skTextChunkPrompt({ pages, totalPages: 8, chunkIndex: 0, chunksTotal: 1 });
    expect(prompt).not.toContain("next_page_context");
    expect(prompt).toContain("first_row_continues_previous_chunk to true");
    expect(prompt).toContain("last_row_continues_next_chunk to true");
  });
});
