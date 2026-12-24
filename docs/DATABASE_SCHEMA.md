# Skema Database

Sumber kebenaran skema adalah `supabase/migrations/*.sql`. Ada 21 tabel di skema `public`, **semuanya dengan RLS aktif**, ditambah 1 view (`journal_current_accreditation`, `security_invoker`).

| Migrasi | Isi |
|---|---|
| `…000100_foundation` | ekstensi (`pg_trgm`, `unaccent`), enum, helper (`normalize_issn`, `issn_is_valid`, `set_updated_at`) |
| `…000200_profiles_settings_audit` | `profiles`, `application_settings`, `audit_logs`, `user_activity_logs`, trigger audit & penjaga profil |
| `…000300_journals` | `journals`, `journal_metadata`, `journal_sources`, `journal_scopes`, `journal_categories` (9 bidang), relasi kategori |
| `…000400_accreditation` | dokumen SK, halaman, job & record ekstraksi, `journal_accreditations`, view status terkini |
| `…000500_ai_workspace` | `article_analyses`, `journal_recommendations`, `ai_processing_logs`, `saved_journals`, `comparison_sessions` |
| `…000600_functions` | pencarian, kandidat matcher, penerapan SK, penggabungan duplikat, statistik, pembersihan |
| `…000700_security` | kebijakan RLS, grant, bucket storage & kebijakan objek |
| `…000800_extraction_pipeline` | klaim/penyelesaian chunk, `refresh_extraction_flags`, ulang chunk gagal |
| `…000900_journal_admin` | `admin_save_journal`, `admin_list_journals`, status jurnal & akreditasi |

## ERD

```mermaid
erDiagram
  profiles ||--o{ article_analyses : memiliki
  profiles ||--o{ saved_journals : menyimpan
  profiles ||--o{ comparison_sessions : membandingkan
  profiles ||--o{ ai_processing_logs : memicu
  profiles ||--o{ user_activity_logs : aktivitas
  article_analyses ||--o{ journal_recommendations : menghasilkan
  journals ||--o{ journal_recommendations : direkomendasikan
  journals ||--|| journal_metadata : metadata
  journals ||--o{ journal_scopes : "versi scope"
  journals ||--o{ journal_sources : sumber
  journals ||--o{ journal_category_relations : ""
  journal_categories ||--o{ journal_category_relations : ""
  journals ||--o{ journal_accreditations : "riwayat akreditasi"
  accreditation_documents ||--o{ journal_accreditations : "dasar hukum"
  accreditation_documents ||--o{ accreditation_document_pages : halaman
  accreditation_documents ||--o{ accreditation_extraction_jobs : diproses
  accreditation_extraction_jobs ||--o{ accreditation_extraction_records : "baris hasil AI"
  accreditation_extraction_records }o--o| journals : "cocok ISSN"
  accreditation_documents ||--o{ accreditation_document_journals : memuat
  journals ||--o{ accreditation_document_journals : tercantum
  journals ||--o{ saved_journals : ""
```

## Tabel utama

### Pengguna dan sistem
- **profiles**: `id` (= `auth.users.id`), `full_name`, `email`, `role` (`user`|`admin`), `user_type` (`dosen`|`praja`|`lainnya`), `institution`, `unit`, `identity_number`, `status` (`pending`|`active`|`suspended`), `status_reason`, `last_seen_at`. Tidak ada kolom kata sandi: kata sandi dikelola Supabase Auth dalam bentuk hash yang tidak dapat dibaca aplikasi.
- **application_settings**: `key` → `value jsonb`. Kunci: `registration_mode` (publik), `matching_weights`, `ai_rate_limit`, `upload_limits`, `analysis_retention_days`, `matcher_candidate_limit`, `extraction_pages_per_chunk`.
- **audit_logs**: append-only; `actor_id`, `action`, `table_name`, `record_id`, `old_data`, `new_data`, `changed_fields`, `context`. Diisi trigger `audit_row_change` pada 12 tabel dan oleh `write_audit_event` untuk aksi bisnis (penerapan SK, penggabungan).
- **user_activity_logs**: login, logout, perubahan profil/kata sandi.

### Jurnal
- **journals**: `name`, `print_issn`, `online_issn` (format & check digit divalidasi, unik lintas kedua kolom), `publisher`, `institution`, `former_names[]`, `status` (`active`|`inactive`|`merged`), `merged_into`, `search_document` (tsvector bilingual id/en).
- **journal_metadata** (1:1): URL website/submission/panduan/template/logo, email redaksi, APC (`free`|`paid`|`unknown`, jumlah, mata uang, catatan), frekuensi, `issues_per_year`, `languages[]`, `indexing[]`, `article_types[]`, `subject_areas[]`, `keywords[]`, cap verifikasi.
- **journal_scopes**: versi Focus & Scope (`is_current`, `is_verified`, `source_url`). Mengubah teks membuat versi baru; versi lama tetap ada.
- **journal_sources**: asal data (SK, situs resmi, portal ISSN, SINTA, Garuda, dst.). Sumber bertipe `sk_document` tidak dapat dihapus dari UI.
- **journal_categories** + **journal_category_relations**: 9 bidang: Administrasi Publik, Ilmu Pemerintahan, Kebijakan Publik, Manajemen SDM, Hukum, Ekonomi, Pendidikan, Teknologi Informasi, Multidisiplin. Satu bidang dapat ditandai primer.

