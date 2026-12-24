# Panduan Deployment: Vercel + Supabase Cloud

Ada dua jalur. **Jalur A** dikerjakan seluruhnya dari browser, tanpa terminal atau Node.js di komputer Anda. **Jalur B** memakai Supabase CLI dan cocok untuk tim pengembang. Hasil keduanya sama: skema yang dibuat berkas SQL Jalur A sudah dibandingkan dengan hasil migrasi CLI, dan hasilnya identik.

## Jalur A: dari browser

Siapkan tiga akun: GitHub (repositori kode), Supabase, dan Vercel. Siapkan juga kunci Claude API dari https://platform.claude.com.

**1. Database (Supabase)**
1. Di https://supabase.com, buat project baru. Pilih region terdekat (mis. Singapura) dan simpan kata sandi database di tempat aman.
2. Buka **SQL Editor → New query**, tempel seluruh isi `supabase-setup.sql`, lalu tekan **Run**. Semua perintah berjalan dalam satu transaksi: bila ada yang gagal, tidak ada yang berubah. Berkas ini dibuat dengan `node scripts/build-cloud-sql.mjs --out supabase-setup.sql`.
3. Buka **Project Settings → API Keys**, lalu catat *Project URL*, *Publishable key* (`sb_publishable_…`), dan *Secret key* (`sb_secret_…`). Secret key hanya boleh diisi di Vercel. Jangan kirim lewat chat atau email.

**2. Aplikasi (Vercel)**
1. Di https://vercel.com/new, impor repositori `pamongscope` dari GitHub.
2. Pada **Environment Variables**, isi:

| Nama | Nilai |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | `https://<nama-project>.vercel.app` (perbarui bila domain dari Vercel berbeda) |
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key |
| `SUPABASE_SECRET_KEY` | Secret key |
| `AI_PROVIDER` | `anthropic` |
| `ANTHROPIC_API_KEY` | kunci Claude API Anda |

   Opsional: isi `ANTHROPIC_MODEL=claude-opus-5-5` bila organisasi Claude Anda memakai *zero data retention*.
3. Tekan **Deploy**, lalu tunggu sampai selesai. Catat domain yang diberikan Vercel. Bila berbeda dari `NEXT_PUBLIC_SITE_URL`, perbarui variabel itu lalu jalankan **Redeploy**.

**3. Hubungkan login**
Di Supabase, buka **Authentication → URL Configuration**:
- set *Site URL* ke domain Vercel;
- tambahkan `https://<domain>/auth/callback` ke *Redirect URLs*.

**4. Administrator pertama**
1. Buka `https://<domain>/register` dan daftar dengan email Anda sendiri. Layanan email bawaan Supabase hanya andal untuk alamat anggota tim project, jadi pakai email yang sama dengan akun Supabase Anda. Lalu konfirmasi email.
2. Di **SQL Editor**, jalankan:

```sql
select public.bootstrap_first_admin('email-anda@kampus.ac.id');
```

   Fungsi ini hanya dapat dipanggil dari SQL Editor (pemilik database), bukan lewat API, bahkan dengan secret key sekalipun. Ia menolak bila sudah ada administrator aktif, dan tercatat di Audit Logs.
3. Masuk ke aplikasi. Menu **Admin Control Center** akan muncul.

**5. Isi data**
1. Buka **Upload SK Akreditasi**, unggah PDF SK, lalu tekan **Mulai pemrosesan**. Tabel lampiran standar terbaca dalam beberapa detik.
2. Tekan **Isi kolom kosong dari saran**, cocokkan nomor & tanggal SK dengan PDF, lalu simpan.
3. Buka **Review**, tekan **Setujui semua yang valid**, lalu **Terapkan ke database**.
4. Buka **AI Configuration** dan tekan **Uji koneksi** untuk memastikan kunci Claude API bekerja.

