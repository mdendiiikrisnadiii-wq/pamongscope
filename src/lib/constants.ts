export const APP_NAME = "PAMONGSCOPE";
export const APP_BRAND = "Pamong Scientific Journal Discovery Platform";
export const APP_TAGLINE = "Navigate Knowledge. Empower Research.";

export const SINTA_RANKS = [1, 2, 3, 4, 5, 6] as const;
export type SintaRank = (typeof SINTA_RANKS)[number];

export type AccreditationState = "accredited" | "conflict" | "period_ended" | "unverified" | "none";

export const ACCREDITATION_STATE_LABEL: Record<AccreditationState, string> = {
  accredited: "Terakreditasi (SK terverifikasi)",
  conflict: "Perlu pemeriksaan: SK berlaku saling bertentangan",
  period_ended: "Periode SK tercatat telah berakhir",
  unverified: "Belum terverifikasi",
  none: "Belum ada data akreditasi terverifikasi",
};

export const ACCREDITATION_STATE_SHORT: Record<AccreditationState, string> = {
  accredited: "Terverifikasi",
  conflict: "Perlu pemeriksaan",
  period_ended: "Periode berakhir",
  unverified: "Belum terverifikasi",
  none: "Belum terverifikasi",
};

export const APC_BUCKETS = [
  { value: "free", label: "Free APC" },
  { value: "lt500k", label: "Di bawah Rp500.000" },
  { value: "500k_1m", label: "Rp500.000–Rp1.000.000" },
  { value: "1m_3m", label: "Rp1.000.001–Rp3.000.000" },
  { value: "gt3m", label: "Di atas Rp3.000.000" },
  { value: "unknown", label: "Belum diketahui" },
] as const;

export const INDEXING_OPTIONS = [
  { value: "sinta", label: "SINTA" },
  { value: "scopus", label: "Scopus" },
  { value: "wos", label: "Web of Science" },
  { value: "doaj", label: "DOAJ" },
  { value: "garuda", label: "Garuda" },
  { value: "google_scholar", label: "Google Scholar" },
  { value: "crossref", label: "Crossref" },
  { value: "other", label: "Indeks lainnya" },
] as const;

export const INDEXING_LABEL: Record<string, string> = Object.fromEntries(
  INDEXING_OPTIONS.map((o) => [o.value, o.label]),
);

export const ARTICLE_TYPE_OPTIONS = [
  { value: "research", label: "Artikel hasil penelitian" },
  { value: "review", label: "Artikel review / tinjauan pustaka" },
  { value: "conceptual", label: "Artikel konseptual" },
  { value: "case_study", label: "Studi kasus" },
  { value: "policy_paper", label: "Policy paper / analisis kebijakan" },
  { value: "community_service", label: "Pengabdian masyarakat" },
] as const;

export const ARTICLE_TYPE_LABEL: Record<string, string> = Object.fromEntries(
  ARTICLE_TYPE_OPTIONS.map((o) => [o.value, o.label]),
);

export const LANGUAGE_OPTIONS = [
  { value: "id", label: "Bahasa Indonesia" },
  { value: "en", label: "English" },
  { value: "ar", label: "Arabic" },
  { value: "other", label: "Lainnya" },
] as const;

export const LANGUAGE_LABEL: Record<string, string> = Object.fromEntries(
  LANGUAGE_OPTIONS.map((o) => [o.value, o.label]),
);

export const SORT_OPTIONS = [
  { value: "relevance", label: "Paling relevan" },
  { value: "rank_best", label: "Peringkat tertinggi (SINTA 1 → 6)" },
  { value: "rank_worst", label: "Peringkat terendah (SINTA 6 → 1)" },
  { value: "name_asc", label: "Nama A–Z" },
  { value: "name_desc", label: "Nama Z–A" },
  { value: "updated", label: "Terakhir diperbarui" },
] as const;

export const DOCUMENT_TYPE_LABEL: Record<string, string> = {
  initial: "Penetapan peringkat akreditasi",
  update: "Pembaruan / perubahan peringkat",
  correction: "Ralat / koreksi",
  revocation: "Pencabutan",
  supporting: "Dokumen pendukung",
};

