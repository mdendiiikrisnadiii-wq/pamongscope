"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Columns3, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { setComparison } from "@/app/app/journals/actions";
import { Button } from "@/components/ui/button";

export function CompareTopButton({ journalIds, analysisId }: { journalIds: string[]; analysisId: string }) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();
  return (
    <Button
      type="button"
      variant="secondary"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const res = await setComparison(journalIds, analysisId);
          if (!res.ok) {
            toast.error(res.error);
            return;
          }
          router.push("/app/compare");
        })
      }
    >
      {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Columns3 aria-hidden="true" />}
      Bandingkan {journalIds.length} teratas
    </Button>
  );
}
