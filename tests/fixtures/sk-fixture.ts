/**
 * Builds clearly-labelled TEST decree PDFs ("DATA UJI") for automated tests.
 * These are not real decrees and use no real institution's identity.
 */
import { PDFDocument, StandardFonts } from "pdf-lib";

export function issnCheckDigit(first7: string): string {
  const digits = first7.split("").map(Number);
  const sum = digits.reduce((acc, d, i) => acc + d * (8 - i), 0);
  const check = (11 - (sum % 11)) % 11;
  return check === 10 ? "X" : String(check);
}

/** A valid ISSN derived from a seed number (e.g. 1 → 0000-0019-ish). */
export function testIssn(seed: number): string {
  const first7 = String(2000000 + seed).padStart(7, "0").slice(-7);
  return `${first7.slice(0, 4)}-${first7.slice(4)}${issnCheckDigit(first7)}`;
}

export interface FixtureRow {
  name: string;
  printIssn: string | null;
  onlineIssn: string | null;
  rank: number | null;
  startYear: number;
  endYear: number;
}

export function sampleRows(count: number, offset = 0): FixtureRow[] {
  return Array.from({ length: count }, (_, i) => ({
    name: `Jurnal Uji Kebijakan Publik ${offset + i + 1}`,
    printIssn: testIssn((offset + i) * 2 + 1),
    onlineIssn: testIssn((offset + i) * 2 + 2),
    rank: ((offset + i) % 6) + 1,
    startYear: 2024,
    endYear: 2028,
  }));
}

export async function buildSkPdf(opts: {
  decreeNumber: string;
  rows: FixtureRow[];
  rowsPerPage?: number;
}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const perPage = opts.rowsPerPage ?? 20;

  const cover = doc.addPage([595, 842]);
  let y = 780;
  const line = (page: typeof cover, text: string, f = font, size = 11) => {
    page.drawText(text, { x: 50, y, size, font: f });
    y -= size + 8;
  };
  line(cover, "DOKUMEN UJI OTOMATIS - DATA UJI, BUKAN SK RESMI", bold, 12);
  line(cover, `Nomor: ${opts.decreeNumber}`);
  line(cover, "tentang Peringkat Akreditasi Jurnal Ilmiah (Data Uji)");
  line(cover, "Ditetapkan di Kota Uji pada tanggal 15 Januari 2026");
  line(cover, "Menimbang: bahwa dokumen ini dibuat untuk pengujian perangkat lunak.");

  for (let start = 0; start < opts.rows.length; start += perPage) {
    const page = doc.addPage([595, 842]);
    y = 790;
    line(page, "LAMPIRAN - DAFTAR JURNAL (DATA UJI)", bold, 11);
    opts.rows.slice(start, start + perPage).forEach((r, i) => {
      const parts = [
        `${start + i + 1}.`,
        r.name,
        r.printIssn ?? "",
        r.onlineIssn ?? "",
        r.rank ? `Peringkat ${r.rank}` : "",
        `Vol 1 No 1 ${r.startYear}`,
        `Vol 5 No 2 ${r.endYear}`,
      ].filter(Boolean);
      line(page, parts.join("  "), font, 9);
    });
  }
  return doc.save();
}

export interface AnnexRow {
  no: number;
  name: string[];
  issn: string;
  publisher: string[];
  statement: string[];
}

export interface AnnexSection {
  rank: number;
  rows: AnnexRow[];
}

/**
 * A TEST annex in the five-column layout of the ministry's accreditation
 * decrees (NO | NAMA JURNAL | EISSN | NAMA PENERBIT | PERINGKAT). Cells are
 * written one after another (number, name, ISSN, publisher, status), as the
 * real documents are. `splitAfterLines` cuts the last row of the first table
 * page so that it continues at the top of the next page.
 */
