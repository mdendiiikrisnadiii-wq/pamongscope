"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Alert } from "@/components/ui/misc";
import { DOCUMENT_TYPE_LABEL, RELATION_TYPE_LABEL } from "@/lib/constants";
import { DOCUMENT_TYPES, RELATION_TYPES } from "@/lib/validation/sk";

import { updateDocumentMeta } from "../actions";

export interface MetaValues {
  title: string;
  decreeNumber: string;
  decreeDate: string;
  issuingAuthority: string;
  legalBasis: string;
  decreeSubject: string;
  periodLabel: string;
  notes: string;
  documentType: (typeof DOCUMENT_TYPES)[number];
  relatedDocumentId: string;
  relationType: string;
}

export interface MetaSuggestion {
  decree_number?: string;
  decree_date?: string;
  issuing_authority?: string;
  legal_basis?: string[];
  decree_subject?: string;
  period_label?: string;
  document_kind?: string;
  references_previous_decree?: string;
  meta_source_page?: number;
}

const SUGGESTION_FIELDS: { key: keyof MetaSuggestion; field: keyof MetaValues; label: string }[] = [
  { key: "decree_number", field: "decreeNumber", label: "Nomor SK" },
  { key: "decree_date", field: "decreeDate", label: "Tanggal SK" },
  { key: "issuing_authority", field: "issuingAuthority", label: "Penerbit SK" },
  { key: "legal_basis", field: "legalBasis", label: "Dasar hukum" },
  { key: "decree_subject", field: "decreeSubject", label: "Perihal" },
  { key: "period_label", field: "periodLabel", label: "Periode" },
];

function suggestionText(s: MetaSuggestion, key: keyof MetaSuggestion): string | null {
  const v = s[key];
  if (v == null) return null;
  if (Array.isArray(v)) return v.length ? v.join("\n") : null;
  return String(v);
}

