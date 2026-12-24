import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-xs font-medium leading-5 whitespace-nowrap [&_svg]:size-3.5",
  {
    variants: {
      tone: {
        neutral: "bg-navy-50 text-navy-800 ring-1 ring-inset ring-navy-100",
        navy: "bg-navy-900 text-white",
        gold: "bg-gold-100 text-gold-800 ring-1 ring-inset ring-gold-200",
        success: "bg-success-50 text-success-700 ring-1 ring-inset ring-success-700/20",
        warning: "bg-warning-50 text-warning-700 ring-1 ring-inset ring-warning-700/20",
        danger: "bg-danger-50 text-danger-700 ring-1 ring-inset ring-danger-700/20",
        outline: "text-ink-muted ring-1 ring-inset ring-line-strong",
      },
    },
    defaultVariants: { tone: "neutral" },
  },
);

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, tone, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}
