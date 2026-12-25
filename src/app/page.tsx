import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight, BadgeCheck, Bookmark, Columns3, Compass, FileSearch, FileStack, Search, ScanSearch, ShieldCheck, UserRoundCheck,
} from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { ScopeDial } from "@/components/brand/scope-dial";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { formatDate, formatNumber } from "@/lib/format";
import { APC_BUCKETS, INDEXING_OPTIONS } from "@/lib/constants";
import dendiPhoto from "@/assets/contributors/m-dendi-krisnadi.webp";

type LandingStats = {
  journals_total: number;
  journals_accredited: number;
  documents_published: number;
  categories: number;
  by_rank: Record<string, number>;
  last_published_at: string | null;
};

const EMPTY_STATS: LandingStats = {
  journals_total: 0, journals_accredited: 0, documents_published: 0, categories: 0, by_rank: {}, last_published_at: null,
};

async function getStats(): Promise<{ stats: LandingStats; available: boolean }> {
  if (!isSupabaseConfigured()) return { stats: EMPTY_STATS, available: false };
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("public_landing_stats");
    if (error || !data) return { stats: EMPTY_STATS, available: false };
    return { stats: { ...EMPTY_STATS, ...(data as unknown as LandingStats) }, available: true };
  } catch {
    return { stats: EMPTY_STATS, available: false };
  }
}

/**
 * Study programmes shown on the landing page. Journals from an SK carry only a
 * name and a publisher until an administrator adds scope and categories, so each
 * entry opens a keyword search (visible and editable in Journal Explorer) rather
 * than a category filter that would still be empty.
 */
const DISCIPLINES = [
  { name: "Politik Indonesia Terapan", note: "Politik lokal, pemilu, dan demokrasi", q: "politik or pemilu or demokrasi" },
  {
    name: "Pembangunan Ekonomi dan Pemberdayaan Masyarakat",
    note: "Ekonomi daerah, desa, dan pemberdayaan",
    q: 'pemberdayaan or "ekonomi pembangunan" or desa or ekonomi',
  },
  { name: "Studi Kebijakan Publik", note: "Formulasi, implementasi, dan evaluasi kebijakan", q: 'kebijakan or "public policy"' },
  {
    name: "Administrasi Pemerintahan Daerah",
    note: "Otonomi daerah dan tata kelola pemerintahan",
    q: 'pemerintahan or otonomi or "administrasi publik" or governance',
  },
  { name: "Keuangan Publik", note: "Anggaran, pajak, dan akuntansi sektor publik", q: "keuangan or anggaran or akuntansi or pajak" },
  {
    name: "Manajemen Sumber Daya Manusia Sektor Publik",
    note: "Kepegawaian, kompetensi, dan kinerja aparatur",
    q: '"sumber daya manusia" or sdm or kepegawaian or aparatur or "human resource"',
  },
  {
    name: "Teknologi Rekayasa Informasi Pemerintahan",
    note: "E-government dan transformasi digital",
    q: 'informasi or "e-government" or digital',
  },
  { name: "Praktik Perpolisian Tata Pamong", note: "Ketertiban umum dan penegakan peraturan daerah", q: "hukum or kepolisian or ketertiban" },
  {
    name: "Studi Kependudukan dan Pencatatan Sipil",
    note: "Demografi dan administrasi kependudukan",
    q: "kependudukan or demografi or sosial",
  },
  {
    name: "Manajemen Keamanan dan Keselamatan Publik",
    note: "Kebencanaan, keamanan, dan perlindungan masyarakat",
    q: 'keamanan or keselamatan or bencana or lingkungan or "kesehatan masyarakat"',
  },
];

const CONTRIBUTORS = [
  {
    name: "Muhammad Dendi Krisnadi",
    role: "Pengembang Utama dan Inisiator PAMONGSCOPE",
    photo: dendiPhoto,
    alt: "Muhammad Dendi Krisnadi mengenakan seragam praja",
    bio: (
      <>
        Praja Institut Pemerintahan Dalam Negeri (IPDN) yang berfokus menghadirkan platform navigasi publikasi ilmiah berbasis
        kecerdasan buatan (AI), melalui integrasi database jurnal berbasis SK akreditasi terverifikasi, pencarian jurnal
        berdasarkan bidang keilmuan, analisis kesesuaian artikel dengan <em>focus and scope</em>, serta rekomendasi target
        publikasi yang informatif, relevan, dan transparan untuk mendukung produktivitas akademik dosen dan praja.
      </>
    ),
  },
];