export function DocumentMetaForm({
  documentId,
  initial,
  suggestion,
  documents,
  readOnly,
}: {
  documentId: string;
  initial: MetaValues;
  suggestion: MetaSuggestion | null;
  documents: { id: string; label: string }[];
  readOnly: boolean;
}) {
  const router = useRouter();
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const form = useForm<MetaValues>({ defaultValues: initial });
  const errors = form.formState.errors;

  const available = suggestion
    ? SUGGESTION_FIELDS.map((f) => ({ ...f, value: suggestionText(suggestion, f.key) })).filter((f) => f.value)
    : [];

  function applySuggestions() {
    if (!suggestion) return;
    let filled = 0;
    for (const f of available) {
      if (!form.getValues(f.field)) {
        form.setValue(f.field, f.value as never, { shouldDirty: true });
        filled++;
      }
    }
    toast.message(
      filled
        ? `${filled} kolom kosong diisi dari saran isi dokumen. Periksa lalu simpan.`
        : "Semua kolom sudah terisi; saran tidak menimpa isian Anda.",
    );
  }

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const res = await updateDocumentMeta({ documentId, ...values });
      if (!res.ok) {
        setServerError(res.error);
        Object.entries(res.fieldErrors ?? {}).forEach(([k, m]) => form.setError(k as keyof MetaValues, { message: m }));
        return;
      }
      toast.success(res.message ?? "Tersimpan.");
      form.reset(values);
      router.refresh();
    });
  });

  return (
    <section aria-labelledby="metadata" className="rounded-lg border border-line bg-white p-5 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="metadata" className="text-xl font-semibold">Metadata SK</h2>
          <p className="mt-1 text-sm text-ink-muted">Nomor dan tanggal SK wajib diisi sebelum data diterapkan; keduanya dicatat pada setiap riwayat akreditasi.</p>
        </div>
        {available.length > 0 && !readOnly ? (
          <Button type="button" variant="secondary" size="sm" onClick={applySuggestions}>
            <Sparkles aria-hidden="true" /> Isi kolom kosong dari saran
          </Button>
        ) : null}
      </div>

      {available.length > 0 ? (
        <details className="mt-4 rounded-md border border-gold-200 bg-gold-100/40 px-4 py-2 text-sm">
          <summary className="cursor-pointer font-medium text-navy-900">
            Saran dari isi dokumen{suggestion?.meta_source_page ? ` (hal. ${suggestion.meta_source_page})` : ""}
          </summary>
          <dl className="mt-2 grid gap-2 sm:grid-cols-[10rem_1fr]">
            {available.map((f) => (
              <React.Fragment key={f.key}>
                <dt className="text-ink-muted">{f.label}</dt>
                <dd className="whitespace-pre-line text-navy-900">{f.value}</dd>
              </React.Fragment>
            ))}
            {suggestion?.references_previous_decree ? (
              <>
                <dt className="text-ink-muted">Merujuk SK</dt>
                <dd className="text-navy-900">{suggestion.references_previous_decree}</dd>
              </>
            ) : null}
          </dl>
          <p className="mt-2 text-xs text-ink-muted">Saran tidak disimpan otomatis. Bandingkan dengan dokumen sebelum menyimpan.</p>
        </details>
      ) : null}

      {serverError ? <Alert tone="danger" title="Metadata belum tersimpan" className="mt-4">{serverError}</Alert> : null}

      <form onSubmit={onSubmit} noValidate className="mt-5 space-y-4">
        <fieldset disabled={readOnly || pending} className="space-y-4">
          <Field id="m-title" label="Judul dokumen" required error={errors.title?.message}>
            <Input {...form.register("title")} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="m-decreeNumber" label="Nomor SK" error={errors.decreeNumber?.message}>
              <Input {...form.register("decreeNumber")} />
            </Field>
            <Field id="m-decreeDate" label="Tanggal SK" error={errors.decreeDate?.message}>
              <Input type="date" {...form.register("decreeDate")} />
            </Field>
          </div>
          <Field id="m-issuingAuthority" label="Penerbit SK" error={errors.issuingAuthority?.message}>
            <Input {...form.register("issuingAuthority")} />
          </Field>
          <Field id="m-decreeSubject" label="Perihal (tentang)" error={errors.decreeSubject?.message}>
            <Textarea rows={2} {...form.register("decreeSubject")} />
          </Field>
          <Field id="m-legalBasis" label="Dasar hukum" description="Satu dasar hukum per baris." error={errors.legalBasis?.message}>
            <Textarea rows={4} {...form.register("legalBasis")} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="m-periodLabel" label="Periode akreditasi" error={errors.periodLabel?.message}>
              <Input {...form.register("periodLabel")} />
            </Field>
            <Field id="m-documentType" label="Jenis dokumen" error={errors.documentType?.message}>
              <NativeSelect {...form.register("documentType")}>
                {DOCUMENT_TYPES.map((t) => (
                  <option key={t} value={t}>{DOCUMENT_TYPE_LABEL[t]}</option>
                ))}
              </NativeSelect>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="m-relatedDocumentId" label="SK terkait" error={errors.relatedDocumentId?.message}>
              <NativeSelect {...form.register("relatedDocumentId")}>
                <option value="">Tidak ada</option>
                {documents.map((d) => (
                  <option key={d.id} value={d.id}>{d.label}</option>
                ))}
              </NativeSelect>
            </Field>
            <Field id="m-relationType" label="Jenis hubungan" error={errors.relationType?.message}>
              <NativeSelect {...form.register("relationType")}>
                <option value="">Tidak ada</option>
                {RELATION_TYPES.map((t) => (
                  <option key={t} value={t}>{RELATION_TYPE_LABEL[t]}</option>
                ))}
              </NativeSelect>
            </Field>
          </div>
          <Field id="m-notes" label="Catatan internal" error={errors.notes?.message}>
            <Textarea rows={2} {...form.register("notes")} />
          </Field>
        </fieldset>
        {!readOnly ? (
          <div className="flex justify-end">
            <Button type="submit" disabled={pending || !form.formState.isDirty}>
              {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
              Simpan metadata
            </Button>
          </div>
        ) : (
          <p className="text-xs text-ink-muted">Dokumen ini sudah diterbitkan atau diarsipkan; metadata hanya dapat dibaca.</p>
        )}
      </form>
    </section>
  );
}
