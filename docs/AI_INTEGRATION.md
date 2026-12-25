# Integrasi AI

## Prinsip

1. **AI membantu membaca, manusia memutuskan.** Hasil ekstraksi SK masuk tabel staging dan baru berlaku setelah administrator menyetujui serta menerapkannya. Status SINTA tidak pernah ditetapkan dari tebakan AI.
2. **Tidak ada fakta karangan.** Prompt mewajibkan `null` untuk data yang tidak tertulis. Skema keluaran menyediakan `evidence_text`, `source_page`, dan `confidence` per baris, sehingga reviewer dapat memeriksa sumbernya.
3. **Rekomendasi hanya dari database internal.** Matcher mengambil kandidat dengan `match_journal_candidates`. AI hanya menilai kandidat tersebut, dan ID jurnal yang tidak dikenal dibuang.
4. **Tanpa kunci, tanpa keluaran palsu.** Bila `ANTHROPIC_API_KEY` kosong, setiap fitur AI menampilkan pesan konfigurasi. Penyedia `mock` hanya untuk tes, ditolak di production, dan semua hasilnya berlabel DEMO (`is_demo = true`).

## Arsitektur kode

```
lib/ai/
  types.ts      antarmuka AIProvider: extractSkChunk, analyzeArticle, scoreJournals, testConnection
  schemas.ts    skema Zod keluaran (SkChunkOutput, ArticleAnalysis, JournalScoring)
  prompts.ts    system prompt + prompt per fitur
  anthropic.ts  implementasi Claude API (server-only)
  mock.ts       implementasi heuristik lokal untuk tes (DEMO)
  index.ts      getAIProvider(), getAIStatus(), runAI()
```

Penyedia baru cukup mengimplementasikan `AIProvider` dan didaftarkan di `getAIProvider()`. Sisa aplikasi hanya memanggil `runAI({ feature, run: (p) => p.… })`. Fungsi itu memeriksa batas penggunaan (`check_ai_rate_limit`), memanggil penyedia, dan selalu menulis satu baris `ai_processing_logs`, baik sukses maupun gagal.

## Pemanggilan Claude API

Semua panggilan memakai `client.beta.messages.stream(...).finalMessage()` dari `@anthropic-ai/sdk`:

| Parameter | Nilai |
|---|---|
| `model` | `ANTHROPIC_MODEL`, bawaan `claude-opus-5-6` |
| `output_config.format` | JSON Schema dari skema Zod (structured outputs) |
| `output_config.effort` | SK `high`, analisis `medium`, penilaian `medium`, uji koneksi `low` (dapat ditimpa `ANTHROPIC_EFFORT`) |
| `system` | prompt tetap dengan `cache_control: ephemeral` (prompt caching) |
| `betas` + `fallbacks` | `server-side-fallback-2026-07-01` + `fallbacks: "default"` |
| `max_tokens` / batas waktu | SK 64.000 / 270 dtk · analisis 16.000 / 120 dtk · penilaian 32.000 / 180 dtk |

Respons diperiksa melalui `stop_reason` **sebelum** isinya dipercaya:
- `refusal`: permintaan ditolak; tercatat dengan status `refused`.
- `max_tokens`: keluaran terpotong dan tidak dipakai.
- `schema_enforcement_failed`: dibuang, tidak ada data yang disimpan.

Setelah itu keluaran divalidasi ulang dengan Zod.

**Batas kerumitan skema.** Setiap properti yang boleh `null` adalah *union type* yang memperbesar grammar hasil kompilasi skema. Claude Opus 5.5 dan model sebelumnya menerima paling banyak 16 properti seperti itu per permintaan. Model yang lebih baru menolak skema hasil kompilasi yang terlalu besar dengan galat yang sama: HTTP 400 `Schema is too complex for compilation.` Karena itu skema SK dikirim dalam format *wire* (`skChunkWireSchema`): kolom teks memakai `""` untuk "tidak tertulis", lalu `fromSkChunkWire()` mengubahnya kembali menjadi `null`. Angka dan jenis akreditasi tetap boleh `null`, sehingga totalnya 6 union. `tests/unit/ai-schemas.test.ts` menjaga ketiga skema API tetap di bawah batas itu.

**Galat dari API tercatat lengkap.** Pesan asli API (status HTTP, alasan, dan `request_id`) disimpan di `ai_processing_logs.error_message` dan di log server Vercel (`[ai] …`). Untuk pemrosesan SK, pesan itu juga tampil di halaman dokumen admin. Pengguna biasa hanya melihat pesan umum.