const CONTACT = {
  address: "Kampus pusat IPDN, Jl. Ir. Soekarno KM 20, Cibeusi, Jatinangor, Kabupaten Sumedang, Jawa Barat 45363",
  email: "34.0358@praja.ipdn.ac.id",
  phoneDisplay: "0821-5014-2410",
  phoneHref: "tel:+6282150142410",
};

const FAQ = [
  {
    q: "Dari mana data peringkat akreditasi PAMONGSCOPE berasal?",
    a: "Dari dokumen Surat Keputusan (SK) Akreditasi Jurnal Ilmiah yang diunggah operator. AI membantu membaca isi SK, tetapi setiap baris data baru tampil kepada pengguna setelah diperiksa dan disetujui operator. Setiap peringkat dapat ditelusuri ke nomor SK dan halaman sumbernya.",
  },
  {
    q: "Apakah skor kesesuaian AI Journal Matcher berarti peluang artikel diterima?",
    a: "Tidak. Skor kesesuaian hanya mengukur kecocokan topik, scope, metodologi, kata kunci, dan bidang ilmu antara artikel Anda dan jurnal. Keputusan penerimaan sepenuhnya berada pada editor dan reviewer jurnal.",
  },
  {
    q: "Apakah AI dapat merekomendasikan jurnal yang tidak ada di database?",
    a: "Tidak. Semua rekomendasi berasal dari database jurnal PAMONGSCOPE. AI hanya menilai kecocokan kandidat yang sudah tercatat, dan sistem menolak nama jurnal yang tidak dikenal.",
  },
  {
    q: "Apakah artikel yang saya unggah dapat dilihat orang lain?",
    a: "Tidak. Berkas artikel disimpan sementara di folder privat milik akun Anda, dihapus setelah teksnya dibaca, dan hasil analisis hanya dapat diakses oleh akun Anda sendiri. Riwayat analisis dapat Anda hapus kapan saja.",
  },
  {
    q: "Bagaimana jika masa berlaku SK sebuah jurnal sudah lewat?",
    a: "PAMONGSCOPE menandainya sebagai \"periode SK tercatat telah berakhir\", bukan \"tidak terakreditasi\". Bisa jadi SK lanjutan belum diunggah. Selalu konfirmasi pada sumber resmi sebelum mengambil keputusan publikasi.",
  },
  {
    q: "Siapa yang dapat menggunakan PAMONGSCOPE?",
    a: "Dosen dan praja yang memiliki akun. Pendaftaran dapat langsung aktif atau memerlukan persetujuan administrator, sesuai pengaturan aplikasi.",
  },
];

