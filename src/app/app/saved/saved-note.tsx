"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { updateSavedNote } from "@/app/app/journals/actions";
import { Button } from "@/components/ui/button";

export function SavedNote({ journalId, initial }: { journalId: string; initial: string }) {
  const [note, setNote] = React.useState(initial);
  const [savedValue, setSavedValue] = React.useState(initial);
  const [pending, startTransition] = React.useTransition();
  const id = `note-${journalId}`;
  return (
    <div>
      <label htmlFor={id} className="sr-only">Catatan</label>
      <textarea
        id={id}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={1000}
        rows={2}
        placeholder="Catatan pribadi…"
        className="w-full resize-y rounded-md border border-line-strong bg-white px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-navy-700"
      />
      {note !== savedValue ? (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="mt-1"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const res = await updateSavedNote(journalId, note);
              if (!res.ok) {
                toast.error(res.error);
                return;
              }
              setSavedValue(note);
              toast.success(res.message ?? "Tersimpan.");
            })
          }
        >
          {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null} Simpan catatan
        </Button>
      ) : null}
    </div>
  );
}
