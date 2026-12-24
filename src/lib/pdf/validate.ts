/**
 * File checks that do not trust the client-declared MIME type: the first bytes
 * of the file decide what it is.
 */

const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"
const ZIP_MAGIC = [0x50, 0x4b, 0x03, 0x04]; // "PK\x03\x04" (DOCX is a zip container)

function startsWithAt(bytes: Uint8Array, magic: number[], offset: number): boolean {
  if (bytes.length < offset + magic.length) return false;
  return magic.every((b, i) => bytes[offset + i] === b);
}

/** PDF spec allows junk before the header within the first 1024 bytes. */
export function looksLikePdf(bytes: Uint8Array): boolean {
  const limit = Math.min(bytes.length - PDF_MAGIC.length, 1024);
  for (let i = 0; i <= limit; i++) {
    if (startsWithAt(bytes, PDF_MAGIC, i)) return true;
  }
  return false;
}

export function looksLikeDocx(bytes: Uint8Array): boolean {
  if (!startsWithAt(bytes, ZIP_MAGIC, 0)) return false;
  // The OOXML container lists "word/" parts; check the first 64 KiB of names.
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, Math.min(bytes.length, 65536)));
  return head.includes("word/") || head.includes("[Content_Types].xml");
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function megabytes(n: number): number {
  return n * 1024 * 1024;
}

/** Strip path components and control characters from a user-supplied file name. */
export function safeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "dokumen";
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim();
  return (cleaned || "dokumen").slice(0, 200);
}