export const RELATION_TYPE_LABEL: Record<string, string> = {
  amends: "Mengubah",
  supersedes: "Menggantikan",
  corrects: "Meralat",
  supplements: "Melengkapi",
};

export const DOCUMENT_STATUS_LABEL: Record<string, string> = {
  uploaded: "Diunggah",
  processing: "Sedang diproses AI",
  extracted: "Ekstraksi selesai",
  in_review: "Dalam pemeriksaan",
  published: "Diterbitkan",
  rejected: "Ditolak",
  archived: "Diarsipkan",
};

export const JOB_STATUS_LABEL: Record<string, string> = {
  queued: "Menunggu",
  extracting_text: "Membaca teks PDF",
  analyzing: "Analisis AI",
  completed: "Selesai",
  failed: "Gagal",
  cancelled: "Dibatalkan",
};

export const REVIEW_STATUS_LABEL: Record<string, string> = {
  pending: "Menunggu pemeriksaan",
  approved: "Disetujui",
  rejected: "Ditolak",
  needs_correction: "Perlu perbaikan",
  applied: "Diterapkan ke database",
};

export const ACCREDITATION_STATUS_LABEL: Record<string, string> = {
  valid: "Berlaku",
  superseded: "Digantikan",
  revoked: "Dicabut",
  under_review: "Dalam pemeriksaan",
};

export const VERIFICATION_STATUS_LABEL: Record<string, string> = {
  unverified: "Belum diverifikasi",
  verified: "Terverifikasi",
  rejected: "Ditolak",
};

export const USER_TYPE_LABEL: Record<string, string> = {
  dosen: "Dosen",
  praja: "Praja",
  lainnya: "Lainnya",
};

export const ACCOUNT_STATUS_LABEL: Record<string, string> = {
  pending: "Menunggu persetujuan",
  active: "Aktif",
  suspended: "Dinonaktifkan",
};

export type FlagSeverity = "block" | "review" | "info";

