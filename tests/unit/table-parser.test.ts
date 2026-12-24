import { describe, expect, it } from "vitest";

import { extractPdfPages } from "@/lib/pdf/extract";
import { parseAccreditationTable, parseDecreeMeta, parseStatement } from "@/lib/sk/table-parser";

import { buildAnnexTablePdf, buildSkPdf, sampleRows, testIssn } from "../fixtures/sk-fixture";

async function parsePdf(bytes: Uint8Array) {
  const { pages } = await extractPdfPages(bytes, { withItems: true });
  return parseAccreditationTable(
    pages.map((p) => ({ page_number: p.page_number, items: p.items ?? [] })),
    pages.map((p) => ({ page_number: p.page_number, text: p.text })),
  );
}

const compact = (issn: string) => issn.replace("-", "");

describe("parseStatement", () => {
  it("reads the target rank, not the previous one, when a rank goes up or down", () => {
    expect(parseStatement("Reakreditasi Naik Peringkat dari Peringkat 5 ke Peringkat 2 mulai Volume 12 Nomor 3 Tahun 2025 sampai Volume 17 Nomor 2 Tahun 2030")).toEqual({
      reaccreditation: true,
      movement: "naik",
      rank: 2,
      previous_rank: 5,
      volume: "12",
      issue: "3",
      start_year: 2025,
      end_volume: "17",
      end_issue: "2",
      end_year: 2030,
    });
    const down = parseStatement("Akreditasi Turun Peringkat dari Peringkat 3 ke Peringkat 4 mulai Volume 10 Nomor 1 Tahun 2025 sampai Volume 14 Nomor 2 Tahun 2029");
    expect(down).toMatchObject({ reaccreditation: false, movement: "turun", rank: 4, previous_rank: 3 });
  });

  it("handles new and unchanged ranks and line breaks inside the sentence", () => {
    expect(parseStatement("Akreditasi Baru Peringkat 1\nmulai Volume 10 Nomor 2\nTahun 2023 sampai Volume\n15 Nomor 1 Tahun 2028")).toMatchObject({
      movement: "baru",
      rank: 1,
      previous_rank: null,
      start_year: 2023,
      end_year: 2028,
    });
    expect(parseStatement("Reakreditasi Tetap di Peringkat 6 mulai Volume 1 Nomor 2 Tahun 2025 sampai Volume 6 Nomor 1 Tahun 2030")).toMatchObject({
      movement: "tetap",
      rank: 6,
      previous_rank: 6,
    });
  });

  it("rejects incomplete or extended sentences instead of guessing", () => {
    expect(parseStatement("Akreditasi Baru Peringkat 4 mulai Volume 4 Nomor 2")).toBeNull();
    expect(parseStatement("Akreditasi Baru Peringkat 7 mulai Volume 1 Nomor 1 Tahun 2024 sampai Volume 5 Nomor 2 Tahun 2028")).toBeNull();
    expect(parseStatement("Akreditasi Baru Peringkat 4 mulai Volume 1 Nomor 1 Tahun 2024 sampai Volume 5 Nomor 2 Tahun 2028 DIREKTUR JENDERAL")).toBeNull();
    expect(parseStatement("Akreditasi Baru Peringkat 4 mulai Volume 1 Nomor 1 Tahun 2028 sampai Volume 5 Nomor 2 Tahun 2024")).toBeNull();
  });
});

describe("parseDecreeMeta", () => {
  it("takes the decree number from the decree, not from the cover letter", () => {
    const meta = parseDecreeMeta([
      { page_number: 1, text: "Nomor : 862/UJI/2026\nHal : Pemberitahuan\nSurat Keputusan Nomor 355/UJI/2026 tanggal 24 Juli 2026" },
      {
        page_number: 3,
        text: "KEPUTUSAN\nKEPALA LEMBAGA UJI\nNOMOR 355/UJI/2026\nTENTANG\nPERINGKAT AKREDITASI JURNAL UJI PERIODE 3 TAHUN 2025\nKEPALA LEMBAGA UJI,\nKeputusan Nomor 10/UJI/2025 tentang Peringkat Akreditasi dicabut dan dinyatakan tidak berlaku.\nDitetapkan di Jakarta\npada tanggal 24 Juli 2026",
      },
    ]);
    expect(meta).toMatchObject({
      decree_number: "355/UJI/2026",
      decree_date: "2026-07-24",
      issuing_authority: "KEPALA LEMBAGA UJI",
      decree_subject: "PERINGKAT AKREDITASI JURNAL UJI PERIODE 3 TAHUN 2025",
      period_label: "Periode 3 Tahun 2025",
      meta_source_page: 3,
    });
    expect(meta.references_previous_decree).toContain("10/UJI/2025");
  });
});

