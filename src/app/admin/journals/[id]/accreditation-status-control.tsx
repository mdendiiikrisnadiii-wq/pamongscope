"use client";

import * as React from "react";
import { Pencil } from "lucide-react";

import { ReasonDialog } from "@/components/admin/reason-dialog";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { NativeSelect } from "@/components/ui/input";

import { setAccreditationStatus } from "../actions";

type Status = "valid" | "superseded" | "revoked" | "under_review";

const OPTIONS: { value: Status; label: string }[] = [
  { value: "valid", label: "Berlaku" },
  { value: "under_review", label: "Sedang ditinjau" },
  { value: "superseded", label: "Digantikan SK lain" },
  { value: "revoked", label: "Dicabut" },
];

export function AccreditationStatusControl({ accreditationId, current }: { accreditationId: string; current: string }) {
  const [status, setStatus] = React.useState<Status>((current as Status) ?? "valid");
  return (
    <ReasonDialog
      trigger={<Button variant="ghost" size="icon" aria-label="Ubah status akreditasi"><Pencil aria-hidden="true" /></Button>}
      title="Ubah status akreditasi"
      description="Gunakan hanya bila ada dasar resmi, misalnya SK pencabutan atau koreksi. Peringkat tidak dapat diubah di sini; peringkat hanya berasal dari SK."
      label="Dasar perubahan"
      confirmLabel="Simpan status"
      onSubmit={(note) => setAccreditationStatus(accreditationId, status, note)}
    >
      <Field id={`acc-status-${accreditationId}`} label="Status baru">
        <NativeSelect value={status} onChange={(e) => setStatus(e.target.value as Status)}>
          {OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </NativeSelect>
      </Field>
    </ReasonDialog>
  );
}
