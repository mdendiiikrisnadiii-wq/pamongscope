import { AlertTriangle, CircleAlert, Info } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  DOCUMENT_STATUS_LABEL,
  EXTRACTION_FLAGS,
  JOB_STATUS_LABEL,
  REVIEW_STATUS_LABEL,
  flagSeverity,
} from "@/lib/constants";

type Tone = "neutral" | "navy" | "gold" | "success" | "warning" | "danger" | "outline";

const DOC_TONE: Record<string, Tone> = {
  uploaded: "neutral",
  processing: "gold",
  extracted: "gold",
  in_review: "warning",
  published: "success",
  rejected: "danger",
  archived: "outline",
};

const JOB_TONE: Record<string, Tone> = {
  queued: "neutral",
  extracting_text: "gold",
  analyzing: "gold",
  completed: "success",
  failed: "danger",
  cancelled: "outline",
};

const REVIEW_TONE: Record<string, Tone> = {
  pending: "neutral",
  approved: "success",
  rejected: "danger",
  needs_correction: "warning",
  applied: "navy",
};

export function DocumentStatusBadge({ status }: { status: string }) {
  return <Badge tone={DOC_TONE[status] ?? "neutral"}>{DOCUMENT_STATUS_LABEL[status] ?? status}</Badge>;
}

export function JobStatusBadge({ status }: { status: string }) {
  return <Badge tone={JOB_TONE[status] ?? "neutral"}>{JOB_STATUS_LABEL[status] ?? status}</Badge>;
}

export function ReviewStatusBadge({ status }: { status: string }) {
  return <Badge tone={REVIEW_TONE[status] ?? "neutral"}>{REVIEW_STATUS_LABEL[status] ?? status}</Badge>;
}

/** Severity is conveyed by icon + text, never colour alone. */
export function FlagBadge({ flag, showHint = false }: { flag: string; showHint?: boolean }) {
  const meta = EXTRACTION_FLAGS[flag];
  const severity = flagSeverity(flag);
  const Icon = severity === "block" ? CircleAlert : severity === "review" ? AlertTriangle : Info;
  const tone: Tone = severity === "block" ? "danger" : severity === "review" ? "warning" : "outline";
  const prefix = severity === "block" ? "Wajib diperbaiki: " : severity === "review" ? "Periksa: " : "";
  return (
    <Badge tone={tone} title={meta?.hint}>
      <Icon aria-hidden="true" />
      <span className="sr-only">{prefix}</span>
      {meta?.label ?? flag}
      {showHint && meta?.hint ? <span className="font-normal opacity-80"> — {meta.hint}</span> : null}
    </Badge>
  );
}

export function DemoBadge() {
  return (
    <Badge tone="warning" title="Data dihasilkan penyedia AI mock untuk pengujian, bukan Claude API.">
      DEMO
    </Badge>
  );
}
