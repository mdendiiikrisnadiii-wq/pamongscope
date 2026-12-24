"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { FileText, Loader2, ScanSearch, Upload, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Checkbox, Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Alert } from "@/components/ui/misc";
import { formatFileSize } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { EMPTY_PREFERENCES, type MatcherInput, type MatcherPreferences, matcherInputSchema } from "@/lib/validation/matcher";

import { createAnalysis, discardArticleUpload } from "./actions";

const ACCEPT = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
} as const;

export function MatcherForm({
  userId,
  categories,
  maxMb,
}: {
  userId: string;
  categories: { id: string; name: string }[];
  maxMb: number;
}) {
  const router = useRouter();
  const [title, setTitle] = React.useState("");
  const [abstract, setAbstract] = React.useState("");
  const [keywords, setKeywords] = React.useState("");
  const [fieldOfStudy, setFieldOfStudy] = React.useState("");
  const [categoryId, setCategoryId] = React.useState("");
  const [restrictField, setRestrictField] = React.useState(false);
  const [prefs, setPrefs] = React.useState<MatcherPreferences>(EMPTY_PREFERENCES);
  const [file, setFile] = React.useState<File | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [phase, setPhase] = React.useState<"idle" | "uploading" | "reading">("idle");
  const fileInput = React.useRef<HTMLInputElement>(null);
  const words = abstract.trim() ? abstract.trim().split(/\s+/).length : 0;
  const busy = phase !== "idle";

  function pickFile(f: File | null | undefined) {
    setErrors((e) => ({ ...e, file: "" }));
    if (!f) return;
    const kind = ACCEPT[f.type as keyof typeof ACCEPT] ?? (/\.docx$/i.test(f.name) ? "docx" : /\.pdf$/i.test(f.name) ? "pdf" : null);
    if (!kind) {
      setErrors((e) => ({ ...e, file: "Hanya PDF atau DOCX." }));
      return;
    }
    if (f.size > maxMb * 1024 * 1024) {
      setErrors((e) => ({ ...e, file: `Ukuran maksimal ${maxMb} MB.` }));
      return;
    }
    setFile(f);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const preferences: MatcherPreferences = { ...prefs, categoryId: restrictField ? categoryId : "" };
    const draft: MatcherInput = {
      title,
      abstract,
      keywords,
      fieldOfStudy,
      categoryId,
      filePath: file ? `${userId}/00000000-0000-0000-0000-000000000000.pdf` : "",
      fileName: file?.name ?? "",
      preferences,
    };
    const check = matcherInputSchema.safeParse(draft);
    if (!check.success) {
      const errs: Record<string, string> = {};
      for (const issue of check.error.issues) errs[String(issue.path[0] ?? "form")] ??= issue.message;
      if (errs.preferences) errs.maxApc = errs.preferences;
      setErrors(errs);
      setFormError("Beberapa isian belum valid.");
      return;
    }
    setErrors({});

    let path = "";
    if (file) {
      setPhase("uploading");
      const ext = /\.docx$/i.test(file.name) ? "docx" : "pdf";
      path = `${userId}/${crypto.randomUUID()}.${ext}`;
      const { error } = await createClient().storage.from("article-uploads").upload(path, file, {
        contentType: ext === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        upsert: false,
      });
      if (error) {
        setPhase("idle");
        setErrors({ file: "Unggah gagal. Periksa koneksi lalu coba lagi." });
        return;
      }
    }
    setPhase("reading");
    const res = await createAnalysis({ ...draft, filePath: path });
    if (!res.ok) {
      if (path) await discardArticleUpload(path).catch(() => undefined);
      setPhase("idle");
      setFormError(res.error);
      setErrors(res.fieldErrors ?? {});
      return;
    }
    router.push(`/app/matcher/${res.data!.id}`);
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-6">
        {formError ? <Alert tone="danger" title="Belum dapat dianalisis">{formError}</Alert> : null}

        <section aria-labelledby="art-h" className="space-y-5 rounded-lg border border-line bg-white p-6 shadow-card">
          <h2 id="art-h" className="text-lg font-semibold">Artikel Anda</h2>
          <Field id="m-title" label="Judul penelitian" required error={errors.title}>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={500} autoComplete="off" />
          </Field>
          <Field
            id="m-abstract"
            label="Abstrak"
            required={!file}
            error={errors.abstract}
            description={`${words} kata. Abstrak yang menyebut topik, tujuan, metode dan temuan menghasilkan rekomendasi paling akurat.`}
          >
            <Textarea rows={9} value={abstract} onChange={(e) => setAbstract(e.target.value)} maxLength={10000} />
          </Field>
          <Field id="m-keywords" label="Kata kunci" description="Pisahkan dengan koma, maksimal 15." error={errors.keywords}>
            <Input value={keywords} onChange={(e) => setKeywords(e.target.value)} placeholder="tata kelola, pelayanan publik, e-government" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="m-category" label="Bidang ilmu" error={errors.categoryId}>
              <NativeSelect value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">Biarkan AI menentukan</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </NativeSelect>
            </Field>
            <Field id="m-field" label="Subbidang (opsional)" error={errors.fieldOfStudy}>
              <Input value={fieldOfStudy} onChange={(e) => setFieldOfStudy(e.target.value)} placeholder="mis. Kebijakan desentralisasi fiskal" maxLength={200} />
            </Field>
          </div>

          <div>
            <p id="file-label" className="text-sm font-medium text-navy-900">Naskah lengkap (opsional)</p>
            <p className="mt-0.5 text-xs text-ink-muted">PDF atau DOCX, maksimal {maxMb} MB. Berkas dihapus dari server setelah teksnya dibaca; teks hanya dapat diakses oleh Anda.</p>
            {file ? (
              <div className="mt-2 flex items-center gap-3 rounded-md border border-line bg-paper p-3 text-sm">
                <FileText className="size-5 text-navy-700" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate">{file.name}</span>
                <span className="text-xs text-ink-muted">{formatFileSize(file.size)}</span>
                <Button type="button" variant="ghost" size="icon" aria-label="Hapus berkas" onClick={() => setFile(null)} disabled={busy}>
                  <X aria-hidden="true" />
                </Button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  pickFile(e.dataTransfer.files?.[0]);
                }}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-md border border-dashed border-line-strong bg-paper px-4 py-5 text-sm text-navy-700 transition-colors duration-150 hover:border-navy-700"
              >
                <Upload className="size-4" aria-hidden="true" /> Pilih atau seret berkas ke sini
              </button>
            )}
            <input
              ref={fileInput}
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="sr-only"
              aria-labelledby="file-label"
              onChange={(e) => {
                pickFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            {errors.file ? <p role="alert" className="mt-1 text-xs font-medium text-danger-700">! {errors.file}</p> : null}
          </div>
        </section>
      </div>

      <aside className="space-y-6">
        <section aria-labelledby="pref-h" className="space-y-5 rounded-lg border border-line bg-white p-5 shadow-card">
          <div>
            <h2 id="pref-h" className="text-lg font-semibold">Preferensi publikasi</h2>
            <p className="mt-1 text-xs text-ink-muted">Preferensi menyaring daftar hasil. Preferensi tidak mengubah skor kesesuaian ilmiah.</p>
          </div>
          <fieldset>
            <legend className="text-sm font-medium text-navy-900">Target peringkat SINTA</legend>
            <div className="mt-2 grid grid-cols-3 gap-1.5">
              {[1, 2, 3, 4, 5, 6].map((r) => (
                <label
                  key={r}
                  className={cn(
                    "flex cursor-pointer items-center justify-center gap-1.5 rounded-md border px-2 py-1.5 text-sm transition-colors duration-150",
                    prefs.targetRanks.includes(r) ? "border-navy-900 bg-navy-900 text-white" : "border-line-strong hover:border-navy-700",
                  )}
                >
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={prefs.targetRanks.includes(r)}
                    onChange={(e) =>
                      setPrefs((p) => ({
                        ...p,
                        targetRanks: e.target.checked ? [...p.targetRanks, r].sort() : p.targetRanks.filter((x) => x !== r),
                      }))
                    }
                  />
                  S{r}
                </label>
              ))}
            </div>
            <p className="mt-1 text-xs text-ink-muted">Kosongkan untuk semua peringkat.</p>
          </fieldset>
          <fieldset>
            <legend className="text-sm font-medium text-navy-900">Indeksasi</legend>
            <div className="mt-2 space-y-1.5 text-sm">
              {[
                { v: "any", l: "Semua" },
                { v: "scopus", l: "Terindeks Scopus" },
                { v: "non_scopus", l: "Non-Scopus" },
              ].map((o) => (
                <label key={o.v} className="flex cursor-pointer items-center gap-2">
                  <input
                    type="radio"
                    name="indexing"
                    value={o.v}
                    checked={prefs.indexing === o.v}
                    onChange={() => setPrefs((p) => ({ ...p, indexing: o.v as MatcherPreferences["indexing"] }))}
                    className="accent-navy-900"
                  />
                  {o.l}
                </label>
              ))}
            </div>
          </fieldset>
          <Field id="m-apc" label="Batas APC (Rp)" description="Kosongkan bila tidak dibatasi. 0 = hanya Free APC." error={errors.maxApc}>
            <Input inputMode="numeric" value={prefs.maxApc} onChange={(e) => setPrefs((p) => ({ ...p, maxApc: e.target.value.replace(/[^\d]/g, "") }))} />
          </Field>
          <Field id="m-lang" label="Bahasa publikasi">
            <NativeSelect value={prefs.language} onChange={(e) => setPrefs((p) => ({ ...p, language: e.target.value as MatcherPreferences["language"] }))}>
              <option value="">Semua bahasa</option>
              <option value="id">Bahasa Indonesia</option>
              <option value="en">English</option>
            </NativeSelect>
          </Field>
          <Field id="m-freq" label="Frekuensi terbit minimal">
            <NativeSelect
              value={prefs.minIssuesPerYear}
              onChange={(e) => setPrefs((p) => ({ ...p, minIssuesPerYear: e.target.value as MatcherPreferences["minIssuesPerYear"] }))}
            >
              <option value="">Tidak dibatasi</option>
              <option value="2">2× per tahun</option>
              <option value="3">3× per tahun</option>
              <option value="4">4× per tahun</option>
              <option value="6">6× per tahun</option>
              <option value="12">12× per tahun</option>
            </NativeSelect>
          </Field>
          <label className={cn("flex items-start gap-2 text-sm", !categoryId && "opacity-60")}>
            <Checkbox checked={restrictField && Boolean(categoryId)} disabled={!categoryId} onChange={(e) => setRestrictField(e.target.checked)} className="mt-0.5" />
            <span>Hanya tampilkan jurnal dalam bidang ilmu yang dipilih</span>
          </label>
        </section>

        <div className="space-y-3 xl:sticky xl:top-6">
          <Button type="submit" size="lg" className="w-full" disabled={busy}>
            {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <ScanSearch aria-hidden="true" />}
            {phase === "uploading" ? "Mengunggah naskah…" : phase === "reading" ? "Membaca naskah…" : "Analisis & cari jurnal"}
          </Button>
          <p className="text-xs text-ink-muted">
            Rekomendasi hanya berasal dari database internal PAMONGSCOPE. Skor menunjukkan kesesuaian, bukan peluang diterima.
          </p>
        </div>
      </aside>
    </form>
  );
}
