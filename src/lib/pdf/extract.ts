import "server-only";

import { PDFDocument } from "pdf-lib";
import { getDocumentProxy } from "unpdf";

import type { PdfTextItem } from "@/lib/sk/table-parser";

/** Pages with less real text than this are treated as scanned images (OCR via AI vision). */
export const SCANNED_PAGE_CHAR_THRESHOLD = 80;

export interface ExtractedPage {
  page_number: number;
  text: string;
  char_count: number;
  needs_ocr: boolean;
  /** Positioned text items, only when requested (used by the annex table reader). */
  items?: PdfTextItem[];
}

function normalisePageText(text: string): string {
  return text
    .replace(/\u0000/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export class PdfReadError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "PdfReadError";
  }
}

/**
 * Per-page text for every page (same line structure as unpdf's extractText),
 * optionally with positioned items. pdf.js may detach the buffer, so pass a copy.
 */
export async function extractPdfPages(
  bytes: Uint8Array,
  options: { withItems?: boolean } = {},
): Promise<{ totalPages: number; pages: ExtractedPage[] }> {
  try {
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    const pages: ExtractedPage[] = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const content = await (await pdf.getPage(n)).getTextContent();
      const items: PdfTextItem[] = [];
      let raw = "";
      for (const item of content.items) {
        if (!("str" in item) || item.str == null) continue;
        raw += item.str + (item.hasEOL ? "\n" : "");
        if (options.withItems) {
          items.push({ str: item.str, x: item.transform[4], y: item.transform[5], width: item.width, hasEOL: item.hasEOL });
        }
      }
      const clean = normalisePageText(raw);
      const meaningful = clean.replace(/\s+/g, "").length;
      pages.push({
        page_number: n,
        text: clean,
        char_count: clean.length,
        needs_ocr: meaningful < SCANNED_PAGE_CHAR_THRESHOLD,
        ...(options.withItems ? { items } : {}),
      });
    }
    return { totalPages: pdf.numPages, pages };
  } catch (cause) {
    const msg = cause instanceof Error ? cause.message : String(cause);
    if (/password|encrypt/i.test(msg)) {
      throw new PdfReadError("PDF terenkripsi atau dilindungi kata sandi. Unggah versi tanpa proteksi.", { cause });
    }
    throw new PdfReadError("PDF tidak dapat dibaca (berkas rusak atau format tidak didukung).", { cause });
  }
}

export async function countPdfPages(bytes: Uint8Array): Promise<number> {
  try {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    return doc.getPageCount();
  } catch (cause) {
    throw new PdfReadError("PDF tidak dapat dibaca (berkas rusak atau format tidak didukung).", { cause });
  }
}

/** A standalone PDF holding pages first..last (1-based, inclusive), base64-encoded. */
export async function slicePdfToBase64(bytes: Uint8Array, first: number, last: number): Promise<string> {
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  const total = src.getPageCount();
  const from = Math.max(1, first);
  const to = Math.min(total, last);
  const out = await PDFDocument.create();
  const indices = Array.from({ length: to - from + 1 }, (_, i) => from - 1 + i);
  const copied = await out.copyPages(src, indices);
  copied.forEach((p) => out.addPage(p));
  const saved = await out.save();
  return Buffer.from(saved).toString("base64");
}

/** Plain text of a .docx (used by the article matcher). */
export async function extractDocxText(bytes: Uint8Array): Promise<string> {
  const mammoth = await import("mammoth");
  const { value } = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
  return normalisePageText(value);
}
