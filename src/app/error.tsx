"use client";

import { ErrorView } from "@/components/layout/error-view";

export default function RootError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <main id="konten" className="px-4 py-24">
      <ErrorView error={error} retry={retry} homeHref="/" homeLabel="Ke beranda" />
    </main>
  );
}
