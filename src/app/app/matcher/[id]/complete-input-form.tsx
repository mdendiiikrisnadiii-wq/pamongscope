"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";

import { updateAnalysisInput } from "../actions";

export function CompleteInputForm({ analysisId, abstract, keywords }: { analysisId: string; abstract: string; keywords: string }) {
  const router = useRouter();
  const [text, setText] = React.useState(abstract);
  const [kw, setKw] = React.useState(keywords);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        startTransition(async () => {
          const res = await updateAnalysisInput(analysisId, text, kw);
          if (!res.ok) {
            setError(res.error);
            return;
          }
          router.refresh();
        });
      }}
    >
      <Field id="c-abstract" label="Lengkapi abstrak" required error={error ?? undefined} description={`${words} kata`}>
        <Textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} maxLength={10000} />
      </Field>
      <Field id="c-keywords" label="Kata kunci">
        <Input value={kw} onChange={(e) => setKw(e.target.value)} />
      </Field>
      <Button type="submit" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null} Simpan & analisis ulang
      </Button>
    </form>
  );
}