/** Review flags computed by public.refresh_extraction_flags(). */
export const EXTRACTION_FLAGS: Record<string, { label: string; severity: FlagSeverity; hint: string }> = {
  name_unreadable: { label: "Nama jurnal tidak terbaca", severity: "block", hint: "Lengkapi nama jurnal sesuai SK." },
  issn_missing: { label: "ISSN tidak tersedia", severity: "block", hint: "Isi p-ISSN atau e-ISSN dari dokumen." },
  issn_invalid: {
    label: "ISSN tidak lengkap/tidak valid",
    severity: "block",
    hint: "Digit ISSN kurang atau digit kontrolnya salah. Bila SK memang tercetak demikian, verifikasi ISSN ke portal ISSN resmi lalu perbaiki; nilai asli tetap tersimpan.",
  },
  rank_section_mismatch: {
    label: "Peringkat berbeda dengan bagian tabel",
    severity: "block",
    hint: "Kalimat status menyebut peringkat yang berbeda dari judul bagian (PERINGKAT n) tempat baris ini tercetak. Cocokkan dengan PDF.",
  },
  rank_unclear: { label: "Peringkat tidak jelas", severity: "block", hint: "Tentukan peringkat SINTA 1–6 sesuai SK." },
  period_incomplete: { label: "Periode akreditasi tidak lengkap", severity: "block", hint: "Isi tahun/tanggal akhir masa berlaku." },
  issn_conflict: { label: "ISSN cocok dengan >1 jurnal", severity: "block", hint: "Gabungkan duplikat atau pilih jurnal secara manual." },
  duplicate_in_document: { label: "Duplikat dalam dokumen", severity: "review", hint: "ISSN yang sama muncul lebih dari sekali pada SK ini." },
  conflicts_existing: { label: "Bertentangan dengan data sebelumnya", severity: "review", hint: "Periode tumpang tindih dengan peringkat berbeda. Tentukan apakah SK ini menggantikan SK lama." },
  possible_rename: { label: "Kemungkinan perubahan nama", severity: "review", hint: "ISSN cocok tetapi nama berbeda. Pilih nama yang dipakai." },
  name_match_only: { label: "Nama mirip jurnal lain", severity: "review", hint: "Nama mirip jurnal terdaftar tetapi ISSN berbeda. Periksa kemungkinan duplikasi." },
  name_short: {
    label: "Nama jurnal sangat pendek",
    severity: "review",
    hint: "Nama kurang dari 4 karakter. Pastikan memang tercetak demikian di SK (misalnya akronim), bukan potongan teks.",
  },
  previous_rank_mismatch: {
    label: "Peringkat sebelumnya tidak sesuai database",
    severity: "review",
    hint: "SK menyebut peringkat asal yang berbeda dengan peringkat terkini di database. Periksa apakah jurnal yang dicocokkan benar dan riwayatnya lengkap.",
  },
  statement_unparsed: {
    label: "Kalimat status tidak sesuai format",
    severity: "review",
    hint: "Kolom PERINGKAT tidak dapat diurai otomatis; isi peringkat dan periode dari PDF.",
  },
  split_row: {
    label: "Baris melintasi dua halaman",
    severity: "info",
    hint: "Isi baris dari dua halaman sudah digabung menurut kolomnya.",
  },
  low_confidence: { label: "Keyakinan AI rendah", severity: "review", hint: "Bandingkan dengan teks bukti dan pratinjau PDF." },
  already_applied: { label: "Sudah tercatat untuk SK ini", severity: "review", hint: "Jurnal ini sudah dihubungkan dengan dokumen yang sama." },
  matches_existing: { label: "Jurnal sudah terdaftar", severity: "info", hint: "Akan menambah riwayat akreditasi jurnal yang ada." },
  rank_change: { label: "Perubahan peringkat", severity: "info", hint: "Peringkat berbeda dari peringkat terkini." },
  new_journal: { label: "Jurnal baru", severity: "info", hint: "Akan dibuat sebagai jurnal baru setelah diterapkan." },
  ai_uncertain: { label: "AI ragu pada sebagian kolom", severity: "review", hint: "Lihat catatan baris dan bandingkan dengan pratinjau PDF." },
  chunk_boundary: { label: "Baris terpotong antarhalaman", severity: "review", hint: "Baris berada di batas halaman; pastikan tidak ganda atau terpotong." },
  page_uncertain: { label: "Nomor halaman tidak pasti", severity: "review", hint: "AI tidak yakin halaman sumber; periksa pratinjau PDF." },
};

export function flagSeverity(flag: string): FlagSeverity {
  return EXTRACTION_FLAGS[flag]?.severity ?? "info";
}

export function hasBlockingFlag(flags: string[]): boolean {
  return flags.some((f) => flagSeverity(f) === "block");
}

/** Flags that never block bulk approval (severity "info"). */
export const INFORMATIONAL_FLAGS: string[] = Object.entries(EXTRACTION_FLAGS)
  .filter(([, f]) => f.severity === "info")
  .map(([k]) => k);

export function isCleanForBulkApproval(flags: string[]): boolean {
  return flags.every((f) => flagSeverity(f) === "info");
}

export const MATCH_CATEGORY_LABEL: Record<string, string> = {
  sangat_sesuai: "Sangat sesuai",
  sesuai: "Sesuai",
  cukup_sesuai: "Cukup sesuai",
  kurang_sesuai: "Kurang sesuai",
  tidak_dinilai: "Tidak dinilai (scope belum tersedia)",
};

/** Maximum journals in one comparison. */
export const MAX_COMPARE = 5;

/** Article types as classified by the AI analysis (finer than the journal-accepted types above). */
export const ANALYSIS_ARTICLE_TYPE_LABEL: Record<string, string> = {
  empirical_quantitative: "Penelitian empiris kuantitatif",
  empirical_qualitative: "Penelitian empiris kualitatif",
  mixed_methods: "Metode campuran",
  literature_review: "Tinjauan pustaka",
  systematic_review: "Tinjauan sistematis",
  case_study: "Studi kasus",
  conceptual: "Artikel konseptual",
  policy_analysis: "Analisis kebijakan",
  legal_normative: "Penelitian hukum normatif",
  community_service: "Pengabdian masyarakat",
  other: "Lainnya / tidak dapat ditentukan",
};
