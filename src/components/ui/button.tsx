import * as React from "react";
import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy-700 disabled:pointer-events-none disabled:opacity-55 [&_svg]:size-4 [&_svg]:shrink-0 cursor-pointer",
  {
    variants: {
      variant: {
        primary: "bg-navy-900 text-white shadow-card hover:bg-navy-800",
        gold: "bg-gold-400 text-navy-950 hover:bg-gold-500",
        secondary: "border border-line-strong bg-white text-navy-900 hover:border-navy-700 hover:bg-navy-50",
        ghost: "text-navy-900 hover:bg-navy-100",
        danger: "bg-danger-700 text-white hover:bg-[#7f1616]",
        link: "h-auto px-0 text-navy-800 underline underline-offset-4 decoration-gold-400 hover:decoration-navy-800",
        onDark: "border border-white/30 bg-transparent text-white hover:bg-white/10",
      },
      size: {
        sm: "h-8 px-3 text-[13px]",
        md: "h-10 px-4",
        lg: "h-12 px-6 text-base",
        icon: "size-9",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export function Button({ className, variant, size, asChild = false, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button";
  return <Comp className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}

export { buttonVariants };
