import { cn } from "@/lib/utils";

/** Journal logo from the admin-entered URL, with a monogram fallback. */
export function JournalLogo({ name, url, size = "md" }: { name: string; url: string | null | undefined; size?: "sm" | "md" | "lg" }) {
  const dim = size === "lg" ? "size-16 text-xl" : size === "sm" ? "size-9 text-xs" : "size-12 text-sm";
  const letters = name
    .replace(/^(jurnal|journal|the)\s+/i, "")
    .split(/\s+/)
    .filter((w) => /^[A-Za-z]/.test(w))
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  if (url) {
    return (
      // External logos are admin-entered URLs on arbitrary hosts, so next/image remote patterns cannot be enumerated.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={url} alt={`Logo ${name}`} referrerPolicy="no-referrer" loading="lazy" className={cn(dim, "shrink-0 rounded-md border border-line bg-white object-contain p-1")} />
    );
  }
  return (
    <span aria-hidden="true" className={cn(dim, "inline-flex shrink-0 items-center justify-center rounded-md bg-navy-900 font-display font-semibold text-gold-400")}>
      {letters || "J"}
    </span>
  );
}
