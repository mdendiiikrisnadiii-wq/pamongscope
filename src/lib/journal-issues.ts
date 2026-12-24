/** Data-quality filters shared by Journal Database, Journal Metadata and Verification Center. */
export const JOURNAL_ISSUES = {
  no_scope: { label: "Tanpa Focus & Scope", hint: "Matcher tidak memberi skor scope penuh." },
  scope_unverified: { label: "Scope belum diverifikasi", hint: "Teks scope belum dicocokkan dengan situs resmi." },
  metadata_unverified: { label: "Metadata belum diverifikasi", hint: "Tautan, APC, bahasa atau indeksasi belum diperiksa." },
  no_website: { label: "Tanpa website", hint: "Pengguna tidak dapat menuju situs jurnal." },
  apc_unknown: { label: "APC belum diketahui", hint: "Tidak muncul pada filter biaya." },
  no_category: { label: "Tanpa kategori", hint: "Tidak muncul pada filter bidang ilmu." },
  no_accreditation: { label: "Tanpa akreditasi terverifikasi", hint: "Belum ada SK terbit yang memuat jurnal ini." },
  period_ended: { label: "Masa akreditasi berakhir", hint: "Periode SK terakhir sudah lewat." },
  conflict: { label: "Konflik peringkat", hint: "Dua SK aktif memberi peringkat berbeda." },
  pending: { label: "Akreditasi menunggu", hint: "Ada riwayat akreditasi yang belum terverifikasi." },
} as const;

export type JournalIssue = keyof typeof JOURNAL_ISSUES;

export function isJournalIssue(v: string | undefined): v is JournalIssue {
  return !!v && v in JOURNAL_ISSUES;
}
