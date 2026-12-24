import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function Progress({ value, label, className }: { value: number; label: string; className?: string }) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className={cn("space-y-1", className)}>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        className="h-2 w-full overflow-hidden rounded-full bg-navy-100"
      >
        <div className="h-full rounded-full bg-navy-800 transition-[width] duration-200" style={{ width: `${pct}%` }} />
      </div>
      <p className="tabular text-xs text-ink-muted">{label}: {pct}%</p>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("animate-pulse rounded-md bg-navy-100", className)} />;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  description: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-start gap-3 rounded-lg border border-dashed border-line-strong bg-white px-6 py-10 sm:items-center sm:text-center", className)}>
      <Icon className="size-8 text-navy-700" aria-hidden="true" />
      <div className="space-y-1">
        <p className="font-display text-lg font-semibold text-navy-900">{title}</p>
        <div className="max-w-prose text-sm text-ink-muted">{description}</div>
      </div>
      {action}
    </div>
  );
}

export function Alert({
  tone = "info",
  title,
  children,
  className,
}: {
  tone?: "info" | "warning" | "danger" | "success";
  title?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  const tones = {
    info: "border-navy-700 bg-navy-50 text-navy-900",
    warning: "border-warning-700 bg-warning-50 text-warning-700",
    danger: "border-danger-700 bg-danger-50 text-danger-700",
    success: "border-success-700 bg-success-50 text-success-700",
  } as const;
  const labels = { info: "Informasi", warning: "Perhatian", danger: "Kesalahan", success: "Berhasil" } as const;
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cn("rounded-md border-l-4 px-4 py-3 text-sm", tones[tone], className)}>
      <p className="font-semibold">
        <span className="sr-only">{labels[tone]}: </span>
        {title ?? labels[tone]}
      </p>
      {children ? <div className="mt-1 leading-relaxed [&_a]:underline">{children}</div> : null}
    </div>
  );
}

export function Separator({ className }: { className?: string }) {
  return <hr className={cn("border-line", className)} />;
}
