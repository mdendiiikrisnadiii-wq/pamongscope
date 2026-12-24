import type { Metadata } from "next";
import Link from "next/link";

import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Halaman tidak ditemukan" };

export default function NotFound() {
  return (
    <main id="konten" className="flex min-h-screen flex-col px-6 py-10">
      <Link href="/" aria-label="PAMONGSCOPE — beranda" className="self-start">
        <Logo />
      </Link>
      <div className="mx-auto my-auto max-w-lg py-16">
        <p className="font-display text-7xl font-semibold text-navy-900 tabular">404</p>
        <h1 className="mt-4 text-2xl font-semibold">Halaman tidak ditemukan</h1>
        <p className="mt-2 text-ink-muted">
          Tautan mungkin salah ketik, jurnal sudah digabungkan dengan entri lain, atau Anda tidak memiliki akses ke halaman ini.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button asChild><Link href="/app">Ke dashboard</Link></Button>
          <Button asChild variant="secondary"><Link href="/app/journals">Cari jurnal</Link></Button>
        </div>
      </div>
    </main>
  );
}
