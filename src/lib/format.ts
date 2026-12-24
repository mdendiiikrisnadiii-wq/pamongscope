const dateFmt = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" });
const dateShortFmt = new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });
const dateTimeFmt = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta",
});
const numberFmt = new Intl.NumberFormat("id-ID");

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : dateFmt.format(d);
}

export function formatDateShort(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : dateShortFmt.format(d);
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : `${dateTimeFmt.format(d)} WIB`;
}

export function formatNumber(value: number | null | undefined): string {
  return numberFmt.format(value ?? 0);
}

export function formatFileSize(bytes: number | null | undefined): string {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatApc(status: string | null | undefined, amount: number | null | undefined, currency = "IDR"): string {
  if (status === "free" || (status === "paid" && amount === 0)) return "Gratis (Free APC)";
  if (status === "paid" && amount != null) {
    return new Intl.NumberFormat("id-ID", { style: "currency", currency, maximumFractionDigits: 0 }).format(amount);
  }
  if (status === "paid") return "Berbayar (nominal belum diketahui)";
  return "Belum diketahui";
}

export function formatPeriod(start: string | null | undefined, end: string | null | undefined): string {
  if (!start && !end) return "—";
  const y = (v: string | null | undefined) => (v ? new Date(v).getFullYear() : "?");
  return `${y(start)} – ${y(end)}`;
}

export function formatVolumeRange(v: {
  volume?: string | null; issue?: string | null; end_volume?: string | null; end_issue?: string | null;
  start_year?: number | null; end_year?: number | null;
}): string | null {
  const start = [v.volume && `Vol ${v.volume}`, v.issue && `No ${v.issue}`, v.start_year].filter(Boolean).join(" ");
  const end = [v.end_volume && `Vol ${v.end_volume}`, v.end_issue && `No ${v.end_issue}`, v.end_year].filter(Boolean).join(" ");
  if (!start && !end) return null;
  return `${start || "?"} s.d. ${end || "?"}`;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("") || "P";
}

export function formatIssnPair(print: string | null | undefined, online: string | null | undefined): string {
  const parts = [print ? `p ${print}` : null, online ? `e ${online}` : null].filter(Boolean);
  return parts.length ? parts.join(" · ") : "—";
}

/** ISO timestamp `days` days before now (request time on the server). */
export function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * 24 * 3600 * 1000).toISOString();
}
