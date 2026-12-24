import Link from "next/link";
import { cn } from "@/lib/utils";

/** PAMONGSCOPE mark: a scope reticle (compass bearing) — not an institutional emblem. */
export function LogoMark({ className, tone = "dark" }: { className?: string; tone?: "dark" | "light" }) {
  const ring = tone === "dark" ? "#D9BC82" : "#173F65";
  const needle = tone === "dark" ? "#FFFFFF" : "#102C46";
  const bg = tone === "dark" ? "#102C46" : "transparent";
  return (
    <svg viewBox="0 0 40 40" className={cn("size-9", className)} aria-hidden="true" focusable="false">
      <rect width="40" height="40" rx="8" fill={bg} />
      <circle cx="20" cy="20" r="12.5" fill="none" stroke={ring} strokeWidth="1.6" />
      <circle cx="20" cy="20" r="6.5" fill="none" stroke={ring} strokeWidth="1.2" opacity="0.7" />
      <path d="M20 4.5v5M20 30.5v5M4.5 20h5M30.5 20h5" stroke={ring} strokeWidth="1.6" strokeLinecap="round" />
      <path d="M20 20l7.5-7.5" stroke={needle} strokeWidth="2" strokeLinecap="round" />
      <circle cx="20" cy="20" r="1.9" fill={needle} />
    </svg>
  );
}

export function Logo({
  href = "/",
  tone = "light",
  subtitle = true,
  className,
}: {
  href?: string;
  tone?: "dark" | "light";
  subtitle?: boolean;
  className?: string;
}) {
  return (
    <Link href={href} className={cn("group inline-flex items-center gap-2.5 rounded-md", className)} aria-label="PAMONGSCOPE — beranda">
      <LogoMark tone={tone === "light" ? "dark" : "dark"} />
      <span className="flex flex-col leading-none">
        <span className={cn("font-display text-[17px] font-semibold tracking-[0.08em]", tone === "light" ? "text-navy-900" : "text-white")}>
          PAMONGSCOPE
        </span>
        {subtitle ? (
          <span className={cn("mt-1 text-[10.5px] font-medium tracking-wide", tone === "light" ? "text-ink-muted" : "text-navy-200")}>
            Journal Discovery Platform
          </span>
        ) : null}
      </span>
    </Link>
  );
}
