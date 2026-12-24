"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bookmark, BookmarkCheck, Check, Columns3, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { addToComparison, removeFromComparison, toggleSavedJournal } from "@/app/app/journals/actions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function SaveJournalButton({
  journalId,
  initialSaved,
  compact,
  className,
}: {
  journalId: string;
  initialSaved: boolean;
  compact?: boolean;
  className?: string;
}) {
  const [saved, setSaved] = React.useState(initialSaved);
  const [pending, startTransition] = React.useTransition();
  return (
    <Button
      type="button"
      variant={saved ? "secondary" : "ghost"}
      size={compact ? "icon" : "sm"}
      aria-pressed={saved}
      aria-label={compact ? "Simpan jurnal" : undefined}
      title={saved ? "Tersimpan — tekan untuk menghapus dari simpanan" : undefined}
      className={className}
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const res = await toggleSavedJournal(journalId, !saved);
          if (!res.ok) {
            toast.error(res.error);
            return;
          }
          setSaved(!saved);
          toast.success(res.message ?? "");
        })
      }
    >
      {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : saved ? <BookmarkCheck aria-hidden="true" /> : <Bookmark aria-hidden="true" />}
      {compact ? null : "Simpan jurnal"}
    </Button>
  );
}

export function CompareJournalButton({
  journalId,
  initialInCompare,
  compact,
  className,
}: {
  journalId: string;
  initialInCompare: boolean;
  compact?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const [inCompare, setInCompare] = React.useState(initialInCompare);
  const [pending, startTransition] = React.useTransition();
  return (
    <Button
      type="button"
      variant={inCompare ? "secondary" : "ghost"}
      size={compact ? "icon" : "sm"}
      aria-pressed={inCompare}
      aria-label={compact ? "Bandingkan" : undefined}
      title={inCompare ? "Di perbandingan — tekan untuk menghapus" : undefined}
      className={cn(className)}
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const res = inCompare ? await removeFromComparison(journalId) : await addToComparison(journalId);
          if (!res.ok) {
            toast.error(res.error, {
              action: { label: "Buka perbandingan", onClick: () => router.push("/app/compare") },
            });
            return;
          }
          setInCompare(!inCompare);
          toast.success(res.message ?? "", inCompare ? undefined : { action: { label: "Lihat", onClick: () => router.push("/app/compare") } });
        })
      }
    >
      {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : inCompare ? <Check aria-hidden="true" /> : <Columns3 aria-hidden="true" />}
      {compact ? null : "Bandingkan"}
    </Button>
  );
}

export function CompareLink({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <Link href="/app/compare" className="text-sm font-medium text-navy-700 underline underline-offset-4">
      Perbandingan ({count})
    </Link>
  );
}
