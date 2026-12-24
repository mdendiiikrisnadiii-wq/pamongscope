import { BadgeCheck, CircleAlert, CircleDashed, History } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ACCREDITATION_STATE_SHORT, type AccreditationState } from "@/lib/constants";
import { cn } from "@/lib/utils";

const RANK_STYLES: Record<number, string> = {
  1: "bg-navy-950 text-gold-400 ring-gold-400/60",
  2: "bg-navy-900 text-white ring-navy-900",
  3: "bg-navy-800 text-white ring-navy-800",
  4: "bg-navy-700 text-white ring-navy-700",
  5: "bg-navy-600 text-white ring-navy-600",
  6: "bg-navy-500 text-white ring-navy-500",
};

/** SINTA rank label. The number is always printed, so colour is never the only cue. */
export function RankBadge({ rank, className, muted }: { rank: number | null | undefined; className?: string; muted?: boolean }) {
  if (!rank) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-xs font-bold tracking-wide ring-1 ring-inset tabular",
        muted ? "bg-white text-navy-700 ring-line-strong line-through decoration-1" : RANK_STYLES[rank],
        className,
      )}
    >
      SINTA {rank}
    </span>
  );
}

export function AccreditationStateBadge({ state }: { state: string | null | undefined }) {
  const s = (state ?? "none") as AccreditationState;
  switch (s) {
    case "accredited":
      return (
        <Badge tone="success">
          <BadgeCheck aria-hidden="true" /> {ACCREDITATION_STATE_SHORT.accredited}
        </Badge>
      );
    case "conflict":
      return (
        <Badge tone="warning">
          <CircleAlert aria-hidden="true" /> {ACCREDITATION_STATE_SHORT.conflict}
        </Badge>
      );
    case "period_ended":
      return (
        <Badge tone="outline">
          <History aria-hidden="true" /> {ACCREDITATION_STATE_SHORT.period_ended}
        </Badge>
      );
    default:
      return (
        <Badge tone="outline">
          <CircleDashed aria-hidden="true" /> {ACCREDITATION_STATE_SHORT.none}
        </Badge>
      );
  }
}

/** Combined display: rank only when the state is accredited; otherwise the state explains why. */
export function AccreditationSummary({ state, rank }: { state: string | null | undefined; rank: number | null | undefined }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {state === "accredited" ? <RankBadge rank={rank} /> : null}
      {state === "period_ended" && rank ? <RankBadge rank={rank} muted /> : null}
      <AccreditationStateBadge state={state} />
    </span>
  );
}
