import { cleanIssn } from "@/lib/issn";

/**
 * Deterministic reader for the annex table used by the ministry's journal
 * accreditation decrees (columns NO | NAMA JURNAL | EISSN | NAMA PENERBIT |
 * PERINGKAT, rows grouped under "PERINGKAT n" section headings, and the
 * status, rank and period written as one sentence in the last column).
 *
 * It works on positioned text items from the PDF text layer, so every value it
 * returns is a literal copy of what is printed. It never guesses: rows or
 * values it cannot read are returned with a problem code for the reviewer, and
 * when the page layout does not look like this table at all, `recognized` is
 * false and the caller falls back to AI extraction.
 */

export interface PdfTextItem {
  str: string;
  x: number;
  y: number;
  width: number;
  hasEOL: boolean;
}

export interface PdfPageItems {
  page_number: number;
  items: PdfTextItem[];
}

export type StatementMovement = "baru" | "tetap" | "naik" | "turun";

export interface ParsedStatement {
  reaccreditation: boolean;
  movement: StatementMovement;
  rank: number;
  previous_rank: number | null;
  volume: string;
  issue: string;
  start_year: number;
  end_volume: string;
  end_issue: string;
  end_year: number;
}

export interface ParsedTableRow {
  printed_no: number;
  section_rank: number | null;
  journal_name: string | null;
  issn_printed: string | null;
  issn: string | null;
  publisher: string | null;
  statement: string | null;
  parsed: ParsedStatement | null;
  source_page: number;
  pages: number[];
  evidence_text: string;
  problems: TableRowProblem[];
}

export type TableRowProblem =
  | "statement_unparsed"
  | "rank_section_mismatch"
  | "issn_missing"
  | "issn_invalid"
  | "name_missing"
  | "split_row";

export interface TableSection {
  rank: number;
  rows: number;
  first_page: number;
  missing_numbers: number[];
  duplicate_numbers: number[];
}

export interface ParsedDocumentMeta {
  decree_number?: string;
  decree_date?: string;
  issuing_authority?: string;
  decree_subject?: string;
  period_label?: string;
  references_previous_decree?: string;
  meta_source_page?: number;
}

export interface TableParseResult {
  recognized: boolean;
  /** Which ISSN the single ISSN column holds, from its heading (EISSN / P-ISSN). */
  issn_column: "print" | "online";
  reason: string | null;
  table_pages: number[];
  rows: ParsedTableRow[];
  sections: TableSection[];
  warnings: string[];
  meta: ParsedDocumentMeta;
}

type Column = "no" | "name" | "issn" | "publisher" | "statement";

interface Header {
  y: number;
  streamIndex: number;
  issnColumn: "print" | "online";
  labels: Record<Column, { x: number; width: number }>;
}

interface Layout {
  nameLeft: number;
  issnLeft: number;
  publisherLeft: number;
  statementLeft: number;
}

const ISSN_TOKEN = /^(?:\d{4}-?\d{3}[\dXx]|\d{7,9})$/;
const ROW_NUMBER = /^(\d{1,4})\.?$/;
const SECTION_HEADING = /^PERINGKAT\s+([1-6])$/;
const MONTHS: Record<string, number> = {
  januari: 1, februari: 2, maret: 3, april: 4, mei: 5, juni: 6,
  juli: 7, agustus: 8, september: 9, oktober: 10, november: 11, desember: 12,
};

const STATEMENT = new RegExp(
  "^(Akreditasi|Reakreditasi)\\s+" +
    "(?:Baru\\s+Peringkat\\s+([1-6])" +
    "|Tetap\\s+di\\s+Peringkat\\s+([1-6])" +
    "|(Naik|Turun)\\s+Peringkat\\s+dari\\s+Peringkat\\s+([1-6])\\s+ke\\s+Peringkat\\s+([1-6]))" +
    "\\s+mulai\\s+Volume\\s+(\\S+)\\s+Nomor\\s+(\\S+)\\s+Tahun\\s+(\\d{4})" +
    "\\s+sampai\\s+Volume\\s+(\\S+)\\s+Nomor\\s+(\\S+)\\s+Tahun\\s+(\\d{4})\\.?$",
  "i",
);

const squash = (s: string) => s.replace(/\s+/g, " ").trim();

