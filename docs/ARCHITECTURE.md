# Arsitektur PAMONGSCOPE

## Gambaran umum

```mermaid
flowchart LR
  subgraph Browser
    UI[React Client Components<br/>form, tabel review, runner]
  end
  subgraph Vercel["Next.js 16 (server)"]
    RSC[Server Components<br/>halaman & query]
    SA[Server Actions<br/>mutasi + Zod]
    RH[Route Handlers<br/>/api/*/step, /api/documents/:id/file]
    AI[lib/ai: runAI()<br/>rate limit + log]
    PX[proxy.ts<br/>refresh sesi]
  end
  subgraph Supabase
    AUTH[Auth]
    PG[(Postgres + RLS<br/>fungsi SECURITY DEFINER)]
    ST[(Storage privat<br/>sk-documents, article-uploads)]
  end
  CL[Claude API]

  UI -->|fetch / server action| SA & RH
  UI -->|unggah langsung, kebijakan folder| ST
  RSC --> PG
  SA --> PG
  RH --> AI --> CL
  AI --> PG
  PX --> AUTH
```

Prinsipnya: **semua otorisasi ditegakkan di Postgres** (RLS + fungsi `SECURITY DEFINER` yang memeriksa `is_admin()`/`is_active_user()`). Pemeriksaan peran di server Next.js (`requireAdmin`, `assertAdmin`) adalah lapisan kedua dan menghasilkan UX yang benar (redirect, pesan error). Lapisan itu tidak menggantikan RLS.

## Struktur direktori

```
src/
  app/
    page.tsx                 landing (statistik dari public_landing_stats)
    (auth)/                  login, register, lupa & reset kata sandi
    app/                     area pengguna (layout memanggil requireUser)
    admin/                   Admin Control Center (layout memanggil requireAdmin)
    api/
      admin/extraction-jobs/[jobId]/step   satu langkah ekstraksi SK (≤300 dtk)
      matcher/[id]/step                    satu tahap analisis artikel (≤300 dtk)
      documents/[id]/file                  signed URL 5 menit untuk PDF SK
  components/
    ui/        primitive (button, input, dialog, table, badge, tabs, misc)
    layout/    app-shell, page-header, pagination, error-view, skeleton
    journals/  kartu jurnal, lencana akreditasi, kartu rekomendasi, tombol simpan/bandingkan
    admin/     form jurnal, daftar admin, dialog alasan, lencana status
  lib/
    ai/        provider (anthropic, mock), prompt, skema Zod, runAI
    sk/        rencana chunk, pipeline ekstraksi, normalisasi baris
    matcher/   pipeline analisis, skor & preferensi
    pdf/       validasi (magic bytes, ukuran, SHA-256), ekstraksi teks & DOCX
    supabase/  klien server/browser/admin, tipe database hasil generate
    validation/ skema Zod untuk semua form
supabase/migrations/   9 migrasi SQL berurutan (sumber kebenaran skema)
scripts/bootstrap-admin.ts
tests/unit | tests/integration | tests/e2e
```

## Peran dan otorisasi

| Lapisan | Pengguna | Admin |
|---|---|---|
| Postgres RLS | baca data resmi bila `status = active`; data pribadi hanya miliknya | semua data resmi; **tidak** dapat membaca analisis/naskah pengguna |
| Trigger `guard_profile_update` | tidak dapat mengubah `role`, `status`, `email` | tidak dapat menurunkan/menangguhkan diri sendiri; admin aktif terakhir dilindungi |
| Trigger `handle_new_user` | registrasi publik selalu `role = user` | admin hanya lewat `bootstrap-admin.ts` atau admin lain |
| Storage | `article-uploads/{uid}/…` hanya miliknya; SK hanya yang `published` (baca) | `sk-documents` penuh; tidak dapat membaca unggahan artikel |
| Next.js | `requireUser()` di layout `/app` | `requireAdmin()` di layout `/admin`, `assertAdmin()` di setiap server action |

Akun `pending` atau `suspended` dialihkan ke `/account-status`, dan RLS menolak semua bacaan data jurnal untuk akun tersebut. Penangguhan juga memblokir login di Supabase Auth (`ban_duration`) bila `SUPABASE_SECRET_KEY` tersedia.

## Pekerjaan AI yang panjang

Fungsi serverless memiliki batas waktu. Karena itu pekerjaan AI dipecah menjadi **langkah idempoten** yang dijalankan browser satu per satu:

- **SK**: `startExtraction` membaca semua halaman dan menyusun rencana chunk (default 2 halaman per chunk; halaman teks dan halaman pindaian dipisah). Setiap `POST /api/admin/extraction-jobs/:id/step` mengklaim satu chunk dengan `claim_extraction_chunk` (penguncian baris), memanggil Claude, lalu menyimpan hasilnya lewat `finish_extraction_chunk`. Bila tab ditutup, admin dapat melanjutkan dari halaman dokumen.
- **Matcher**: dua tahap, `analyzing` (analisis artikel) dan `matching` (kandidat dari `match_journal_candidates` → penilaian Claude). Status disimpan di `article_analyses.status`.

## Keputusan desain yang disengaja

- **AI tidak pernah menulis data resmi.** Hasil ekstraksi masuk ke `accreditation_extraction_records` (staging). Hanya `apply_extraction_records` (admin, baris `approved`) yang menulis ke `journals`/`journal_accreditations`, dan setiap penulisan tercatat di audit.
- **Riwayat tidak dihapus.** `journal_accreditations` dan `accreditation_documents` tidak memiliki kebijakan DELETE, dan trigger `prevent_history_delete` menolak penghapusan di sesi istimewa. Status diubah menjadi `superseded`/`revoked`, bukan dihapus.
- **Konflik tidak ditebak.** Bila dua SK valid yang tumpang tindih memuat peringkat berbeda, view `journal_current_accreditation` mengembalikan `state = conflict` dan `rank = null`.
- **Preferensi pengguna adalah filter, bukan pengubah skor.** Peringkat SINTA tidak menambah skor kesesuaian.
- **Unggahan artikel tidak disimpan.** Berkas dibaca sekali lalu dihapus di blok `finally`; hanya teks hasil ekstraksi yang disimpan di baris analisis milik pengguna.
