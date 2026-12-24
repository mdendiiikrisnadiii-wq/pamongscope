# Panduan Deployment: Vercel + Supabase Cloud

## 1. Supabase
Ikuti [DATABASE_SETUP.md](DATABASE_SETUP.md#supabase-cloud): buat project, jalankan `supabase db push`, atur URL redirect Auth, aktifkan konfirmasi email & proteksi sandi bocor, lalu jadwalkan `purge_expired_analyses`.

## 2. Vercel
1. Impor repositori di https://vercel.com/new. Framework terdeteksi sebagai Next.js; perintah build `next build`.
2. Isi Environment Variables (Production & Preview) sesuai [ENVIRONMENT_SETUP.md](ENVIRONMENT_SETUP.md):
   - `NEXT_PUBLIC_SITE_URL` = `https://<domain-anda>`
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SECRET_KEY` (tanpa awalan `NEXT_PUBLIC_`)
   - `ANTHROPIC_API_KEY`, opsional `ANTHROPIC_MODEL`, `ANTHROPIC_EFFORT`
   - **Jangan** isi `AI_PROVIDER=mock` maupun `PAMONGSCOPE_ALLOW_DEMO_AI` di production.
3. Route `/api/admin/extraction-jobs/[jobId]/step` dan `/api/matcher/[id]/step` memakai `maxDuration = 300`, demikian juga halaman dokumen SK dan Extraction Review (untuk server action membaca dan menerapkan ribuan baris). Pastikan paket Vercel Anda mengizinkan durasi fungsi 300 detik (Fluid Compute). Bila batasnya lebih rendah, turunkan "Halaman SK per langkah AI" menjadi 1 di Application Settings. Perlu diingat bahwa penerapan SK berukuran ±2.700 baris butuh sekitar 25 detik.
   - Supabase membatasi role API (`authenticated`) 8 detik per statement. Fungsi operasi massal membawa `statement_timeout` sendiri, dan PostgREST (v12 ke atas) menerapkannya pada transaksi RPC: `apply_extraction_records` 300 s, `refresh_extraction_flags` dan `approve_clean_extraction_records` 120 s. **Jangan** menaikkan batas global role `authenticated`.
4. Deploy, lalu jalankan bootstrap administrator pertama dari mesin tepercaya dengan `.env.local` yang menunjuk project production ([ADMIN_GUIDE.md](ADMIN_GUIDE.md#bootstrap-administrator-pertama)). Hapus kunci rahasia dari mesin itu setelah selesai.
5. Masuk sebagai admin → **AI Configuration** → **Uji koneksi**.

## 3. Checklist sebelum go-live

- [ ] `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:integration`, `npm run test:e2e` lulus di lokal.
- [ ] `next build` sukses, lalu cari nilai kunci rahasia di bundle klien. Hasilnya harus kosong:

```bash
grep -rlF "$SUPABASE_SECRET_KEY" .next/static
```

```bash
grep -rlF "$ANTHROPIC_API_KEY" .next/static
```

- [ ] Bucket `sk-documents` dan `article-uploads` berstatus **private**.
- [ ] Hanya satu atau dua akun admin, masing-masing dengan kata sandi kuat. Aktifkan MFA di Supabase Auth bila tersedia di paket Anda.
- [ ] URL redirect Auth hanya berisi domain production (dan preview yang dipercaya).
- [ ] Mode registrasi sesuai kebijakan (Application Settings).
- [ ] Backup harian aktif, PITR dipertimbangkan, dan prosedur backup Storage berjalan ([DATABASE_SETUP.md](DATABASE_SETUP.md#strategi-backup)).
- [ ] Teks landing page dan footer tidak mengklaim produk resmi institusi dan tidak memakai lambang resmi tanpa izin tertulis.
- [ ] Bila memakai organisasi Claude dengan *zero data retention*: `ANTHROPIC_MODEL=claude-opus-5-5`.

## 4. Operasional
- **Pemantauan**: AI Configuration (kegagalan & token 30 hari), Audit Logs, log fungsi Vercel. Server action tidak mencatat argumennya (`logging.serverFunctions: false`), sehingga kata sandi tidak pernah masuk log.
- **Pembaruan skema**: tambahkan migrasi baru, uji dengan `npm run db:reset` + seluruh tes, lalu jalankan `supabase db push` sebelum deploy kode yang membutuhkannya.
- **Insiden kunci bocor**: cabut kunci di Supabase/Claude Console, buat kunci baru, perbarui di Vercel, lalu redeploy.