export async function buildAnnexTablePdf(opts: {
  decreeNumber: string;
  coverLetterNumber: string;
  sections: AnnexSection[];
  rowsOnFirstTablePage: number;
  splitAfterLines?: number;
}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.TimesRoman);
  const bold = await doc.embedFont(StandardFonts.TimesRomanBold);
  const size = 10;
  const lh = 13;

  const letter = doc.addPage([612, 1008]);
  let ly = 940;
  const say = (text: string, x = 60) => {
    letter.drawText(text, { x, y: ly, size, font });
    ly -= lh + 4;
  };
  say("DOKUMEN UJI OTOMATIS - DATA UJI, BUKAN SURAT RESMI");
  say(`Nomor : ${opts.coverLetterNumber}`);
  say("Hal : Pemberitahuan Hasil Akreditasi Jurnal (Data Uji)");
  say(`Sehubungan dengan Surat Keputusan Nomor ${opts.decreeNumber} tanggal 2 Maret 2026, kami sampaikan hasilnya.`);

  const decree = doc.addPage([612, 1008]);
  let dy = 940;
  const centre = (text: string) => {
    decree.drawText(text, { x: 120, y: dy, size, font });
    dy -= lh + 2;
  };
  centre("KEPUTUSAN");
  centre("KEPALA LEMBAGA UJI");
  centre(`NOMOR ${opts.decreeNumber}`);
  centre("TENTANG");
  centre("PERINGKAT AKREDITASI JURNAL UJI PERIODE 1 TAHUN 2026");
  centre("KEPALA LEMBAGA UJI,");
  centre("KEENAM : Keputusan Nomor 9/UJI/2025 tentang Peringkat Akreditasi Jurnal Uji dicabut dan dinyatakan tidak berlaku.");
  centre("Ditetapkan di Kota Uji");
  centre("pada tanggal 2 Maret 2026");

  const col = { no: 82, name: 99, issn: 219, publisher: 290, statement: 410 };
  let page = doc.addPage([612, 1008]);
  let y = 0;
  const header = () => {
    const hy = 918;
    page.drawText("NO", { x: 59, y: hy, size, font: bold });
    page.drawText("NAMA JURNAL", { x: 107, y: hy, size, font: bold });
    page.drawText("EISSN", { x: 230, y: hy, size, font: bold });
    page.drawText("NAMA PENERBIT", { x: 291, y: hy, size, font: bold });
    page.drawText("PERINGKAT", { x: 452, y: hy, size, font: bold });
    y = 896;
  };
  const cell = (x: number, top: number, lines: string[]) =>
    lines.forEach((t, i) => page.drawText(t, { x, y: top - i * lh, size, font }));
  header();

  let written = 0;
  for (const section of opts.sections) {
    page.drawText(`PERINGKAT ${section.rank}`, { x: 265, y, size, font: bold });
    y -= lh + 10;
    for (const row of section.rows) {
      const height = Math.max(row.name.length, row.publisher.length, row.statement.length);
      const isSplit = written === opts.rowsOnFirstTablePage - 1 && opts.splitAfterLines != null;
      const firstPart = isSplit ? opts.splitAfterLines! : height;
      const top = y;
      const noText = String(row.no);
      page.drawText(noText, { x: col.no + 14 - font.widthOfTextAtSize(noText, size), y: top - ((firstPart - 1) * lh) / 2, size, font });
      cell(col.name, top, row.name.slice(0, firstPart));
      page.drawText(row.issn, { x: col.issn, y: top, size, font });
      cell(col.publisher, top, row.publisher.slice(0, firstPart));
      cell(col.statement, top, row.statement.slice(0, firstPart));
      y = top - firstPart * lh - 8;
      written++;
      if (written === opts.rowsOnFirstTablePage) {
        page = doc.addPage([612, 1008]);
        header();
        if (isSplit) {
          cell(col.name, y, row.name.slice(firstPart));
          cell(col.publisher, y, row.publisher.slice(firstPart));
          cell(col.statement, y, row.statement.slice(firstPart));
          y -= Math.max(0, height - firstPart) * lh + 8;
        }
      }
    }
  }
  y -= 50;
  page.drawText("KEPALA LEMBAGA UJI,", { x: 256, y, size, font });
  page.drawText("TTD", { x: 256, y: y - lh * 2, size, font });
  return doc.save();
}