**Fallback sisi server aktif.** Bila model utama menolak permintaan karena klasifikasi keamanan, API otomatis mencoba model cadangan yang sesuai. Kolom `model` di log dan di hasil analisis mencatat model yang benar-benar menjawab. Untuk menonaktifkannya, hapus `betas` dan `fallbacks` di `lib/ai/anthropic.ts`.

**Retensi data.** `claude-opus-5-6` mensyaratkan retensi data 30 hari di sisi Anthropic. Bila organisasi Anda memakai *zero data retention*, set `ANTHROPIC_MODEL=claude-opus-5-5`.

## Fitur

### 1. Ekstraksi SK (`sk_extraction`)
- Tabel lampiran berformat standar Kemdiktisaintek (NO | NAMA JURNAL | EISSN | NAMA PENERBIT | PERINGKAT) **tidak** dikirim ke AI. Tabel ini dibaca langsung dari teks PDF oleh pembaca tabel deterministik (`src/lib/sk/table-parser.ts`). AI hanya membaca halaman lain, dokumen berformat berbeda, dan halaman pindaian.
  - Alasan: untuk SK 244 halaman (2.697 baris), pembaca tabel menghasilkan salinan literal dalam ±6 detik, tanpa biaya token. Tanpa pembaca tabel, dibutuhkan ±122 panggilan AI dan risiko salah baca.
  - Hasilnya tetap melalui pemeriksaan administrator.
- Halaman dengan teks digital (≥80 karakter bermakna) dikirim sebagai teks. Chunk teks juga menerima halaman berikutnya sebagai konteks baca-saja, agar baris yang terpotong di batas chunk dilaporkan utuh satu kali.
- Halaman pindaian dipotong menjadi PDF kecil berisi halaman tersebut, lalu dikirim sebagai dokumen PDF agar Claude membacanya secara visual (OCR).
- Keluaran per chunk: metadata SK (nomor, tanggal, penerbit, dasar hukum, perihal, periode, SK yang dirujuk/dicabut) dan daftar baris jurnal. Setiap baris memuat `printed_row_number` (nomor NO apa adanya), `rank` (peringkat tujuan), `previous_rank` ("dari Peringkat X"), `source_page`, `evidence_text`, `confidence`, `field_confidence`, dan `ai_flags`.
- Prompt secara eksplisit membedakan nomor surat pengantar dari nomor badan keputusan, serta peringkat "dari" dari peringkat "ke".

Detail alur ada di [SK_EXTRACTION_WORKFLOW.md](SK_EXTRACTION_WORKFLOW.md).

### 2. Analisis artikel (`article_analysis`)
10 aspek: judul, ringkasan abstrak, topik utama, tujuan, variabel/konsep, bidang & sub-bidang, kata kunci, metodologi, jenis artikel, kontribusi. Aspek yang tidak tertulis bernilai `null` dan tampil sebagai "Tidak disebutkan dalam naskah". `completeness`:
- `insufficient`: analisis berhenti dengan status `needs_more_info`, dan pengguna diminta melengkapi abstrak. AI tidak mengarang kelengkapannya.
- `partial`: analisis tetap dilanjutkan, disertai daftar informasi yang sebaiknya ditambahkan.

### 3. Penilaian jurnal (`journal_matching`)
Claude menilai 0–100 per komponen untuk setiap kandidat. Skor total dihitung **di server** dengan bobot dari AI Configuration (bawaan: Scope 35, Topik 30, Metodologi/jenis 15, Kata kunci 10, Bidang 10):
- Jurnal tanpa Focus & Scope mendapat 0 untuk komponen scope dan kategori "tidak dinilai". Skornya tidak bisa penuh.
- Komponen kata kunci dihitung deterministik dari irisan token, bukan oleh AI.
- Preferensi pengguna (target SINTA, Scopus/non-Scopus, APC maksimum, bahasa, bidang, frekuensi) hanya **menyaring** hasil dan tidak mengubah skor.
- UI selalu menulis "Skor kesesuaian, bukan peluang diterima". Tidak ada persentase peluang diterima di mana pun.

## Batas penggunaan & biaya

- `ai_rate_limit`: bawaan 20 permintaan/jam untuk pengguna dan 300/jam untuk admin, dapat diubah di AI Configuration. Satu analisis artikel = 2 permintaan; satu SK = 1 permintaan per chunk.
- AI Configuration menampilkan jumlah panggilan, kegagalan, token masuk/keluar, dan rata-rata durasi 30 hari terakhir dari `ai_processing_logs`.
- Teks naskah dipotong 30.000 karakter untuk analisis. Kandidat jurnal dibatasi `matcher_candidate_limit` (bawaan 25).
