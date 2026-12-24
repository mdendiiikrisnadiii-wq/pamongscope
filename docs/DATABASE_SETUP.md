# Penyiapan Database

## Lokal (Docker)

```bash
npx supabase start
```

```bash
npm run db:reset
```

`db:reset` menghapus database lokal lalu menerapkan kesembilan migrasi berurutan. Tidak ada `seed.sql`: database dimulai kosong, kecuali 9 kategori bidang ilmu dan nilai bawaan `application_settings` yang dibuat oleh migrasi.

Studio lokal: http://127.0.0.1:54323. Koneksi psql: `postgresql://postgres:postgres@127.0.0.1:54322/postgres`.

Setelah mengubah skema, buat ulang tipe TypeScript:

```bash
npm run db:types
```

## Supabase Cloud

1. Buat project baru di https://supabase.com (pilih region terdekat, mis. Singapura).
2. Dorong migrasi. Tanpa terminal: tempel berkas hasil `node scripts/build-cloud-sql.mjs --out supabase-setup.sql` di SQL Editor ([DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md#jalur-a-dari-browser)). Dengan CLI: hubungkan CLI ke project, lalu dorong migrasi:

```bash
npx supabase login
```

```bash
npx supabase link --project-ref <project-ref>
```

```bash
npx supabase db push
```

3. Di **Authentication → URL Configuration**, set *Site URL* ke domain production dan tambahkan `https://<domain>/auth/callback` ke *Redirect URLs*.
4. Di **Authentication → Providers → Email**, aktifkan *Confirm email*. Sesuaikan template email ke Bahasa Indonesia bila perlu.
5. Di **Authentication → Sign In / Providers → Password**, aktifkan *Leaked password protection*. Aplikasi sudah menangani penolakan sandi lemah atau bocor.
6. Pastikan bucket `sk-documents` dan `article-uploads` tercipta **privat**. Migrasi 0700 membuatnya.
7. Buat administrator pertama: lihat [ADMIN_GUIDE.md](ADMIN_GUIDE.md#bootstrap-administrator-pertama).

### Pembersihan terjadwal

Aktifkan ekstensi `pg_cron` (Database → Extensions), lalu jadwalkan pembersihan analisis yang melewati masa simpan (`analysis_retention_days`):

```sql
select cron.schedule('purge-analyses', '15 2 * * *', 'select public.purge_expired_analyses()');
```

## Strategi backup

| Lapisan | Cara | Frekuensi |
|---|---|---|
| Database | Backup harian otomatis Supabase (paket Pro: 7 hari; aktifkan **Point-in-Time Recovery** untuk data produksi) | otomatis |
| Database (salinan mandiri) | `npx supabase db dump --data-only -f backup-$(date +%F).sql` dari mesin tepercaya, simpan terenkripsi di luar Supabase | mingguan + sebelum migrasi |
| Skema | folder `supabase/migrations` di Git | setiap perubahan |
| Berkas SK | Storage **tidak** termasuk backup database. Unduh bucket `sk-documents` secara berkala (mis. `rclone` dengan kredensial S3 Supabase) ke penyimpanan terpisah | mingguan |
| Unggahan artikel | tidak perlu: berkas dihapus segera setelah dibaca | — |

Uji pemulihan minimal sekali per semester: pulihkan dump ke project staging, jalankan `npm run test:integration` terhadap salinan lokal, lalu periksa jumlah jurnal dan SK.

## Aturan perubahan skema

- Jangan pernah mengedit migrasi yang sudah diterapkan di production. Tambahkan migrasi baru.
- Setiap tabel baru wajib `enable row level security` beserta kebijakan eksplisit. Tes integrasi `tests/integration/security.test.ts` menjadi acuan perilaku yang diharapkan.
- Fungsi `SECURITY DEFINER` wajib `set search_path = ''`, memeriksa peran di baris pertama, dan mencabut `EXECUTE` dari `public, anon`.
