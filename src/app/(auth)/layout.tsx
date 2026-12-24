import { Logo } from "@/components/brand/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="relative hidden flex-col justify-between bg-navy-900 p-10 text-white lg:flex">
        <Logo tone="dark" />
        <div className="max-w-md">
          <div className="gold-rule" aria-hidden="true" />
          <p className="mt-6 font-display text-3xl leading-snug text-white">Navigate Knowledge. Empower Research.</p>
          <p className="mt-4 text-sm leading-relaxed text-navy-100">
            Status akreditasi bersumber dari SK resmi yang diverifikasi operator. AI membantu membaca dokumen dan menilai
            kesesuaian artikel, tetapi keputusan data tetap di tangan manusia.
          </p>
        </div>
        <p className="text-xs text-navy-200">Bukan situs resmi institusi.</p>
      </aside>
      <main id="konten" className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <Logo />
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
