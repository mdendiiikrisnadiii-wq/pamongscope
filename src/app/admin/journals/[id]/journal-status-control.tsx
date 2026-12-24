"use client";

import { useRouter } from "next/navigation";
import { EyeOff, RotateCcw } from "lucide-react";
import { toast } from "sonner";

import { ReasonDialog } from "@/components/admin/reason-dialog";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";

import { setJournalStatus } from "../actions";

export function JournalStatusControl({ journalId, status }: { journalId: string; status: "active" | "inactive" }) {
  const router = useRouter();
  return (
    <section aria-labelledby="status-title" className="rounded-lg border border-line bg-white p-5 shadow-card">
      <h2 id="status-title" className="text-lg font-semibold">Status jurnal</h2>
      <p className="mt-1 text-xs text-ink-muted">
        {status === "active"
          ? "Jurnal nonaktif tidak tampil bagi pengguna dan tidak direkomendasikan. Data dan riwayat tetap tersimpan."
          : "Mengaktifkan kembali menampilkan jurnal ini di Explorer dan Matcher."}
      </p>
      <div className="mt-4">
        {status === "active" ? (
          <ReasonDialog
            trigger={<Button variant="secondary" className="w-full"><EyeOff aria-hidden="true" /> Nonaktifkan jurnal</Button>}
            title="Nonaktifkan jurnal?"
            description="Contoh alasan: jurnal berhenti terbit, situs tidak aktif, atau data duplikat yang akan digabung."
            label="Alasan penonaktifan"
            confirmLabel="Nonaktifkan"
            tone="danger"
            onSubmit={(reason) => setJournalStatus(journalId, "inactive", reason)}
          />
        ) : (
          <ConfirmDialog
            trigger={<Button variant="secondary" className="w-full"><RotateCcw aria-hidden="true" /> Aktifkan kembali</Button>}
            title="Aktifkan kembali jurnal?"
            description="Jurnal akan tampil lagi bagi pengguna."
            confirmLabel="Aktifkan"
            onConfirm={async () => {
              const res = await setJournalStatus(journalId, "active", "");
              if (res.ok) toast.success(res.message ?? "Diaktifkan.");
              else toast.error(res.error);
              router.refresh();
            }}
          />
        )}
      </div>
    </section>
  );
}
