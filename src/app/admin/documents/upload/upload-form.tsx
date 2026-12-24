"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { FileCheck2, FileUp, Loader2, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Alert } from "@/components/ui/misc";
import { DOCUMENT_TYPE_LABEL, RELATION_TYPE_LABEL } from "@/lib/constants";
import { formatFileSize } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import { DOCUMENT_TYPES, RELATION_TYPES } from "@/lib/validation/sk";

import { discardUnregisteredUpload, registerSkDocument } from "../actions";

const formSchema = z
  .object({
    title: z.string().trim().min(3, { message: "Judul minimal 3 karakter." }).max(300),
    documentType: z.enum(DOCUMENT_TYPES),
    relatedDocumentId: z.string(),
    relationType: z.union([z.enum(RELATION_TYPES), z.literal("")]),
    notes: z.string().max(2000),
  })
  .superRefine((v, ctx) => {
    if (Boolean(v.relatedDocumentId) !== Boolean(v.relationType)) {
      ctx.addIssue({
        code: "custom",
        path: [v.relatedDocumentId ? "relationType" : "relatedDocumentId"],
        message: "Isi dokumen terkait dan jenis hubungannya bersamaan.",
      });
    }
  });
type FormValues = z.infer<typeof formSchema>;

type Stage = "idle" | "uploading" | "verifying";

