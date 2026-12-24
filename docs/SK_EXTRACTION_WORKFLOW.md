# Alur Ekstraksi SK Akreditasi

```mermaid
stateDiagram-v2
  [*] --> uploaded: Admin mengunggah PDF
  uploaded --> processing: Mulai pemrosesan
  processing --> in_review: Tabel terbaca langsung / semua chunk AI selesai
  processing --> processing: Chunk AI gagal → ulangi
  in_review --> published: Terapkan baris yang disetujui
  uploaded --> rejected: Tolak dokumen
  in_review --> rejected
  published --> archived
```

## 1. Unggah
- Hanya admin yang bisa mengunggah. Berkas dikirim langsung dari browser ke bucket privat `sk-documents`, lalu didaftarkan oleh server action `registerSkDocument`. Unggahan tidak melewati server Next.js, jadi batas body 2 MB server action tidak berlaku.
- Server memvalidasi:
  - tipe `application/pdf`;
  - *magic bytes* `%PDF-`;
  - ukuran ≤ `upload_limits.sk_max_mb` (maks. keras 50 MB di bucket);
  - PDF dapat dibuka.
- SHA-256 dihitung. Berkas yang identik dengan SK terdaftar ditolak, dengan menyebut nomor internalnya.
- Dokumen yang belum `published` hanya dapat dilihat administrator, baik barisnya (RLS) maupun berkasnya (kebijakan storage).

## 2. Pembacaan teks
- Setiap halaman dibaca dalam satu lintasan pdf.js. Teks halaman disimpan di `accreditation_document_pages` sebagai bukti review. Posisi tiap potongan teks (x, y) dipakai pembaca tabel.
- Halaman dengan teks <80 karakter ditandai `needs_ocr`.

## 3. Pembaca tabel lampiran (tanpa AI)
Lampiran SK akreditasi Kemdiktisaintek memakai tabel lima kolom: **NO | NAMA JURNAL | EISSN | NAMA PENERBIT | PERINGKAT**, dikelompokkan di bawah judul `PERINGKAT n`. Tabel seperti ini dibaca langsung dari lapisan teks PDF oleh `src/lib/sk/table-parser.ts`:

- **Kolom.** Batas kolom ditentukan dari posisi x judul tabel dan posisi awal baris teks. Hasilnya tidak bergantung pada nilai x tertentu.
- **Baris.**
  - Baris baru dimulai oleh angka di kolom NO. Penomoran boleh mulai ulang di setiap bagian `PERINGKAT n`.
  - Baris yang terpotong ganti halaman digabung menurut kolomnya dan ditandai `split_row`.
  - Tabel berakhir pada celah vertikal besar, sehingga blok tanda tangan tidak ikut terbaca.
- **Kalimat status.** Kolom PERINGKAT diurai dengan tata bahasa ketat, contohnya "Reakreditasi Naik Peringkat dari Peringkat 3 ke Peringkat 2 mulai Volume … Nomor … Tahun … sampai …":
  - `rank` berisi peringkat tujuan (**ke**);
  - `previous_rank` berisi peringkat asal (**dari**, atau sama untuk "Tetap di");
  - volume, nomor, dan tahun awal–akhir diisi dari kalimat yang sama;
  - `effective_start`/`effective_end` diturunkan trigger sebagai 1 Januari tahun awal s.d. 31 Desember tahun akhir.
- **Nilai disalin apa adanya.** ISSN yang tercetak kurang digit atau dengan digit kontrol salah tidak diperbaiki. Nilainya disimpan dan ditandai `issn_invalid`.
- **Metadata SK.** Metadata diambil dari teks badan keputusan:
  - nomor di bawah "KEPUTUSAN … NOMOR", bukan nomor surat pengantar;
  - tanggal "Ditetapkan di … pada tanggal …";
  - penetap dan perihal;
  - periode ("Periode 3 Tahun 2025");
  - SK yang dicabut (klausul "… dicabut dan dinyatakan tidak berlaku").

  Semua itu tampil sebagai *saran* dan tidak disimpan otomatis.
- **Syarat pengenalan.** Tabel dianggap dikenali hanya bila judul kolom ditemukan, ada minimal 3 baris, dan ≥97% kalimat status terurai. Jika tidak, dokumen diproses AI (bagian 4) dan alasannya dicatat di catatan pemrosesan.
- **Hak administrator.** Hasil pembaca tabel tetap masuk tabel pemeriksaan (`extraction_source = 'parser'`, kolom keyakinan tampil "Salinan teks"). Tidak ada yang masuk database resmi sebelum disetujui administrator.

