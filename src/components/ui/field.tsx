import * as React from "react";
import { cn } from "@/lib/utils";

export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn("block text-sm font-medium text-navy-900", className)} {...props} />;
}

type FieldProps = {
  id: string;
  label: React.ReactNode;
  description?: React.ReactNode;
  error?: string;
  required?: boolean;
  className?: string;
  children: React.ReactElement<{ id?: string; "aria-describedby"?: string; "aria-invalid"?: boolean }>;
};

/** Label + control + help/error text with correct aria wiring. */
export function Field({ id, label, description, error, required, className, children }: FieldProps) {
  const descId = description ? `${id}-desc` : undefined;
  const errId = error ? `${id}-err` : undefined;
  const describedBy = [descId, errId].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id}>
        {label}
        {required ? <span className="ml-0.5 text-danger-700" aria-hidden="true">*</span> : null}
      </Label>
      {React.cloneElement(children, { id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined })}
      {description ? (
        <p id={descId} className="text-xs text-ink-muted">{description}</p>
      ) : null}
      {error ? (
        <p id={errId} role="alert" className="flex items-center gap-1 text-xs font-medium text-danger-700">
          <span aria-hidden="true">!</span> {error}
        </p>
      ) : null}
    </div>
  );
}