/** Parse the sentence in the PERINGKAT column. Returns null unless the whole sentence matches. */
export function parseStatement(text: string | null | undefined): ParsedStatement | null {
  if (!text) return null;
  const m = STATEMENT.exec(squash(text));
  if (!m) return null;
  const [, kind, baruRank, tetapRank, direction, fromRank, toRank, vol, no, startYear, endVol, endNo, endYear] = m;
  let movement: StatementMovement;
  let rank: number;
  let previous: number | null;
  if (baruRank) {
    movement = "baru";
    rank = Number(baruRank);
    previous = null;
  } else if (tetapRank) {
    movement = "tetap";
    rank = Number(tetapRank);
    previous = rank;
  } else {
    movement = direction.toLowerCase() === "naik" ? "naik" : "turun";
    rank = Number(toRank);
    previous = Number(fromRank);
  }
  const start = Number(startYear);
  const end = Number(endYear);
  if (end < start) return null;
  return {
    reaccreditation: kind.toLowerCase() === "reakreditasi",
    movement,
    rank,
    previous_rank: previous,
    volume: vol,
    issue: no,
    start_year: start,
    end_volume: endVol,
    end_issue: endNo,
    end_year: end,
  };
}

function isBlank(item: PdfTextItem) {
  return item.str.trim() === "";
}

function findHeader(page: PdfPageItems): Header | null {
  const items = page.items;
  for (let i = 0; i < items.length; i++) {
    if (!/^NO\.?$/i.test(items[i].str.trim())) continue;
    const y = items[i].y;
    const sameRow = items
      .map((it, idx) => ({ it, idx }))
      .filter(({ it }) => !isBlank(it) && Math.abs(it.y - y) <= 2.5)
      .sort((a, b) => a.it.x - b.it.x);
    const find = (re: RegExp) => sameRow.find(({ it }) => re.test(it.str.trim()));
    const name = find(/NAMA\s+JURNAL/i);
    const issn = find(/^(E-?|P-?)?ISSN$/i);
    const publisher = find(/PENERBIT/i);
    const rank = find(/^PERINGKAT$/i);
    if (!name || !issn || !publisher || !rank) continue;
    const ordered = [items[i].x, name.it.x, issn.it.x, publisher.it.x, rank.it.x];
    if (ordered.some((x, k) => k > 0 && x <= ordered[k - 1])) continue;
    const label = (it: PdfTextItem) => ({ x: it.x, width: it.width });
    return {
      y,
      streamIndex: Math.max(...sameRow.map((r) => r.idx)),
      issnColumn: /^P/i.test(issn.it.str.trim()) ? "print" : "online",
      labels: {
        no: label(items[i]),
        name: label(name.it),
        issn: label(issn.it),
        publisher: label(publisher.it),
        statement: label(rank.it),
      },
    };
  }
  return null;
}

/**
 * Left edge of the busiest column within (lo, hi): line-start x positions are
 * binned to whole points and neighbouring bins are pooled, so 98.4 and 99.1
 * count as one column. Returns the smallest x seen in the winning window.
 */
function columnStart(pages: { page: PdfPageItems; header: Header }[], lo: number, hi: number): number | null {
  const counts = new Map<number, number>();
  const minX = new Map<number, number>();
  for (const { page, header } of pages) {
    let lineStart = true;
    let previous: PdfTextItem | null = null;
    page.items.forEach((it, idx) => {
      if (idx <= header.streamIndex) return;
      if (it.str === "" && it.hasEOL) {
        lineStart = true;
        return;
      }
      if (isBlank(it)) return;
      // A line starts after an end-of-line marker or wherever the baseline moves.
      if (previous && (previous.hasEOL || Math.abs(previous.y - it.y) > 1.5)) lineStart = true;
      if (lineStart && it.x > lo && it.x < hi) {
        const key = Math.round(it.x);
        counts.set(key, (counts.get(key) ?? 0) + 1);
        minX.set(key, Math.min(minX.get(key) ?? Infinity, it.x));
      }
      lineStart = false;
      previous = it;
    });
  }
  let best: number | null = null;
  let bestCount = 0;
  for (const key of counts.keys()) {
    const pooled = (counts.get(key - 1) ?? 0) + (counts.get(key) ?? 0) + (counts.get(key + 1) ?? 0);
    if (pooled > bestCount) {
      bestCount = pooled;
      best = Math.min(minX.get(key - 1) ?? Infinity, minX.get(key) ?? Infinity, minX.get(key + 1) ?? Infinity);
    }
  }
  return best;
}

