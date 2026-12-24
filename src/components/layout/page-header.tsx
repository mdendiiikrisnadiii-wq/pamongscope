import * as React from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

export function PageHeader({
  title,
  description,
  eyebrow,
  actions,
  breadcrumbs,
}: {
  title: string;
  description?: React.ReactNode;
  eyebrow?: string;
  actions?: React.ReactNode;
  breadcrumbs?: { href: string; label: string }[];
}) {
  return (
    <header className="mb-7 flex flex-col gap-4 border-b border-line pb-6 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0 space-y-2">
        {breadcrumbs?.length ? (
          <nav aria-label="Breadcrumb">
            <ol className="flex flex-wrap items-center gap-1 text-xs text-ink-muted">
              {breadcrumbs.map((b) => (
                <li key={b.href} className="flex items-center gap-1">
                  <Link href={b.href} className="underline-offset-4 transition-colors duration-150 hover:text-navy-900 hover:underline">
                    {b.label}
                  </Link>
                  <ChevronRight className="size-3" aria-hidden="true" />
                </li>
              ))}
            </ol>
          </nav>
        ) : null}
        {eyebrow ? <p className="text-xs font-medium uppercase tracking-[0.14em] text-gold-800">{eyebrow}</p> : null}
        <h1 className="text-[28px] font-semibold leading-tight sm:text-[32px]">{title}</h1>
        {description ? <div className="max-w-3xl text-sm leading-relaxed text-ink-muted">{description}</div> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </header>
  );
}
