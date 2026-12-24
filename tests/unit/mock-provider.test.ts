import { describe, expect, it } from "vitest";

import { MockProvider } from "@/lib/ai/mock";

describe("MockProvider (DEMO)", () => {
  it("only reports rows literally present in the text and marks results as demo", async () => {
    const res = await new MockProvider().extractSkChunk({
      mode: "text",
      pages: [
        {
          page_number: 2,
          text: "LAMPIRAN\n1.  Jurnal Uji A  2049-3630  0317-8471  Peringkat 3  Vol 1 No 1 2024  Vol 5 No 2 2028\nCatatan tanpa jurnal",
        },
      ],
      totalPages: 2,
      chunkIndex: 0,
      chunksTotal: 1,
    });
    expect(res.isDemo).toBe(true);
    expect(res.data.journals).toHaveLength(1);
    expect(res.data.journals[0]).toMatchObject({
      journal_name: "Jurnal Uji A",
      print_issn: "2049-3630",
      online_issn: "0317-8471",
      rank: 3,
      start_year: 2024,
      end_year: 2028,
      source_page: 2,
    });
  });

  it("does not pretend to OCR scanned pages", async () => {
    const res = await new MockProvider().extractSkChunk({
      mode: "vision",
      pdfBase64: "",
      firstPage: 4,
      lastPage: 5,
      totalPages: 5,
      chunkIndex: 1,
      chunksTotal: 2,
    });
    expect(res.data.journals).toHaveLength(0);
    expect(res.data.page_notes.map((n) => n.page)).toEqual([4, 5]);
  });
});