function deriveLayout(pages: { page: PdfPageItems; header: Header }[]): Layout | null {
  const h = pages[0].header.labels;
  // Cells are left-aligned and their labels centred, so a column's text starts at
  // or before its label, and the status column starts after the publisher label.
  const nameLeft = columnStart(pages, h.no.x + h.no.width, h.issn.x);
  const statementLeft = columnStart(pages, h.publisher.x + 1, 10_000);
  if (nameLeft == null || statementLeft == null) return null;
  const publisherLeft = columnStart(pages, h.issn.x + h.issn.width, statementLeft - 10);
  if (publisherLeft == null) return null;
  let issnLeft = Infinity;
  for (const { page, header } of pages) {
    page.items.forEach((it, idx) => {
      if (idx > header.streamIndex && ISSN_TOKEN.test(it.str.trim()) && it.x > nameLeft + 20 && it.x < publisherLeft) {
        issnLeft = Math.min(issnLeft, it.x);
      }
    });
  }
  if (!Number.isFinite(issnLeft)) issnLeft = h.issn.x - 12;
  if (!(nameLeft < issnLeft && issnLeft < publisherLeft && publisherLeft < statementLeft)) return null;
  return { nameLeft, issnLeft, publisherLeft, statementLeft };
}

function columnOf(x: number, l: Layout): Column {
  if (x < l.nameLeft - 1.5) return "no";
  if (x < l.issnLeft - 1.5) return "name";
  if (x < l.publisherLeft - 1.5) return "issn";
  if (x < l.statementLeft - 1.5) return "publisher";
  return "statement";
}

interface Cell {
  text: string;
  last: PdfTextItem | null;
}

interface WorkingRow {
  no: number;
  section: number | null;
  page: number;
  pages: Set<number>;
  bandPage: number;
  minY: number;
  cells: Record<Exclude<Column, "no">, Cell>;
}

function appendToCell(cell: Cell, item: PdfTextItem) {
  const str = item.str;
  if (!cell.last) {
    cell.text = str;
  } else {
    const sameLine = Math.abs(cell.last.y - item.y) <= 1.5;
    const touching = item.x <= cell.last.x + cell.last.width + 1;
    cell.text += sameLine && touching ? str : ` ${str}`;
  }
  cell.last = item;
}

function newRow(no: number, section: number | null, page: number, y: number): WorkingRow {
  const empty = (): Cell => ({ text: "", last: null });
  return {
    no,
    section,
    page,
    pages: new Set([page]),
    bandPage: page,
    minY: y,
    cells: { name: empty(), issn: empty(), publisher: empty(), statement: empty() },
  };
}

