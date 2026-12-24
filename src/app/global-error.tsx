"use client";

import "./globals.css";

export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-paper text-ink">
        <title>Terjadi kesalahan · PAMONGSCOPE</title>
        <main className="mx-auto max-w-xl px-6 py-24">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold-600">PAMONGSCOPE</p>
          <h1 className="mt-3 text-2xl font-semibold">Aplikasi gagal dimuat</h1>
          <p className="mt-2 text-sm text-ink-muted">Terjadi kesalahan tak terduga. Data Anda tidak berubah. Silakan coba lagi.</p>
          <button type="button" onClick={() => retry()} className="mt-6 rounded-md bg-navy-900 px-4 py-2.5 text-sm font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy-700">
            Coba lagi
          </button>
        </main>
      </body>
    </html>
  );
}
