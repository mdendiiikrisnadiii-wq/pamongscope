# Variabel Lingkungan

Salin `.env.example` ke `.env.local` untuk pengembangan. Di Vercel, isi lewat **Project → Settings → Environment Variables**. File `.env*` tidak pernah di-commit, kecuali `.env.example`.

| Variabel | Wajib | Terlihat browser | Keterangan |
|---|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | ya | ya | URL dasar aplikasi, dipakai untuk tautan email konfirmasi & reset kata sandi |
| `NEXT_PUBLIC_SUPABASE_URL` | ya | ya | URL project Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | ya | ya | kunci `sb_publishable_…` (atau kunci lama `NEXT_PUBLIC_SUPABASE_ANON_KEY`). Aman di browser karena semua akses dibatasi RLS |
| `SUPABASE_SECRET_KEY` | disarankan | **tidak** | kunci `sb_secret_…` (atau `SUPABASE_SERVICE_ROLE_KEY`). Dipakai `bootstrap-admin.ts` dan untuk memblokir login akun yang ditangguhkan. Tanpa kunci ini, penangguhan tetap berlaku di database, tetapi sesi aktif baru berakhir saat token kedaluwarsa |
| `AI_PROVIDER` | tidak | tidak | `anthropic` (bawaan) atau `mock` (hanya pengembangan/tes; ditolak saat `NODE_ENV=production`) |
| `ANTHROPIC_API_KEY` | untuk fitur AI | **tidak** | kunci Claude API dari https://platform.claude.com. Bila kosong, fitur AI menampilkan "konfigurasi diperlukan" |
| `ANTHROPIC_MODEL` | tidak | tidak | bawaan `claude-opus-5-6`. Model ini mensyaratkan retensi data 30 hari; untuk organisasi dengan *zero data retention* gunakan `claude-opus-5-5` |
| `ANTHROPIC_EFFORT` | tidak | tidak | menimpa effort semua fitur: `low`, `medium`, `high`, `xhigh`, `max` |
| `PAMONGSCOPE_ALLOW_DEMO_AI` | tidak | tidak | `true` hanya untuk demo publik berlabel jelas; mengizinkan `AI_PROVIDER=mock` di production |
| `BOOTSTRAP_ADMIN_PASSWORD` | tidak | tidak | hanya saat menjalankan `npm run bootstrap:admin`; jangan disimpan di file |
| `PLAYWRIGHT_CHROMIUM_PATH`, `E2E_BASE_URL` | tidak | tidak | khusus pengujian |

## Aturan keamanan

- Hanya variabel berawalan `NEXT_PUBLIC_` yang dikirim ke browser. **Jangan** memberi awalan itu pada kunci rahasia.
- Modul yang membaca kunci rahasia atau memanggil AI (`lib/supabase/admin.ts`, `lib/ai/anthropic.ts`, `lib/ai/index.ts`, pipeline SK & matcher) diawali `import "server-only"`. Build gagal bila modul itu terimpor ke komponen klien.
- Setelah `next build`, verifikasi bahwa folder `.next/static` tidak memuat nilai kunci rahasia (lihat checklist di [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md)).
- Rotasi kunci: buat kunci baru di Supabase/Claude Console, perbarui di Vercel, redeploy, lalu cabut kunci lama.