describe("parseAccreditationTable on a five-column annex", () => {
  const goodIssn = [testIssn(11), testIssn(12), testIssn(13), testIssn(14), testIssn(15)].map(compact);

  const build = () =>
    buildAnnexTablePdf({
      decreeNumber: "355/UJI/2026",
      coverLetterNumber: "862/UJI/2026",
      rowsOnFirstTablePage: 3,
      splitAfterLines: 2,
      sections: [
        {
          rank: 2,
          rows: [
            { no: 1, name: ["Jurnal Uji", "Tata Kelola"], issn: goodIssn[0], publisher: ["Lembaga Uji"], statement: ["Akreditasi Baru Peringkat 2", "mulai Volume 3 Nomor 1", "Tahun 2024 sampai Volume", "7 Nomor 2 Tahun 2028"] },
            { no: 2, name: ["Jurnal Uji Kebijakan"], issn: "2354911", publisher: ["Universitas", "Uji Nasional"], statement: ["Reakreditasi Naik Peringkat", "dari Peringkat 3 ke Peringkat", "2 mulai Volume 9 Nomor 1", "Tahun 2025 sampai Volume", "13 Nomor 2 Tahun 2029"] },
            { no: 3, name: ["Jurnal Uji", "Administrasi", "Negara Daerah"], issn: goodIssn[2], publisher: ["Asosiasi", "Uji Daerah", "Indonesia"], statement: ["Reakreditasi Tetap di", "Peringkat 2 mulai Volume 21", "Nomor 1 Tahun 2025 sampai", "Volume 25 Nomor 2 Tahun", "2029"] },
          ],
        },
        {
          rank: 4,
          rows: [
            { no: 1, name: ["Jurnal Uji Hukum"], issn: goodIssn[3], publisher: ["Fakultas Uji"], statement: ["Akreditasi Turun Peringkat", "dari Peringkat 3 ke Peringkat", "4 mulai Volume 15 Nomor 2", "Tahun 2025 sampai Volume", "20 Nomor 1 Tahun 2030"] },
            { no: 3, name: ["Jurnal Uji Ekonomi"], issn: goodIssn[4], publisher: ["Universitas Uji"], statement: ["Akreditasi Baru Peringkat 5", "mulai Volume 1 Nomor 1", "Tahun 2024 sampai Volume", "5 Nomor 2 Tahun 2028"] },
          ],
        },
      ],
    });

  it("reads every row literally, across page breaks, and stops before the signature", async () => {
    const result = await parsePdf(await build());
    expect(result.recognized).toBe(true);
    expect(result.table_pages).toEqual([3, 4]);
    expect(result.rows).toHaveLength(5);

    const [first, second, third, fourth] = result.rows;
    expect(first).toMatchObject({ printed_no: 1, section_rank: 2, journal_name: "Jurnal Uji Tata Kelola", publisher: "Lembaga Uji", source_page: 3 });
    expect(first.issn).toBe(testIssn(11));
    expect(first.parsed).toMatchObject({ movement: "baru", rank: 2, volume: "3", issue: "1", start_year: 2024, end_volume: "7", end_issue: "2", end_year: 2028 });

    // A seven-digit ISSN is printed in the decree: kept as printed and flagged, never completed.
    expect(second.issn).toBe("2354911");
    expect(second.problems).toContain("issn_invalid");
    expect(second.parsed).toMatchObject({ movement: "naik", rank: 2, previous_rank: 3, reaccreditation: true });

    // The third row is cut after two lines and continues on page 4.
    expect(third.pages).toEqual([3, 4]);
    expect(third.problems).toContain("split_row");
    expect(third.journal_name).toBe("Jurnal Uji Administrasi Negara Daerah");
    expect(third.publisher).toBe("Asosiasi Uji Daerah Indonesia");
    expect(third.parsed).toMatchObject({ movement: "tetap", rank: 2, end_year: 2029 });

    expect(fourth).toMatchObject({ section_rank: 4, printed_no: 1 });
    expect(fourth.parsed).toMatchObject({ movement: "turun", rank: 4, previous_rank: 3 });
    expect(fourth.statement).not.toMatch(/KEPALA|TTD/);
  });

  it("flags a rank that contradicts its section and a gap in the numbering", async () => {
    const result = await parsePdf(await build());
    const last = result.rows[4];
    expect(last.parsed?.rank).toBe(5);
    expect(last.problems).toContain("rank_section_mismatch");
    expect(result.sections.find((s) => s.rank === 4)?.missing_numbers).toEqual([2]);
    expect(result.warnings.join(" ")).toMatch(/Peringkat 4: nomor urut 2 tidak ditemukan/);
  });

  it("reads the decree metadata and ignores the cover letter number", async () => {
    const result = await parsePdf(await build());
    expect(result.meta.decree_number).toBe("355/UJI/2026");
    expect(result.meta.decree_date).toBe("2026-03-02");
    expect(result.meta.references_previous_decree).toContain("9/UJI/2025");
  });

  it("declines other layouts so they go to AI extraction", async () => {
    const result = await parsePdf(await buildSkPdf({ decreeNumber: "SK-UJI/1", rows: sampleRows(4) }));
    expect(result.recognized).toBe(false);
    expect(result.rows).toHaveLength(0);
    expect(result.reason).toMatch(/tidak ditemukan/);
  });
});