**Uji pada SK nyata.** Dokumen yang diuji adalah SK 355/DST/D.D1/HM.01.01/2026, 244 halaman. Hasilnya:
- 2.697 baris terbaca dalam sekitar 6 detik;
- jumlah per peringkat dan per jenis status sama dengan hitungan independen dari teks PDF;
- 106 baris lintas halaman tergabung benar;
- 18 ISSN tercetak tidak valid ditandai.

PDF SK nyata tidak disimpan di repositori. Tes otomatis memakai fixture sintetis berlabel DATA UJI (`tests/fixtures/sk-fixture.ts`).

## 4. Pemrosesan AI (halaman lain, format lain, hasil pindai)
- **Cakupan.** Halaman di luar tabel yang dikenali, dokumen berformat lain, dan halaman pindaian dibagi menjadi chunk (bawaan 2 halaman, diatur di Application Settings). Chunk teks dan chunk pindaian tidak dicampur.
- **Jika tabel sudah terbaca.** Halaman lain hanya dikirim ke AI bila penyedia AI nyata (bukan mode demonstrasi) terkonfigurasi. Tanpa AI, dokumen bertabel standar tetap dapat diproses penuh. Dokumen lain memerlukan AI, dan pemrosesannya ditolak dengan pesan jelas bila AI belum dikonfigurasi.
- **Langkah.** Browser memanggil `POST /api/admin/extraction-jobs/:id/step` berulang kali. Setiap langkah memproses satu chunk dalam ≤300 detik. Chunk gagal dapat diulang tanpa mengulang chunk lain.
- **Prompt.** Prompt (`src/lib/ai/prompts.ts`) meminta:
  - nomor NO apa adanya (`printed_row_number`);
  - peringkat tujuan untuk naik/turun, dengan peringkat asal di `previous_rank`;
  - nomor SK dari badan keputusan, bukan dari surat pengantar;
  - SK yang dicabut di `references_previous_decree`.
- **Batas chunk.** Chunk teks menerima halaman berikutnya sebagai konteks baca-saja. Baris yang terpotong di batas chunk dilaporkan utuh oleh chunk tempat baris itu dimulai, dan potongan awalnya dilewati chunk berikutnya.
- **Penyimpanan.** Setiap baris disimpan dengan `source_page`, `evidence_text`, `confidence`, dan flag AI.

## 5. Flag otomatis (`refresh_extraction_flags`)

| Flag | Tingkat | Arti |
|---|---|---|
| `name_unreadable`, `issn_missing`, `issn_invalid`, `rank_unclear`, `period_incomplete` | wajib diperbaiki | data baris belum lengkap |
| `rank_section_mismatch` | wajib diperbaiki | kalimat status menyebut peringkat berbeda dari judul bagian tempat baris tercetak |
| `issn_conflict` | wajib diperbaiki | ISSN cocok dengan lebih dari satu jurnal |
| `duplicate_in_document` | periksa | jurnal yang sama muncul dua kali di SK ini (penerapan menolak duplikat kedua) |
| `name_short` | periksa | nama kurang dari 4 karakter (mis. akronim yang memang tercetak demikian) |
| `statement_unparsed` | periksa | kolom PERINGKAT tidak sesuai format; isi dari PDF |
| `previous_rank_mismatch` | periksa | peringkat asal menurut SK berbeda dari peringkat terkini di database |
| `conflicts_existing` | periksa | periode tumpang tindih dengan akreditasi valid berperingkat lain; admin memutuskan menggantikan atau tidak |
| `name_match_only`, `possible_rename`, `already_applied` | periksa | lihat perbandingan dengan database |
| `low_confidence`, `ai_uncertain`, `page_uncertain`, `chunk_boundary` | periksa | hanya pada hasil AI |
| `new_journal`, `matches_existing`, `rank_change`, `split_row` | info | tidak menghalangi persetujuan massal |

Daftar lengkap beserta petunjuknya ada di `EXTRACTION_FLAGS` (`src/lib/constants.ts`). Flag dihitung ulang di beberapa titik:
- seluruh dokumen, saat "Setujui semua yang valid" dan saat penerapan;
- hanya baris yang diedit, ditambah baris lain di dokumen yang memakai ISSN lama atau barunya, saat satu baris diedit. Dengan begitu tanda duplikat tetap konsisten di kedua sisi.