const ISO_DATE = (d: number, m: number, y: number) =>
  `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/** Decree metadata as printed on the decree pages (not the cover letter). */
export function parseDecreeMeta(pages: { page_number: number; text: string }[]): ParsedDocumentMeta {
  const meta: ParsedDocumentMeta = {};
  for (const { page_number, text } of pages) {
    const flat = squash(text);
    if (!meta.decree_number) {
      // The decree heading is upper case ("KEPUTUSAN ... NOMOR 355/..."); the cover
      // letter's own number is written "Nomor : 862/..." and is deliberately skipped.
      const m = /\bKEPUTUSAN\b([A-Z0-9 ,.'()-]{0,300}?)\bNOMOR\s+([0-9][\w./-]*\/\d{4})\b/.exec(flat);
      if (m) {
        meta.decree_number = m[2];
        meta.meta_source_page = page_number;
        const authority = squash(m[1]);
        if (authority.length >= 10) meta.issuing_authority = authority;
        const subject = /\bNOMOR\s+[0-9][\w./-]*\/\d{4}\s+TENTANG\s+([A-Z0-9 ,.'()-]{5,300}?)\s+(?:DIREKTUR|MENTERI|KEPALA|DENGAN RAHMAT)\b/.exec(flat);
        if (subject) meta.decree_subject = squash(subject[1]);
      }
    }
    if (!meta.decree_date) {
      const d = /Ditetapkan\s+di\s+[A-Za-z .'-]{2,40}?\s+pada\s+tanggal\s+(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/i.exec(flat);
      const month = d ? MONTHS[d[2].toLowerCase()] : undefined;
      if (d && month) meta.decree_date = ISO_DATE(Number(d[1]), month, Number(d[3]));
    }
    if (!meta.period_label) {
      const p = /\bPERIODE\s+([0-9IVX]+)\s+TAHUN\s+(\d{4})\b/i.exec(flat);
      if (p) meta.period_label = `Periode ${p[1]} Tahun ${p[2]}`;
    }
    if (!meta.references_previous_decree) {
      // "Keputusan ... Nomor X tentang ... dicabut": the clause revoking an earlier decree.
      for (const r of flat.matchAll(/\bNomor\s+([0-9][\w./-]*\/\d{4})\s+tentang\s+(?:(?!\bNomor\b)[^.;]){0,200}?\bdicabut\b/gi)) {
        if (r[1] !== meta.decree_number) {
          meta.references_previous_decree = `${r[1]} (dinyatakan dicabut oleh SK ini)`;
          break;
        }
      }
    }
  }
  return meta;
}

function finishRow(w: WorkingRow): ParsedTableRow {
  const name = squash(w.cells.name.text) || null;
  const issnPrinted = squash(w.cells.issn.text) || null;
  const publisher = squash(w.cells.publisher.text) || null;
  const statement = squash(w.cells.statement.text) || null;
  const parsed = parseStatement(statement);
  const problems: TableRowProblem[] = [];
  if (!name) problems.push("name_missing");
  if (!parsed) problems.push("statement_unparsed");
  if (parsed && w.section != null && parsed.rank !== w.section) problems.push("rank_section_mismatch");

  const issnToken = issnPrinted && ISSN_TOKEN.test(issnPrinted.replace(/\s+/g, "")) ? issnPrinted.replace(/\s+/g, "") : issnPrinted;
  const issn = cleanIssn(issnToken);
  if (!issn) problems.push("issn_missing");
  else if (!/^\d{4}-\d{3}[\dX]$/.test(issn) || !isValidCheck(issn)) problems.push("issn_invalid");

  const pages = [...w.pages].sort((a, b) => a - b);
  if (pages.length > 1) problems.push("split_row");
  const evidence = [`${w.no}`, name, issnPrinted, publisher, statement].filter(Boolean).join(" | ");
  return {
    printed_no: w.no,
    section_rank: w.section,
    journal_name: name,
    issn_printed: issnPrinted,
    issn,
    publisher,
    statement,
    parsed,
    source_page: w.page,
    pages,
    evidence_text: evidence.slice(0, 600),
    problems,
  };
}

function isValidCheck(issn: string): boolean {
  const c = issn.replace("-", "");
  let total = 0;
  for (let i = 0; i < 7; i++) total += Number(c[i]) * (8 - i);
  const expected = (11 - (total % 11)) % 11;
  return expected === 10 ? c[7] === "X" : c[7] === String(expected);
}

/** Share of rows whose status sentence must parse for the layout to count as recognised. */
export const MIN_PARSED_SHARE = 0.97;

export function parseAccreditationTable(
  pages: PdfPageItems[],
  pageTexts: { page_number: number; text: string }[] = [],
): TableParseResult {
  const warnings: string[] = [];
  const meta = parseDecreeMeta(pageTexts);
  const withHeader = pages
    .map((page) => ({ page, header: findHeader(page) }))
    .filter((p): p is { page: PdfPageItems; header: Header } => p.header != null);

  const issnColumn = withHeader[0]?.header.issnColumn ?? "online";
  const empty = (reason: string): TableParseResult => ({
    recognized: false,
    issn_column: issnColumn,
    reason,
    table_pages: withHeader.map((p) => p.page.page_number),
    rows: [],
    sections: [],
    warnings,
    meta,
  });
  if (withHeader.length === 0) return empty("Tabel lampiran dengan kolom NO, NAMA JURNAL, EISSN, NAMA PENERBIT, PERINGKAT tidak ditemukan.");

  const layout = deriveLayout(withHeader);
  if (!layout) return empty("Posisi kolom tabel tidak dapat ditentukan.");

  const rows: ParsedTableRow[] = [];
  let section: number | null = null;
  let current: WorkingRow | null = null;
  const orphanPages = new Set<number>();

  for (const { page, header } of withHeader) {
    let ended = false;
    page.items.forEach((item, idx) => {
      if (ended || idx <= header.streamIndex || isBlank(item)) return;
      if (Math.abs(item.y - header.y) <= 2.5) return;
      const text = item.str.trim();
      const column = columnOf(item.x, layout);

      const heading = SECTION_HEADING.exec(text);
      if (heading && column !== "statement" && column !== "name") {
        if (current) rows.push(finishRow(current));
        current = null;
        section = Number(heading[1]);
        return;
      }

      const rowNo = column === "no" ? ROW_NUMBER.exec(text) : null;
      if (rowNo) {
        if (current) rows.push(finishRow(current));
        current = newRow(Number(rowNo[1]), section, page.page_number, item.y);
        return;
      }

      if (!current) {
        orphanPages.add(page.page_number);
        return;
      }
      if (column === "no") {
        orphanPages.add(page.page_number);
        return;
      }
      if (current.bandPage === page.page_number) {
        // Text far below the current row on the same page is not part of the table
        // (signature block, closing text).
        if (item.y < current.minY - 24) {
          ended = true;
          return;
        }
        current.minY = Math.min(current.minY, item.y);
      } else {
        // The row continues at the top of a new page.
        current.bandPage = page.page_number;
        current.minY = item.y;
      }
      current.pages.add(page.page_number);
      appendToCell(current.cells[column], item);
    });
  }
  if (current) rows.push(finishRow(current));

  if (orphanPages.size > 0) {
    warnings.push(`Teks di luar baris tabel pada hal. ${[...orphanPages].sort((a, b) => a - b).join(", ")}; periksa halaman tersebut.`);
  }

  const sections = summariseSections(rows);
  for (const s of sections) {
    if (s.missing_numbers.length) warnings.push(`Peringkat ${s.rank}: nomor urut ${s.missing_numbers.slice(0, 20).join(", ")} tidak ditemukan di tabel.`);
    if (s.duplicate_numbers.length) warnings.push(`Peringkat ${s.rank}: nomor urut ${s.duplicate_numbers.slice(0, 20).join(", ")} muncul lebih dari sekali.`);
  }

  const parsedShare = rows.length ? rows.filter((r) => r.parsed).length / rows.length : 0;
  if (rows.length < 3 || parsedShare < MIN_PARSED_SHARE) {
    return {
      ...empty(
        rows.length < 3
          ? "Tabel lampiran tidak memuat baris jurnal yang dapat dibaca."
          : `Hanya ${Math.round(parsedShare * 100)}% kalimat status yang sesuai format; tabel dibaca AI.`,
      ),
      warnings,
    };
  }

  return {
    recognized: true,
    issn_column: issnColumn,
    reason: null,
    table_pages: withHeader.map((p) => p.page.page_number),
    rows,
    sections,
    warnings,
    meta,
  };
}

function summariseSections(rows: ParsedTableRow[]): TableSection[] {
  const bySection = new Map<number, ParsedTableRow[]>();
  for (const r of rows) {
    const key = r.section_rank ?? 0;
    bySection.set(key, [...(bySection.get(key) ?? []), r]);
  }
  return [...bySection.entries()]
    .filter(([rank]) => rank > 0)
    .sort(([a], [b]) => a - b)
    .map(([rank, list]) => {
      const seen = new Map<number, number>();
      for (const r of list) seen.set(r.printed_no, (seen.get(r.printed_no) ?? 0) + 1);
      const max = Math.max(...list.map((r) => r.printed_no));
      const missing: number[] = [];
      for (let n = 1; n <= max; n++) if (!seen.has(n)) missing.push(n);
      return {
        rank,
        rows: list.length,
        first_page: Math.min(...list.map((r) => r.source_page)),
        missing_numbers: missing,
        duplicate_numbers: [...seen.entries()].filter(([, c]) => c > 1).map(([n]) => n),
      };
    });
}
