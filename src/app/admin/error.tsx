"use client";

import { ErrorView } from "@/components/layout/error-view";

export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="py-12">
      <ErrorView error={error} retry={retry} homeHref="/admin" homeLabel="Ke Admin Dashboard" />
    </div>
  );
}