## 6. Review (Extraction Review)
- **Tampilan.** Tabel review dipaginasi 100 baris per halaman. Server memuat semua baris secara bertahap, karena API membatasi 1.000 baris per permintaan. Tabel berdampingan dengan pratinjau PDF yang melompat ke `source_page`.
- **Aksi yang tersedia:**
  - **Setujui semua yang valid**: dijalankan di database untuk seluruh dokumen, dan hanya menyetujui baris yang semua tandanya bertingkat info.
  - **Setujui terpilih**: maks. 200 baris per tindakan.
  - **Edit & setujui**: nilai asli disimpan di `original_values`.
  - **Tolak** (dengan catatan) dan **Kembalikan untuk koreksi**.
  - **Cocokkan manual** ke jurnal tertentu, dan **Gantikan akreditasi sebelumnya** untuk baris yang tumpang tindih.
- **ISSN tercetak tidak valid.** Verifikasi ke portal ISSN resmi, lalu perbaiki. Nilai asli tetap tersimpan.

## 7. Penerapan ke database (`apply_extraction_records`)
Hanya baris `approved` yang diproses. Baris yang belum lengkap tidak diterapkan, melainkan dikembalikan ke status `needs_correction` beserta alasannya. Yang termasuk belum lengkap: nama/ISSN/peringkat/periode kosong, ISSN konflik, atau duplikat di SK yang sama.

| Kasus | Hasil |
|---|---|
| ISSN baru | jurnal dibuat dan akreditasi `valid` ditambahkan (beserta `previous_rank` bila tertulis) |
| ISSN dikenal, peringkat/periode baru, admin memilih menggantikan | akreditasi lama → `superseded` (**tetap tersimpan**), akreditasi baru `valid` |
| ISSN dikenal, periode tumpang tindih, tanpa keputusan admin | akreditasi baru `under_review`; peringkat yang tampil tidak berubah dan jurnal masuk Verification Center |
| Dua akreditasi `valid` tumpang tindih dengan peringkat berbeda | status jurnal `conflict`, peringkat disembunyikan sampai diselesaikan |

Setelah minimal satu baris diterapkan, dokumen menjadi `published` dan dapat dibuka pengguna. Penerapan 2.678 baris SK nyata membutuhkan sekitar 23 detik di lingkungan lokal.

**Batas waktu.** Role API Supabase memakai `statement_timeout` 8 detik. Fungsi untuk operasi massal karena itu membawa batas waktunya sendiri, dan PostgREST menerapkannya pada transaksi RPC:

| Fungsi | Batas waktu |
|---|---|
| `apply_extraction_records` | 300 s |
| `refresh_extraction_flags` | 120 s |
| `approve_clean_extraction_records` | 120 s |
| `store_parser_records` | 60 s |
| `finalize_extraction_job` | 60 s |

Halaman dokumen dan review mengekspor `maxDuration = 300` untuk server action-nya.

## 8. Laporan
Laporan penerapan memuat jumlah:
- terdeteksi;
- terverifikasi;
- perlu koreksi;
- duplikat;
- jurnal baru;
- riwayat diperbarui;
- akreditasi digantikan;
- gagal.

Laporan disimpan di `accreditation_documents.publish_report` dan tercatat di Audit Logs (`apply_extraction_records`).

## Jaminan yang diuji

Hal-hal berikut diuji oleh `tests/unit/table-parser.test.ts`, `tests/unit/sk-prompts.test.ts`, `tests/integration/sk-apply.test.ts`, `tests/e2e/sk-workflow.spec.ts`, dan `tests/e2e/sk-table-reader.spec.ts`:
- Tabel lampiran dibaca tanpa AI, termasuk:
  - baris lintas halaman;
  - penomoran yang mulai ulang per bagian;
  - peringkat tujuan pada naik/turun;
  - ISSN tercetak tidak valid yang dipertahankan dan diblokir;
  - nomor SK yang diambil dari badan keputusan, bukan dari surat pengantar.
- Format tabel lain tidak dikenali dan diserahkan ke AI.
- Data tidak terlihat pengguna sebelum diterapkan.
- Hanya baris yang disetujui dan lengkap yang diterapkan. Duplikat dan peringkat kosong ditolak dengan alasan, dan baris yang ditolak tidak diterapkan.
- Persetujuan massal hanya menyetujui baris yang tandanya bertingkat info. Refresh tanda per baris menjaga konsistensi tanda duplikat.
- Menerapkan ulang tidak menggandakan data.
- SK baru menggantikan peringkat tanpa menghapus riwayat. Tumpang tindih tanpa keputusan masuk review, dan konflik menyembunyikan peringkat.
- Riwayat dan dokumen SK tidak dapat dihapus, bahkan oleh admin.