export function UploadForm({ maxMb, documents }: { maxMb: number; documents: { id: string; label: string }[] }) {
  const router = useRouter();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [file, setFile] = React.useState<File | null>(null);
  const [fileError, setFileError] = React.useState<string | null>(null);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [stage, setStage] = React.useState<Stage>("idle");
  const [dragging, setDragging] = React.useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { title: "", documentType: "initial", relatedDocumentId: "", relationType: "", notes: "" },
  });
  const errors = form.formState.errors;
  const busy = stage !== "idle";

  function fileProblem(candidate: File): string | null {
    const isPdf = candidate.type === "application/pdf" || candidate.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) return "Hanya berkas PDF yang diterima.";
    if (candidate.size === 0) return "Berkas kosong.";
    if (candidate.size > maxMb * 1024 * 1024) return `Ukuran berkas melebihi batas ${maxMb} MB.`;
    return null;
  }

  function pick(candidate: File | undefined | null) {
    setFileError(null);
    if (!candidate) return;
    const problem = fileProblem(candidate);
    if (problem) return setFileError(problem);
    setFile(candidate);
    if (!form.getValues("title")) {
      form.setValue("title", candidate.name.replace(/\.pdf$/i, "").replace(/[_-]+/g, " ").slice(0, 300), { shouldValidate: true });
    }
  }

  // A file chosen before the page finished loading never reached onChange; the input still holds it.
  function handleFormSubmit(e: React.FormEvent<HTMLFormElement>) {
    const input = e.currentTarget.elements.namedItem("sk-file");
    const pending = !file && input instanceof HTMLInputElement ? (input.files?.[0] ?? null) : null;
    return form.handleSubmit((values) => submit(values, pending))(e);
  }

  async function submit(values: FormValues, pending: File | null) {
    setServerError(null);
    let chosen = file;
    if (pending) {
      const problem = fileProblem(pending);
      if (problem) return setFileError(problem);
      chosen = pending;
      setFile(pending);
    }
    if (!chosen) {
      setFileError("Pilih berkas PDF SK terlebih dahulu.");
      return;
    }
    const path = `sk/${new Date().getFullYear()}/${crypto.randomUUID()}.pdf`;
    setStage("uploading");
    const supabase = createClient();
    const { error: uploadError } = await supabase.storage
      .from("sk-documents")
      .upload(path, chosen, { contentType: "application/pdf", upsert: false });
    if (uploadError) {
      setStage("idle");
      setServerError(
        /exceeded|too large|size/i.test(uploadError.message)
          ? `Berkas melebihi batas ukuran penyimpanan (${maxMb} MB).`
          : "Unggah gagal. Pastikan Anda masih masuk sebagai administrator lalu coba lagi.",
      );
      return;
    }

    setStage("verifying");
    const result = await registerSkDocument({
      storagePath: path,
      fileName: chosen.name,
      title: values.title,
      documentType: values.documentType,
      relatedDocumentId: values.relatedDocumentId,
      relationType: values.relationType,
      notes: values.notes,
    });
    if (!result.ok) {
      setStage("idle");
      setServerError(result.error);
      Object.entries(result.fieldErrors ?? {}).forEach(([k, m]) => {
        if (k in values) form.setError(k as keyof FormValues, { message: m });
      });
      // The server removes unregistered files itself; this is a best-effort fallback.
      void discardUnregisteredUpload(path);
      return;
    }
    toast.success(result.message ?? "Dokumen diunggah.");
    router.push(`/admin/documents/${result.data?.id}?baru=1`);
  }

  return (
    <form onSubmit={handleFormSubmit} noValidate className="space-y-6">
      {serverError ? <Alert tone="danger" title="Dokumen belum tersimpan">{serverError}</Alert> : null}

      <div>
        <p id="file-label" className="mb-1.5 text-sm font-medium text-navy-900">
          Berkas PDF SK <span className="text-danger-700" aria-hidden="true">*</span>
        </p>
        {file ? (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-line bg-white p-4">
            <div className="flex min-w-0 items-center gap-3">
              <FileCheck2 className="size-6 shrink-0 text-success-700" aria-hidden="true" />
              <div className="min-w-0">
                <p className="truncate font-medium text-navy-900">{file.name}</p>
                <p className="text-xs text-ink-muted">{formatFileSize(file.size)} · PDF</p>
              </div>
            </div>
            <Button type="button" variant="ghost" size="icon" aria-label="Ganti berkas" disabled={busy} onClick={() => setFile(null)}>
              <X aria-hidden="true" />
            </Button>
          </div>
        ) : (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              pick(e.dataTransfer.files?.[0]);
            }}
            className={`flex flex-col items-start gap-3 rounded-lg border-2 border-dashed p-6 transition-colors duration-150 sm:items-center sm:text-center ${
              dragging ? "border-navy-700 bg-navy-50" : "border-line-strong bg-white"
            }`}
          >
            <FileUp className="size-8 text-navy-700" aria-hidden="true" />
            <div>
              <p className="font-medium text-navy-900">Seret PDF ke sini, atau pilih dari perangkat</p>
              <p className="text-xs text-ink-muted">PDF digital maupun hasil pindai, maksimal {maxMb} MB. Semua halaman akan diproses.</p>
            </div>
            <Button type="button" variant="secondary" onClick={() => inputRef.current?.click()}>
              Pilih berkas
            </Button>
          </div>
        )}
        <input
          ref={inputRef}
          name="sk-file"
          type="file"
          accept="application/pdf,.pdf"
          className="sr-only"
          aria-labelledby="file-label"
          aria-describedby={fileError ? "file-error" : undefined}
          onChange={(e) => {
            pick(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        {fileError ? (
          <p id="file-error" role="alert" className="mt-1.5 text-xs font-medium text-danger-700">! {fileError}</p>
        ) : null}
      </div>

      <Field id="title" label="Judul dokumen" required error={errors.title?.message} description="Contoh: SK Akreditasi Jurnal Ilmiah Periode I Tahun 2025.">
        <Input {...form.register("title")} disabled={busy} />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="documentType" label="Jenis dokumen" required error={errors.documentType?.message}>
          <NativeSelect {...form.register("documentType")} disabled={busy}>
            {DOCUMENT_TYPES.map((t) => (
              <option key={t} value={t}>{DOCUMENT_TYPE_LABEL[t]}</option>
            ))}
          </NativeSelect>
        </Field>
        <Field id="relationType" label="Hubungan dengan SK sebelumnya" error={errors.relationType?.message}>
          <NativeSelect {...form.register("relationType")} disabled={busy}>
            <option value="">Tidak ada</option>
            {RELATION_TYPES.map((t) => (
              <option key={t} value={t}>{RELATION_TYPE_LABEL[t]}</option>
            ))}
          </NativeSelect>
        </Field>
      </div>

      <Field
        id="relatedDocumentId"
        label="SK terkait"
        error={errors.relatedDocumentId?.message}
        description="Isi bila dokumen ini mengubah, menggantikan, meralat, atau melengkapi SK yang sudah diunggah."
      >
        <NativeSelect {...form.register("relatedDocumentId")} disabled={busy || documents.length === 0}>
          <option value="">{documents.length ? "Pilih dokumen" : "Belum ada dokumen lain"}</option>
          {documents.map((d) => (
            <option key={d.id} value={d.id}>{d.label}</option>
          ))}
        </NativeSelect>
      </Field>

      <Field id="notes" label="Catatan internal" error={errors.notes?.message}>
        <Textarea {...form.register("notes")} disabled={busy} rows={3} />
      </Field>

      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-5">
        <Button type="submit" disabled={busy}>
          {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <FileUp aria-hidden="true" />}
          {stage === "uploading" ? "Mengunggah berkas…" : stage === "verifying" ? "Memverifikasi berkas…" : "Unggah dokumen"}
        </Button>
        <p className="text-xs text-ink-muted" aria-live="polite">
          {stage === "verifying" ? "Server memeriksa format PDF, jumlah halaman, dan duplikasi berkas." : ""}
        </p>
      </div>
    </form>
  );
}
