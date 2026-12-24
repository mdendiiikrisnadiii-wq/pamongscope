# PAMONGSCOPE

**Pamong Scientific Journal Discovery Platform**: *Navigate Knowledge. Empower Research.*

Aplikasi web untuk dosen dan praja yang mencari jurnal ilmiah. Fiturnya: pencarian jurnal, cek status akreditasi SINTA, perbandingan jurnal, dan rekomendasi jurnal berbasis AI untuk naskah artikel. Data peringkat SINTA berasal **hanya** dari SK Akreditasi Jurnal yang diunggah administrator, dibaca mesin, lalu diverifikasi manusia sebelum diterbitkan. Tabel lampiran berformat standar dibaca langsung dari teks PDF; halaman lain, format lain, dan hasil pindai dibaca AI.

> PAMONGSCOPE bukan produk resmi IPDN maupun Kemdiktisaintek. Aplikasi tidak memakai lambang resmi institusi mana pun. Sebelum memakai identitas institusi, minta izin penggunaannya.

## Fitur

| Pengguna (dosen/praja) | Administrator |
|---|---|
| Dashboard, Journal Explorer (filter SINTA 1–6, APC, indeksasi, 9 bidang), Journal Detail | Admin Dashboard dengan statistik dari database |
| AI Journal Matcher: analisis 10 aspek artikel, rekomendasi **hanya** dari database internal | Upload SK, pembaca tabel lampiran (tanpa AI) + pemrosesan AI (teks + OCR halaman pindaian), Extraction Review berdampingan dengan PDF |
| SINTA & Accreditation, Journal Comparison (maks. 5), Saved Journals + catatan | Persetujuan per baris → penerapan ke database + laporan penerapan |
| Riwayat analisis (privat), Profile Settings + ganti kata sandi | Manajemen jurnal, metadata, kategori, duplikat & penggabungan, akreditasi |
| | User Management, Verification Center, Audit Logs, Application Settings, AI Configuration |

## Teknologi

Next.js 16 (App Router, TypeScript), Tailwind CSS 4, komponen bergaya shadcn/ui (Radix), React Hook Form + Zod, Supabase (Postgres, Auth, RLS, Storage), Anthropic Claude API melalui `@anthropic-ai/sdk`, Vitest, Playwright.

## Menjalankan secara lokal

Prasyarat: Node.js 20.9+ dan Docker (untuk Supabase lokal).

```bash
npm install
```

```bash
npx supabase start
```

```bash
cp .env.example .env.local
```

Isi `.env.local` dengan URL dan kunci yang dicetak `npx supabase status`. Lihat [docs/ENVIRONMENT_SETUP.md](docs/ENVIRONMENT_SETUP.md).

```bash
npm run db:reset
```

```bash
BOOTSTRAP_ADMIN_PASSWORD='ganti-dengan-sandi-kuat' npm run bootstrap:admin -- --email admin@kampus.ac.id --name "Nama Admin"
```

```bash
npm run dev
```

Buka http://127.0.0.1:3000. Database dimulai **kosong**. Tidak ada data jurnal contoh: data jurnal resmi masuk hanya lewat SK yang diunggah dan diverifikasi, atau lewat input manual administrator.

### Kredensial Claude API

Aplikasi membaca kunci dari variabel lingkungan `ANTHROPIC_API_KEY` di server. Buat kunci di Claude Console (https://platform.claude.com), lalu isi `ANTHROPIC_API_KEY` di `.env.local` (lokal) atau di Environment Variables Vercel (production). Jika kunci kosong, fitur AI menampilkan pesan "konfigurasi diperlukan" dan tidak pernah menghasilkan keluaran palsu.

Untuk pengembangan tanpa kunci, `AI_PROVIDER=mock` memakai penyedia demonstrasi. Penyedia ini ditolak di production, dan setiap hasilnya diberi label **DEMO**.

## Pengujian

```bash
npm run typecheck
```

```bash
npm run lint
```

```bash
npm test
```

```bash
npm run test:integration
```

```bash
npm run test:e2e
```

Tes integrasi dan E2E hanya mau berjalan terhadap Supabase **lokal**. Keduanya menolak URL selain `127.0.0.1`/`localhost`. Playwright menyalakan server dev dengan `AI_PROVIDER=mock`. Jika server di port 3000 sudah berjalan, server itu dipakai ulang, jadi pastikan server tersebut juga berjalan dengan `AI_PROVIDER=mock`. Tidak ada token Claude yang terpakai. Jika Chromium bawaan Playwright tidak tersedia, set `PLAYWRIGHT_CHROMIUM_PATH`.

## Dokumentasi

| Dokumen | Isi |
|---|---|
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | Struktur aplikasi, alur data, batas keamanan |
| [DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) | ERD, tabel, view, fungsi, RLS |
| [DATABASE_SETUP.md](docs/DATABASE_SETUP.md) | Migrasi, tipe TypeScript, backup & pemulihan |
| [ENVIRONMENT_SETUP.md](docs/ENVIRONMENT_SETUP.md) | Semua variabel lingkungan |
| [AI_INTEGRATION.md](docs/AI_INTEGRATION.md) | Penyedia AI, model, prompt, skema keluaran, batas penggunaan |
| [SK_EXTRACTION_WORKFLOW.md](docs/SK_EXTRACTION_WORKFLOW.md) | Alur SK dari unggah sampai terbit |
| [ADMIN_GUIDE.md](docs/ADMIN_GUIDE.md) | Panduan administrator, termasuk bootstrap admin pertama |
| [USER_GUIDE.md](docs/USER_GUIDE.md) | Panduan dosen dan praja |
| [DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md) | Vercel + Supabase Cloud, checklist production |

## Claude Code vs Claude API

Dua hal ini berbeda. **Claude Code** adalah alat pengembang yang dipakai untuk menulis kode repositori ini; ia tidak dibutuhkan saat aplikasi berjalan. **Claude API** adalah layanan yang dipanggil server aplikasi saat berjalan, untuk membaca SK dan menganalisis artikel, dengan kunci `ANTHROPIC_API_KEY`.
