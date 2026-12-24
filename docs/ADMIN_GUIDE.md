# Panduan Administrator: PAMONGSCOPE ADMIN CONTROL CENTER

## Bootstrap administrator pertama

Registrasi publik **tidak pernah** dapat membuat administrator. Trigger database memaksa `role = user`, apa pun isi formulirnya. Administrator pertama dibuat dari mesin tepercaya dengan kunci rahasia Supabase:

```bash
BOOTSTRAP_ADMIN_PASSWORD='sandi-kuat-minimal-12-karakter' npm run bootstrap:admin -- --email admin@kampus.ac.id --name "Nama Lengkap"
```

Untuk menaikkan akun yang sudah terdaftar:

```bash
npm run bootstrap:admin -- --email dosen@kampus.ac.id --promote
```

**Tanpa terminal (SQL Editor Supabase).** Daftarkan akun lewat halaman `/register`, konfirmasi email, lalu jalankan perintah berikut di SQL Editor project Supabase:

```sql
select public.bootstrap_first_admin('admin@kampus.ac.id');
```

Fungsi ini hanya dapat dipanggil oleh pemilik database (SQL Editor), tidak lewat API. Kata sandi tetap dipilih sendiri oleh pemilik akun dan tidak pernah melewati SQL.

- Kata sandi dibaca dari variabel lingkungan, tidak dari argumen baris perintah, agar tidak tercatat di riwayat shell. Bila tidak diisi, skrip membuat sandi acak kuat dan menampilkannya **sekali**. Segera ganti setelah login pertama.
- Skrip menolak berjalan bila sudah ada administrator aktif, kecuali dengan `--force`.
- Aksi bootstrap tercatat di Audit Logs (`bootstrap_admin`).
- Administrator berikutnya cukup dinaikkan perannya dari **User Management**.

## Menu

| Menu | Kegunaan |
|---|---|
| **Admin Dashboard** | Angka jurnal, SK, antrean review, pengguna, dan penggunaan AI. Saat database kosong, dashboard menampilkan langkah awal |
| **SK Document Management** | Daftar SK dengan status, nomor internal, jumlah jurnal, dan riwayat pemrosesan |
| **Upload SK Akreditasi** | Unggah PDF (maks. sesuai pengaturan, ≤50 MB) beserta metadata awal |
| **AI Document Processing** | Progres per chunk, ulang chunk gagal, batalkan |
| **Extraction Review** | Antrean dokumen yang menunggu review |
| **Journal Database Management** | Tambah, edit, nonaktifkan jurnal; filter masalah data (tanpa scope, tanpa website, APC belum diketahui, dst.); deteksi & gabungkan duplikat |
| **Accreditation Management** | Semua catatan akreditasi; ubah status (`valid`, `superseded`, `revoked`, `under_review`) dengan alasan |
| **Journal Metadata Management** | Jurnal yang metadata atau scope-nya belum lengkap atau belum diverifikasi |
| **Journal Category Management** | Kelola bidang ilmu (kategori yang masih dipakai tidak dapat dihapus) |
| **User Management** | Setujui/tolak pendaftaran, tangguhkan/aktifkan, naikkan/cabut peran admin, kirim tautan reset kata sandi |
| **Verification Center** | Jurnal berstatus konflik, menunggu review, atau periode berakhir |
| **Audit Logs** | Semua perubahan dengan nilai sebelum/sesudah; filter data, tindakan, rekaman, pelaku, tanggal |
| **Application Settings** | Mode registrasi, batas unggahan, halaman per langkah AI, kandidat per analisis, masa simpan analisis |
| **AI Configuration** | Status penyedia & model, uji koneksi, bobot skor (total 100), batas penggunaan per jam, statistik 30 hari |

## Memproses SK: langkah ringkas

1. **Upload SK**: isi judul. Nomor dan tanggal SK boleh dikosongkan, karena keduanya akan disarankan dari isi dokumen.
2. **Mulai pemrosesan**.
   - SK dengan tabel lampiran standar (NO | NAMA JURNAL | EISSN | NAMA PENERBIT | PERINGKAT) langsung terbaca tanpa AI dalam beberapa detik. Metodenya tampil "Tabel teks PDF (tanpa AI)".
   - Dokumen berformat lain diproses AI per bagian halaman. Halaman pindaian membutuhkan waktu lebih lama.
3. Tekan **"Isi kolom kosong dari saran"**, lalu cocokkan nomor & tanggal SK dengan PDF. Nomor yang benar adalah nomor di bawah "KEPUTUSAN … NOMOR", **bukan** nomor surat pengantar di halaman pertama. Simpan metadata.
4. Buka **Review** dan tekan **Setujui semua yang valid**. Periksa sisa baris yang memiliki flag: buka baris, bandingkan dengan PDF di halaman sumber, lalu edit & setujui, tolak, atau kembalikan untuk koreksi.
   - `issn_invalid` pada baris hasil pembaca tabel berarti ISSN **tercetak** demikian di SK. Verifikasi ke portal ISSN resmi sebelum memperbaikinya.
   - `name_short` berarti nama sangat pendek, misalnya akronim. Setujui bila memang tercetak demikian.
5. Untuk baris `conflicts_existing`/`previous_rank_mismatch`, putuskan apakah SK ini **menggantikan** akreditasi sebelumnya.
6. **Terapkan ke database** dan simpan laporan penerapan. Untuk ribuan baris, proses ini memakan waktu sekitar setengah sampai satu menit; biarkan halaman terbuka.

Catatan: SK hanya memuat nama, EISSN, penerbit, peringkat, dan periode. Focus & scope, website, dan APC jurnal baru harus dilengkapi di **Journal Metadata**. Tanpa scope, AI Journal Matcher tidak dapat memberi skor kesesuaian penuh.

Penjelasan lengkap flag dan aturan penerapan ada di [SK_EXTRACTION_WORKFLOW.md](SK_EXTRACTION_WORKFLOW.md).

## Aturan kerja

- Jangan menambahkan peringkat SINTA tanpa SK. Input manual jurnal hanya untuk metadata (scope, website, APC, dst.); peringkat berasal dari SK.
- Jangan menghapus riwayat. Aplikasi memang tidak menyediakan penghapusan untuk akreditasi dan SK; ubah statusnya dengan alasan.
- Saat menggabungkan duplikat, pilih entri yang datanya paling lengkap untuk dipertahankan. Riwayat akreditasi, sumber, kategori, dan simpanan pengguna dipindahkan ke jurnal tersebut.
- Administrator **tidak dapat** melihat analisis artikel atau naskah pengguna, dan tidak dapat melihat kata sandi. Bantuan akses hanya lewat "Kirim tautan atur ulang kata sandi".
- Setiap perubahan tercatat dengan nama Anda di Audit Logs.

## Mode registrasi

- **Terbuka**: akun langsung aktif setelah email dikonfirmasi.
- **Perlu persetujuan**: akun baru berstatus `pending` dan tidak dapat membaca data apa pun sampai disetujui di User Management. Menolak pendaftaran menangguhkan akun beserta alasannya. Data pengguna tidak dihapus.