**6. Sebelum mengundang pengguna lain: pasang SMTP sendiri**
Layanan email bawaan Supabase hanya mengirim ke alamat anggota tim project dan dibatasi beberapa email per jam. Tanpa SMTP sendiri, dosen dan praja yang mendaftar tidak akan menerima email konfirmasi, sehingga tidak bisa masuk.
1. Siapkan layanan email transaksional (mis. Resend, Brevo, Postmark, atau SMTP kampus) dengan domain pengirim yang sudah diverifikasi.
2. Di Supabase, buka **Authentication → Emails → SMTP Settings**, aktifkan *Custom SMTP*, lalu isi host, port, username, kata sandi, dan alamat pengirim. Kata sandi SMTP hanya diisi di sana.
3. Di **Authentication → Rate Limits**, sesuaikan batas email per jam dengan jumlah pendaftar yang diperkirakan.
4. Uji dengan mendaftar memakai alamat di luar tim project.

**Pembaruan skema di Jalur A.** Bila ada migrasi baru, buat berkas yang hanya berisi migrasi setelah versi terakhir yang sudah diterapkan, lalu jalankan di SQL Editor sebelum kode baru di-deploy. Bila salah satu migrasi di dalamnya sudah pernah dijalankan, berkas itu menolak berjalan tanpa mengubah apa pun.

```bash
node scripts/build-cloud-sql.mjs --since <versi-terakhir> --out update.sql
```

## Jalur B: dengan Supabase CLI

### 1. Supabase
Ikuti [DATABASE_SETUP.md](DATABASE_SETUP.md#supabase-cloud): buat project, jalankan `supabase db push`, atur URL redirect Auth, aktifkan konfirmasi email & proteksi sandi bocor, lalu jadwalkan `purge_expired_analyses`.

### 2. Vercel
1. Impor repositori di https://vercel.com/new. Framework terdeteksi sebagai Next.js; perintah build `next build`.
2. Isi Environment Variables (Production & Preview) sesuai [ENVIRONMENT_SETUP.md](ENVIRONMENT_SETUP.md):
   - `NEXT_PUBLIC_SITE_URL` = `https://<domain-anda>`
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SECRET_KEY` (tanpa awalan `NEXT_PUBLIC_`)
   - `ANTHROPIC_API_KEY`, opsional `ANTHROPIC_MODEL`, `ANTHROPIC_EFFORT`
   - **Jangan** isi `AI_PROVIDER=mock` maupun `PAMONGSCOPE_ALLOW_DEMO_AI` di production.
3. Route `/api/admin/extraction-jobs/[jobId]/step` dan `/api/matcher/[id]/step` memakai `maxDuration = 300`, demikian juga halaman dokumen SK dan Extraction Review (untuk server action membaca dan menerapkan ribuan baris). Pastikan paket Vercel Anda mengizinkan durasi fungsi 300 detik (Fluid Compute). Bila batasnya lebih rendah, turunkan "Halaman SK per langkah AI" menjadi 1 di Application Settings. Perlu diingat bahwa penerapan SK berukuran ±2.700 baris butuh sekitar 25 detik.
   - Supabase membatasi role API (`authenticated`) 8 detik per statement. Fungsi operasi massal membawa `statement_timeout` sendiri, dan PostgREST (v12 ke atas) menerapkannya pada transaksi RPC: `apply_extraction_records` 300 s, `refresh_extraction_flags` dan `approve_clean_extraction_records` 120 s. **Jangan** menaikkan batas global role `authenticated`.
4. Deploy, lalu jalankan bootstrap administrator pertama dari mesin tepercaya dengan `.env.local` yang menunjuk project production ([ADMIN_GUIDE.md](ADMIN_GUIDE.md#bootstrap-administrator-pertama)). Hapus kunci rahasia dari mesin itu setelah selesai. Alternatif tanpa terminal: `bootstrap_first_admin` di SQL Editor (Jalur A langkah 4).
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