export default async function LandingPage() {
  const { stats, available } = await getStats();

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Logo />
          <nav aria-label="Navigasi halaman" className="hidden items-center gap-6 text-sm text-ink-muted md:flex">
            <a href="#tentang" className="transition-colors duration-150 hover:text-navy-900">Tentang</a>
            <a href="#fitur" className="transition-colors duration-150 hover:text-navy-900">Fitur</a>
            <a href="#akreditasi" className="transition-colors duration-150 hover:text-navy-900">Akreditasi</a>
            <a href="#cara-kerja" className="transition-colors duration-150 hover:text-navy-900">Cara kerja</a>
            <a href="#faq" className="transition-colors duration-150 hover:text-navy-900">FAQ</a>
            <a href="#kontributor" className="transition-colors duration-150 hover:text-navy-900">Kontributor</a>
          </nav>
          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
              <Link href="/register">Daftar</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/login">Sign In</Link>
            </Button>
          </div>
        </div>
      </header>

      <main id="konten">
        {/* Hero */}
        <section className="relative overflow-hidden bg-navy-900 text-white">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-20 sm:px-6 lg:grid-cols-[1.15fr_1fr] lg:py-28">
            <div className="max-w-2xl">
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-gold-400">Pamong Scientific Journal Discovery Platform</p>
              <h1 className="mt-5 font-display text-5xl font-semibold leading-[1.02] tracking-tight text-white sm:text-6xl">
                PAMONGSCOPE
              </h1>
              <p className="mt-4 font-display text-2xl text-gold-400 sm:text-[28px]">Navigate Knowledge. Empower Research.</p>
              <div className="gold-rule mt-8" aria-hidden="true" />
              <p className="mt-6 text-xl font-medium text-white">Find the Right Journal. Advance Your Research.</p>
              <p className="mt-3 max-w-prose text-base leading-relaxed text-navy-100">
                Platform pencarian dan rekomendasi jurnal ilmiah berbasis AI untuk membantu dosen dan praja menemukan target
                publikasi yang sesuai, dengan status akreditasi yang bersumber dari SK resmi dan diverifikasi operator.
              </p>
              <div className="mt-9 flex flex-wrap gap-3">
                <Button asChild variant="gold" size="lg">
                  <Link href="/app/journals">
                    <Compass aria-hidden="true" /> Explore Journal
                  </Link>
                </Button>
                <Button asChild variant="onDark" size="lg">
                  <Link href="/app/matcher">
                    <ScanSearch aria-hidden="true" /> AI Journal Matcher
                  </Link>
                </Button>
                <Button asChild variant="link" size="lg" className="text-white decoration-gold-400 hover:decoration-white">
                  <Link href="/login">Sign In</Link>
                </Button>
              </div>
            </div>
            <div className="mx-auto w-full max-w-md">
              <ScopeDial byRank={stats.by_rank} total={stats.journals_accredited} />
              {!available ? (
                <p className="mt-2 text-center text-xs text-navy-200">Statistik belum dapat dimuat: koneksi database belum dikonfigurasi.</p>
              ) : null}
            </div>
          </div>
        </section>

        {/* About */}
        <section id="tentang" className="scroll-mt-20 py-24">
          <div className="mx-auto grid max-w-6xl gap-12 px-4 sm:px-6 lg:grid-cols-[1fr_1.2fr]">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.14em] text-gold-800">About PAMONGSCOPE</p>
              <h2 className="mt-3 text-3xl font-semibold leading-tight sm:text-4xl">
                Bukan sekadar mesin pencari jurnal.
              </h2>
              <p className="mt-5 max-w-prose leading-relaxed text-ink-muted">
                PAMONGSCOPE menggabungkan database akreditasi jurnal berbasis SK, informasi jurnal dari sumber resmi, dan analisis
                AI untuk menilai kesesuaian artikel dengan ruang lingkup jurnal. Hasilnya: navigasi publikasi yang dapat
                dipertanggungjawabkan, bukan tebakan.
              </p>
            </div>
            <ol className="space-y-0 border-l-2 border-gold-400">
              {[
                { t: "Official document as data source", d: "Peringkat dan masa berlaku akreditasi diambil dari dokumen SK. Setiap angka dapat ditelusuri ke nomor SK dan halaman sumbernya.", icon: FileStack },
                { t: "AI as analysis engine", d: "Claude API membaca SK menjadi data terstruktur dan menganalisis kecocokan artikel dengan Focus and Scope jurnal.", icon: ScanSearch },
                { t: "Human verification as quality control", d: "Operator memeriksa, memperbaiki, lalu menyetujui hasil ekstraksi sebelum data diterbitkan kepada pengguna.", icon: UserRoundCheck },
              ].map((item, i) => (
                <li key={item.t} className="relative pb-8 pl-8 last:pb-0">
                  <span className="absolute -left-[13px] top-0 flex size-6 items-center justify-center rounded-full bg-navy-900 text-xs font-bold text-gold-400">
                    {i + 1}
                  </span>
                  <h3 className="flex items-center gap-2 font-sans text-base font-bold text-navy-900">
                    <item.icon className="size-4 text-navy-700" aria-hidden="true" /> {item.t}
                  </h3>
                  <p className="mt-1.5 max-w-prose text-sm leading-relaxed text-ink-muted">{item.d}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Why */}
        <section className="border-y border-line bg-white py-16">
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-gold-800">Why PAMONGSCOPE</p>
            <h2 className="mt-3 text-3xl font-semibold">Masalah yang sering ditemui saat memilih jurnal</h2>
            <dl className="mt-8 divide-y divide-line border-y border-line">
              {[
                ["Status akreditasi sulit dipastikan", "Peringkat terkini ditentukan dari SK terverifikasi dan periode berlakunya, lengkap dengan riwayat SK."],
                ["Scope jurnal tidak sesuai artikel", "AI membandingkan judul, abstrak, metodologi, dan kata kunci dengan Focus and Scope tiap jurnal."],
                ["Informasi biaya dan submission tersebar", "Biaya publikasi (APC), frekuensi terbit, bahasa, dan tautan submission dikumpulkan dalam satu profil jurnal."],
                ["Membandingkan pilihan memakan waktu", "Bandingkan hingga lima jurnal berdampingan, lalu simpan kandidat favorit Anda."],
              ].map(([problem, answer]) => (
                <div key={problem} className="grid gap-2 py-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] md:gap-10">
                  <dt className="font-semibold text-navy-900">{problem}</dt>
                  <dd className="text-sm leading-relaxed text-ink-muted">{answer}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Features */}
        <section id="fitur" className="scroll-mt-20 py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-gold-800">Main Features</p>
            <h2 className="mt-3 max-w-2xl text-3xl font-semibold sm:text-4xl">Dari pencarian hingga keputusan target publikasi</h2>
            <div className="mt-10 grid gap-6 lg:grid-cols-[1.3fr_1fr]">
              <article className="rounded-lg bg-navy-900 p-8 text-white">
                <ScanSearch className="size-7 text-gold-400" aria-hidden="true" />
                <h3 className="mt-5 text-2xl font-semibold text-white">AI Journal Matcher</h3>
                <p className="mt-3 max-w-prose leading-relaxed text-navy-100">
                  Masukkan judul dan abstrak, atau unggah naskah PDF/DOCX. AI menganalisis topik, tujuan, konsep, metodologi,
                  dan kontribusi penelitian, lalu menilai jurnal dari database PAMONGSCOPE dengan bobot yang transparan.
                </p>
                <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
                  {[["Scope", "35%"], ["Topik", "30%"], ["Metodologi", "15%"], ["Kata kunci", "10%"], ["Bidang ilmu", "10%"]].map(([k, v]) => (
                    <div key={k} className="flex items-baseline justify-between border-b border-white/15 py-1.5">
                      <dt className="text-navy-100">{k}</dt>
                      <dd className="tabular font-semibold text-gold-400">{v}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-4 text-xs text-navy-200">Bobot awal; dapat diubah administrator. Skor kesesuaian bukan peluang diterima.</p>
              </article>
              <ul className="divide-y divide-line rounded-lg border border-line bg-white">
                {[
                  { icon: Compass, t: "Journal Explorer", d: "Cari berdasarkan nama, ISSN, penerbit, kata kunci, dan bidang ilmu dengan filter peringkat, APC, dan indeksasi." },
                  { icon: BadgeCheck, t: "SINTA & Accreditation", d: "Peringkat, nomor SK, masa berlaku, dan riwayat akreditasi yang terverifikasi." },
                  { icon: Columns3, t: "Journal Comparison", d: "Bandingkan hingga lima jurnal dalam satu tabel." },
                  { icon: Bookmark, t: "Saved Journals & riwayat analisis", d: "Simpan kandidat dan buka kembali hasil analisis artikel Anda." },
                ].map((f) => (
                  <li key={f.t} className="flex gap-4 p-5">
                    <f.icon className="mt-0.5 size-5 shrink-0 text-navy-700" aria-hidden="true" />
                    <div>
                      <h3 className="font-sans text-base font-bold text-navy-900">{f.t}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-ink-muted">{f.d}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Disciplines */}
        <section className="bg-navy-50 py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.14em] text-gold-800">Explore by Discipline</p>
                <h2 className="mt-3 text-3xl font-semibold">Bidang ilmu kepamongprajaan dan sekitarnya</h2>
              </div>
              <p className="max-w-sm text-sm text-ink-muted">
                Pilih bidang untuk mencari jurnal terkait di Journal Explorer (perlu masuk). Kata kuncinya dapat Anda ubah di sana.
              </p>
            </div>
            <ul className="mt-8 grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-2">
              {DISCIPLINES.map((d) => (
                <li key={d.name} className="bg-white">
                  <Link
                    href={`/app/journals?q=${encodeURIComponent(d.q)}`}
                    className="group flex h-full items-start justify-between gap-3 p-5 transition-colors duration-150 hover:bg-gold-100/50"
                  >
                    <span>
                      <span className="block font-semibold text-navy-900">{d.name}</span>
                      <span className="mt-1 block text-sm text-ink-muted">{d.note}</span>
                    </span>
                    <ArrowRight className="mt-1 size-4 shrink-0 text-navy-700 transition-colors duration-150 group-hover:text-gold-800" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Accreditation */}
        <section id="akreditasi" className="scroll-mt-20 py-24">
          <div className="mx-auto grid max-w-6xl gap-12 px-4 sm:px-6 lg:grid-cols-2">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.14em] text-gold-800">Journal Accreditation</p>
              <h2 className="mt-3 text-3xl font-semibold sm:text-4xl">Peringkat yang dapat ditelusuri ke SK sumbernya</h2>
              <p className="mt-5 max-w-prose leading-relaxed text-ink-muted">
                Peringkat terkini ditentukan dari SK dan periode akreditasi yang telah diverifikasi, bukan dari dokumen yang
                paling akhir diunggah. Jika dua keputusan saling bertentangan, sistem tidak memilih otomatis: data ditandai untuk
                pemeriksaan operator.
              </p>
              <ul className="mt-6 space-y-3 text-sm">
                <li className="flex gap-3"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-success-700" aria-hidden="true" /> Data SK yang belum disetujui operator tidak pernah ditampilkan kepada pengguna.</li>
                <li className="flex gap-3"><FileSearch className="mt-0.5 size-4 shrink-0 text-navy-700" aria-hidden="true" /> Riwayat SK lama tetap tersimpan dan tidak dihapus.</li>
                <li className="flex gap-3"><BadgeCheck className="mt-0.5 size-4 shrink-0 text-navy-700" aria-hidden="true" /> Periode yang telah berakhir tidak otomatis dianggap kehilangan akreditasi.</li>
              </ul>
            </div>
            <div className="rounded-lg border border-line bg-white p-6 shadow-card">
              <h3 className="font-sans text-sm font-bold uppercase tracking-wide text-navy-800">Kondisi database saat ini</h3>
              <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line">
                {[
                  ["Jurnal aktif", formatNumber(stats.journals_total)],
                  ["Terakreditasi (terverifikasi)", formatNumber(stats.journals_accredited)],
                  ["Dokumen SK diterbitkan", formatNumber(stats.documents_published)],
                  ["SK terakhir diterbitkan", stats.last_published_at ? formatDate(stats.last_published_at) : "Belum ada"],
                ].map(([k, v]) => (
                  <div key={k} className="bg-white p-4">
                    <dt className="text-xs text-ink-muted">{k}</dt>
                    <dd className="tabular mt-1 font-display text-2xl font-semibold text-navy-900">{v}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-4 text-xs text-ink-muted">
                Semua angka dihitung langsung dari database. Konfirmasi status akreditasi pada sumber resmi sebelum mengirim naskah.
              </p>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="cara-kerja" className="scroll-mt-20 bg-navy-900 py-16 text-white">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-gold-400">How It Works</p>
            <h2 className="mt-3 text-3xl font-semibold text-white">Empat langkah menuju target publikasi</h2>
            <ol className="mt-10 grid gap-8 md:grid-cols-4">
              {[
                ["Masukkan artikel", "Judul, abstrak, kata kunci, atau unggah PDF/DOCX."],
                ["AI menganalisis", "Topik, tujuan, konsep, metodologi, dan bidang ilmu diidentifikasi."],
                ["Dicocokkan dengan database", "Hanya jurnal terdaftar yang dinilai, lengkap dengan alasan."],
                ["Bandingkan dan putuskan", "Periksa SK, APC, dan scope; simpan atau bandingkan."],
              ].map(([t, d], i) => (
                <li key={t} className="border-t border-gold-400/60 pt-4">
                  <span className="tabular font-display text-3xl text-gold-400">0{i + 1}</span>
                  <h3 className="mt-2 font-sans text-base font-bold text-white">{t}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-navy-100">{d}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Search preview */}
        <section className="py-20">
          <div className="mx-auto max-w-4xl px-4 sm:px-6">
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-gold-800">Journal Search Preview</p>
            <h2 className="mt-3 text-3xl font-semibold">Mulai dari satu kata kunci</h2>
            <form action="/app/journals" method="get" className="mt-6 flex flex-col gap-2 rounded-lg border border-line bg-white p-2 shadow-card sm:flex-row" role="search">
              <label htmlFor="landing-q" className="sr-only">Cari jurnal</label>
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
                <input
                  id="landing-q"
                  name="q"
                  type="search"
                  placeholder="Nama jurnal, ISSN, penerbit, atau topik (mis. pelayanan publik)"
                  className="h-12 w-full rounded-md border-0 bg-transparent pl-10 pr-3 text-base placeholder:text-ink-muted/80 focus-visible:outline-2 focus-visible:outline-navy-700"
                />
              </div>
              <Button type="submit" size="lg">Cari jurnal</Button>
            </form>
            <div className="mt-6 grid gap-6 text-sm sm:grid-cols-[auto_1fr]">
              <p className="font-semibold text-navy-900">Filter tersedia</p>
              <div className="space-y-2 text-ink-muted">
                <p><span className="font-medium text-navy-900">Peringkat:</span> SINTA 1–6, belum terverifikasi, periode berakhir.</p>
                <p><span className="font-medium text-navy-900">Biaya publikasi:</span> {APC_BUCKETS.map((b) => b.label).join(" · ")}.</p>
                <p><span className="font-medium text-navy-900">Indeksasi:</span> {INDEXING_OPTIONS.map((b) => b.label).join(" · ")}.</p>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="scroll-mt-20 border-t border-line bg-white py-16">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-gold-800">FAQ</p>
            <h2 className="mt-3 text-3xl font-semibold">Pertanyaan yang sering diajukan</h2>
            <div className="mt-8 divide-y divide-line rounded-lg border border-line">
              {FAQ.map((item) => (
                <details key={item.q} className="group px-5 py-4 [&_summary::-webkit-details-marker]:hidden">
                  <summary className="flex items-start justify-between gap-4 font-semibold text-navy-900">
                    {item.q}
                    <span className="mt-0.5 text-lg leading-none text-gold-800 transition-transform duration-150 group-open:rotate-45" aria-hidden="true">+</span>
                  </summary>
                  <p className="mt-3 max-w-prose text-sm leading-relaxed text-ink-muted">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Contributors */}
        <section id="kontributor" className="scroll-mt-20 border-t border-line py-20">
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-gold-800">Kontributor</p>
            <h2 className="mt-3 text-3xl font-semibold">Kontributor PAMONGSCOPE</h2>
            <ul className="mt-10 space-y-10">
              {CONTRIBUTORS.map((c) => (
                <li key={c.name} className="grid items-start gap-8 rounded-lg border border-line bg-white p-6 sm:p-8 md:grid-cols-[240px_1fr]">
                  <Image
                    src={c.photo}
                    alt={c.alt}
                    placeholder="blur"
                    sizes="(min-width: 768px) 240px, 100vw"
                    className="aspect-[4/5] w-full max-w-60 rounded-lg object-cover"
                  />
                  <div>
                    <h3 className="text-2xl font-semibold text-navy-900">{c.name}</h3>
                    <p className="mt-1 text-sm font-medium text-gold-800">{c.role}</p>
                    <p className="mt-4 max-w-prose leading-relaxed text-ink-muted">{c.bio}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <footer className="bg-navy-950 text-navy-100">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-[1.3fr_0.8fr_0.7fr_1.3fr]">
          <div>
            <Logo tone="dark" />
            <p className="mt-4 max-w-sm text-sm font-medium text-white">Navigate Knowledge. Empower Research.</p>
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-navy-200">
              Platform pencarian, analisis, dan rekomendasi jurnal ilmiah untuk mendukung produktivitas publikasi dosen dan praja.
            </p>
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Aplikasi</p>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link href="/app/journals" className="hover:text-white">Journal Explorer</Link></li>
              <li><Link href="/app/matcher" className="hover:text-white">AI Journal Matcher</Link></li>
              <li><Link href="/app/accreditation" className="hover:text-white">SINTA & Accreditation</Link></li>
            </ul>
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Akun</p>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link href="/login" className="hover:text-white">Sign In</Link></li>
              <li><Link href="/register" className="hover:text-white">Daftar akun</Link></li>
            </ul>
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Hubungi Kami</p>
            <address className="mt-3 space-y-2 text-sm not-italic leading-relaxed">
              <p className="text-navy-200">{CONTACT.address}</p>
              <p>
                <a href={`mailto:${CONTACT.email}`} className="wrap-anywhere underline-offset-2 hover:text-white hover:underline">
                  {CONTACT.email}
                </a>
              </p>
              <p>
                <a href={CONTACT.phoneHref} className="underline-offset-2 hover:text-white hover:underline">
                  {CONTACT.phoneDisplay}
                </a>
              </p>
            </address>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="mx-auto max-w-6xl space-y-1.5 px-4 py-5 text-xs leading-relaxed text-navy-200 sm:px-6">
            <p className="text-navy-100">
              An academic technology initiative developed by M. Dendi Krisnadi, Praja of the Institut Pemerintahan Dalam Negeri
              (IPDN).
            </p>
            <p>
              PAMONGSCOPE bukan situs resmi IPDN maupun institusi lain. Status akreditasi berasal dari SK yang telah diverifikasi
              operator; konfirmasi pada sumber resmi sebelum mengambil keputusan publikasi.
            </p>
          </div>
        </div>
      </footer>
    </>
  );
}
