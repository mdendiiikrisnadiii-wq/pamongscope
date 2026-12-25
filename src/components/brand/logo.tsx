import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";
import logoOnLight from "@/assets/brand/pamongscope-logo-light.png";
import logoOnDark from "@/assets/brand/pamongscope-logo-dark.png";

/**
 * PAMONGSCOPE lockup (mark + wordmark), cut from the owner's logo file with a
 * transparent background. `tone` names the background it sits on: "light" uses the
 * navy-and-gold original, "dark" turns the navy parts white.
 */
export function Logo({
  href = "/",
  tone = "light",
  size = "md",
  belowFold = false,
  className,
}: {
  href?: string;
  tone?: "dark" | "light";
  size?: "sm" | "md";
  /** Set for logos outside the first screen (footer) so they load lazily. */
  belowFold?: boolean;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn("inline-flex shrink-0 items-center rounded-md", className)}
      aria-label={href === "/" ? "PAMONGSCOPE — beranda" : "PAMONGSCOPE — dashboard"}
    >
      <Image
        src={tone === "light" ? logoOnLight : logoOnDark}
        alt=""
        loading={belowFold ? "lazy" : "eager"}
        sizes={size === "sm" ? "192px" : "(min-width: 640px) 216px, 192px"}
        className={cn("w-auto", size === "sm" ? "h-8" : "h-8 sm:h-9")}
      />
    </Link>
  );
}
