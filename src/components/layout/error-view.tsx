"use client";

import * as React from "react";
import Link from "next/link";
import { AlertOctagon, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";

/** Shared fallback for route error boundaries. Never shows server error details, only the digest for support. */
export function ErrorView({ error, retry, homeHref, homeLabel }: { error: unknown; retry: () => void; homeHref: string; homeLabel: string }) {
  React.useEffect(() => {
    console.error(error);
  }, [error]);
  const digest = error instanceof Error && "digest" in error ? String((error as Error & { digest?: string }).digest ?? "") : "";
  return (
    <div role="alert" className="mx-auto max-w-xl rounded-lg border border-line bg-white p-8 shadow-card">
      <AlertOctagon className="size-8 text-danger-700" aria-hidden="true" />
      <h1 className="mt-4 text-2xl font-semibold">Halaman ini gagal dimuat</h1>
      <p className="mt-2 text-sm text-ink-muted">
        Terjadi kesalahan saat memuat data. Data Anda tidak berubah. Coba muat ulang; bila terus terjadi, laporkan ke administrator
        {digest ? " dengan menyertakan kode di bawah." : "."}
      </p>
      {digest ? <p className="mt-3 rounded-md bg-paper px-3 py-2 font-mono text-xs">Kode: {digest}</p> : null}
      <div className="mt-6 flex flex-wrap gap-3">
        <Button type="button" onClick={() => retry()}>
          <RotateCcw aria-hidden="true" /> Coba lagi
        </Button>
        <Button asChild variant="secondary">
          <Link href={homeHref}>{homeLabel}</Link>
        </Button>
      </div>
    </div>
  );
}
