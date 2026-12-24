import * as React from "react";
import { cn } from "@/lib/utils";

export const inputClass =
  "block w-full rounded-md border border-line-strong bg-white px-3 text-sm text-ink placeholder:text-ink-muted/80 transition-colors duration-150 hover:border-navy-500 focus-visible:border-navy-700 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-navy-700/30 disabled:cursor-not-allowed disabled:bg-paper aria-invalid:border-danger-700 aria-invalid:focus-visible:outline-danger-700/30";

export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(inputClass, "h-10", className)} {...props} />;
}

export function Textarea({ className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(inputClass, "min-h-24 py-2 leading-relaxed", className)} {...props} />;
}

/** Native select: fully keyboard/screen-reader accessible without a custom ARIA widget. */
export function NativeSelect({ className, children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        inputClass,
        "h-10 appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 20 20%22 fill=%22%23173F65%22><path d=%22M5.3 7.3a1 1 0 0 1 1.4 0L10 10.6l3.3-3.3a1 1 0 1 1 1.4 1.4l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 0 1 0-1.4Z%22/></svg>')] bg-[length:18px] bg-[right_0.6rem_center] bg-no-repeat pr-9",
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export function Checkbox({ className, ...props }: Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">) {
  return (
    <input
      type="checkbox"
      className={cn(
        "size-4 shrink-0 cursor-pointer rounded-sm border-line-strong accent-navy-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy-700",
        className,
      )}
      {...props}
    />
  );
}