### Akreditasi
- **accreditation_documents**: berkas SK (`storage_path`, `sha256` untuk deteksi berkas ganda, `page_count`, `scanned_page_count`), metadata SK (nomor, tanggal, penerbit, dasar hukum, perihal, periode), `document_type` dan relasi ke SK lain (`amends`/`supersedes`/`corrects`/`supplements`), `status` (`uploaded` → `processing` → `extracted` → `in_review` → `published`; atau `rejected`/`archived`), `publish_report`.
- **accreditation_document_pages**: teks per halaman + `needs_ocr`, dipakai sebagai bukti saat review.
- **accreditation_extraction_jobs**: rencana chunk (mode `parser`/`text`/`vision`), `method` (`parser`|`text`|`vision`|`mixed`), progres, token, model, `is_demo`.
- **accreditation_extraction_records**: satu baris per jurnal yang dibaca dari SK: `extraction_source` (`parser`|`ai`|`manual`), nama, ISSN, peringkat, `previous_rank`, volume/nomor/tahun awal–akhir, periode berlaku, catatan, `source_page`, `evidence_text`, `confidence`, `field_confidence`, `flags[]`, hasil pencocokan, `review_status` (`pending`|`approved`|`rejected`|`needs_correction`|`applied`), `original_values` (nilai AI sebelum diedit).
- **journal_accreditations**: riwayat peringkat resmi per jurnal per SK, termasuk `previous_rank` bila tertulis di SK; `accreditation_status` (`valid`|`superseded`|`revoked`|`under_review`), `verification_status`, `superseded_by`. Tidak dapat dihapus.
- **journal_current_accreditation** (view): `state` (`accredited`|`conflict`|`period_ended`|`unverified`|`none`), `rank` (null saat konflik), SK, periode, `pending_count`.

### Ruang kerja pengguna (privat)
- **article_analyses**: input (judul, abstrak, kata kunci, bidang, preferensi, teks naskah ≤120.000 karakter), `status` (`draft`|`analyzing`|`needs_more_info`|`matching`|`completed`|`failed`), `analysis` (10 aspek, JSON), `completeness`, `missing_information[]`, `is_demo`.
- **journal_recommendations**: skor per komponen, `total_score`, `match_category`, `scope_available`, faktor cocok/tidak cocok/belum tersedia, catatan preferensi, `journal_snapshot`.
- **saved_journals** (PK `user_id, journal_id`, `note`), **comparison_sessions** (`journal_ids uuid[]` maksimal 5, constraint).
- **ai_processing_logs**: setiap panggilan AI (fitur, model, status, token, durasi, pesan error).

## Fungsi penting

| Fungsi | Pemanggil | Fungsi |
|---|---|---|
| `search_journals(...)` | pengguna aktif | pencarian full-text + trigram, filter, urutan, total |
| `match_journal_candidates(...)` | pengguna aktif | kandidat matcher dari database internal |
| `apply_extraction_records(doc, ids?)` | admin | menerapkan baris `approved` dan mengembalikan laporan |
| `refresh_extraction_flags(doc, ids?, issns?)` | admin | menghitung ulang flag & pencocokan ISSN, untuk seluruh dokumen atau hanya baris tertentu (beserta baris ber-ISSN sama) |
| `approve_clean_extraction_records(doc, flags)` | admin | menyetujui semua baris `pending` yang flag-nya hanya bertingkat info |
| `store_parser_records(job, records, meta, warnings)` | admin | menyimpan hasil pembaca tabel per batch |
| `finalize_extraction_job(job)` | admin | menutup job bila tidak ada chunk AI tersisa |
| `ai_usage_summary(since)` | admin | ringkasan pemakaian AI per fitur (agregasi di database) |
| `merge_journals(keep, remove, reason)` | admin | memindahkan riwayat/relasi lalu menandai jurnal `merged` |
| `admin_save_journal(p jsonb)` | admin | simpan jurnal + metadata + kategori + versi scope |
| `admin_set_accreditation_status(...)` | admin | ubah status akreditasi dengan catatan bertanggal |
| `bootstrap_first_admin(email, force?)` | pemilik database (SQL Editor) | menjadikan akun terdaftar administrator pertama; tidak dapat dipanggil lewat API |
| `check_ai_rate_limit()` | server | batas permintaan AI per jam per akun |
| `purge_expired_analyses()` | pg_cron | menghapus analisis melewati masa simpan |
| `public_landing_stats()` | publik | angka landing page (semuanya dari database) |

Semua fungsi `SECURITY DEFINER` memakai `set search_path = ''`, memeriksa peran di awal, dan `EXECUTE`-nya dicabut dari `public`/`anon` kecuali yang memang publik.

### Catatan performa (diukur dengan 2.700 jurnal dari SK nyata)
- **Batas waktu.** Fungsi operasi massal membawa `statement_timeout` sendiri (apply 300 s; refresh dan setujui-massal 120 s), karena role API Supabase dibatasi 8 detik per statement.
- **Kebijakan RLS.** Kebijakan memanggil `(select public.is_admin())` dan `(select public.is_active_user())`, sehingga fungsi dievaluasi sekali per query, bukan per baris.
- **`search_journals`.** Fungsi ini berbahasa PL/pgSQL agar direncanakan dengan nilai argumen sebenarnya. Pencarian tanpa filter turun dari >2 menit menjadi ±80 ms.
- **`journal_current_accreditation`.** CTE bersama di view ini ditandai `NOT MATERIALIZED`, sehingga pencarian satu jurnal memakai indeks (±1 ms), bukan memindai seluruh riwayat.
