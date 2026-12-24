"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";

import { saveJournal } from "@/app/admin/journals/actions";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Checkbox, Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Alert } from "@/components/ui/misc";
import { ARTICLE_TYPE_OPTIONS, INDEXING_OPTIONS, LANGUAGE_OPTIONS } from "@/lib/constants";
import { type JournalFormValues, journalFormSchema } from "@/lib/validation/journal";

export const EMPTY_JOURNAL: JournalFormValues = {
  id: "",
  name: "",
  printIssn: "",
  onlineIssn: "",
  publisher: "",
  institution: "",
  description: "",
  formerNames: "",
  websiteUrl: "",
  submissionUrl: "",
  authorGuidelinesUrl: "",
  templateUrl: "",
  logoUrl: "",
  editorialEmail: "",
  apcStatus: "unknown",
  apcAmount: "",
  apcCurrency: "IDR",
  apcNotes: "",
  publicationFrequency: "",
  issuesPerYear: "",
  languages: [],
  indexing: [],
  articleTypes: [],
  subjectAreas: "",
  keywords: "",
  firstPublishedYear: "",
  metadataVerified: false,
  focusScope: "",
  scopeLanguage: "",
  scopeSourceUrl: "",
  scopeVerified: false,
  categoryIds: [],
  primaryCategoryId: "",
};

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <fieldset className="rounded-lg border border-line bg-white p-5 shadow-card">
      <legend className="sr-only">{title}</legend>
      <h2 className="text-lg font-semibold" aria-hidden="true">{title}</h2>
      {description ? <p className="mt-1 text-sm text-ink-muted">{description}</p> : null}
      <div className="mt-4 space-y-4">{children}</div>
    </fieldset>
  );
}

export function JournalForm({
  initial,
  categories,
}: {
  initial: JournalFormValues;
  categories: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const form = useForm<JournalFormValues>({ resolver: zodResolver(journalFormSchema), defaultValues: initial });
  const errors = form.formState.errors;
  const apcStatus = useWatch({ control: form.control, name: "apcStatus" });
  const selectedCategories = useWatch({ control: form.control, name: "categoryIds" });
  const languages = useWatch({ control: form.control, name: "languages" });
  const indexing = useWatch({ control: form.control, name: "indexing" });
  const articleTypes = useWatch({ control: form.control, name: "articleTypes" });
  const isNew = !initial.id;

  const onSubmit = form.handleSubmit(
    (values) => {
      setServerError(null);
      startTransition(async () => {
        const res = await saveJournal(values);
        if (!res.ok) {
          setServerError(res.error);
          Object.entries(res.fieldErrors ?? {}).forEach(([k, m]) => form.setError(k as keyof JournalFormValues, { message: m }));
          return;
        }
        toast.success(res.message ?? "Tersimpan.");
        if (isNew) router.push(`/admin/journals/${res.data?.id}`);
        else {
          form.reset(values);
          router.refresh();
        }
      });
    },
    () => setServerError("Beberapa isian belum valid. Periksa kolom yang ditandai."),
  );

  const toggleArray = (name: "languages" | "indexing" | "articleTypes" | "categoryIds", value: string, on: boolean) => {
    const current = form.getValues(name) as string[];
    const next = on ? [...new Set([...current, value])] : current.filter((v) => v !== value);
    form.setValue(name, next as never, { shouldDirty: true });
    if (name === "categoryIds" && !on && form.getValues("primaryCategoryId") === value) {
      form.setValue("primaryCategoryId", "", { shouldDirty: true });
    }
  };

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      {serverError ? <Alert tone="danger" title="Belum tersimpan">{serverError}</Alert> : null}

      <Section title="Identitas jurnal" description="Jurnal dicocokkan berdasarkan ISSN, bukan nama. Minimal satu ISSN wajib diisi.">
        <Field id="j-name" label="Nama jurnal" required error={errors.name?.message}>
          <Input {...form.register("name")} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="j-printIssn" label="p-ISSN (cetak)" error={errors.printIssn?.message}>
            <Input inputMode="numeric" placeholder="NNNN-NNNN" {...form.register("printIssn")} />
          </Field>
          <Field id="j-onlineIssn" label="e-ISSN (online)" error={errors.onlineIssn?.message}>
            <Input inputMode="numeric" placeholder="NNNN-NNNN" {...form.register("onlineIssn")} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="j-publisher" label="Penerbit" error={errors.publisher?.message}>
            <Input {...form.register("publisher")} />
          </Field>
          <Field id="j-institution" label="Institusi pengelola" error={errors.institution?.message}>
            <Input {...form.register("institution")} />
          </Field>
        </div>
        <Field id="j-description" label="Deskripsi singkat" error={errors.description?.message}>
          <Textarea rows={3} {...form.register("description")} />
        </Field>
        <Field id="j-formerNames" label="Nama sebelumnya" description="Satu nama per baris. Diisi otomatis saat perubahan nama disetujui dari SK." error={errors.formerNames?.message}>
          <Textarea rows={2} {...form.register("formerNames")} />
        </Field>
      </Section>

      <Section title="Focus & Scope" description="Tanpa Focus & Scope, AI Journal Matcher tidak memberi skor kesesuaian penuh untuk jurnal ini. Perubahan teks membuat versi baru; versi lama tetap tersimpan.">
        <Field id="j-focusScope" label="Focus & Scope" error={errors.focusScope?.message} description="Salin dari situs resmi jurnal.">
          <Textarea rows={6} {...form.register("focusScope")} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
          <Field id="j-scopeLanguage" label="Bahasa teks scope">
            <NativeSelect {...form.register("scopeLanguage")}>
              <option value="">Tidak ditentukan</option>
              {LANGUAGE_OPTIONS.map((l) => (
                <option key={l.value} value={l.value}>{l.label}</option>
              ))}
            </NativeSelect>
          </Field>
          <Field id="j-scopeSourceUrl" label="URL sumber scope" error={errors.scopeSourceUrl?.message}>
            <Input type="url" placeholder="https://" {...form.register("scopeSourceUrl")} />
          </Field>
        </div>
        <label className="flex items-start gap-2 text-sm">
          <Checkbox {...form.register("scopeVerified")} className="mt-0.5" />
          <span>Saya sudah mencocokkan teks ini dengan situs resmi jurnal (terverifikasi).</span>
        </label>
        {errors.scopeVerified ? <p role="alert" className="text-xs font-medium text-danger-700">! {errors.scopeVerified.message}</p> : null}
      </Section>

      <Section title="Tautan & kontak">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="j-websiteUrl" label="Website resmi" error={errors.websiteUrl?.message}><Input type="url" placeholder="https://" {...form.register("websiteUrl")} /></Field>
          <Field id="j-submissionUrl" label="Submission URL" error={errors.submissionUrl?.message}><Input type="url" placeholder="https://" {...form.register("submissionUrl")} /></Field>
          <Field id="j-authorGuidelinesUrl" label="Author Guidelines" error={errors.authorGuidelinesUrl?.message}><Input type="url" placeholder="https://" {...form.register("authorGuidelinesUrl")} /></Field>
          <Field id="j-templateUrl" label="Template artikel" error={errors.templateUrl?.message}><Input type="url" placeholder="https://" {...form.register("templateUrl")} /></Field>
          <Field id="j-logoUrl" label="URL logo" error={errors.logoUrl?.message}><Input type="url" placeholder="https://" {...form.register("logoUrl")} /></Field>
          <Field id="j-editorialEmail" label="Email redaksi" error={errors.editorialEmail?.message}><Input type="email" {...form.register("editorialEmail")} /></Field>
        </div>
      </Section>

      <Section title="Biaya & penerbitan">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field id="j-apcStatus" label="Status APC">
            <NativeSelect {...form.register("apcStatus")}>
              <option value="unknown">Belum diketahui</option>
              <option value="free">Gratis</option>
              <option value="paid">Berbayar</option>
            </NativeSelect>
          </Field>
          <Field id="j-apcAmount" label="Nominal APC" error={errors.apcAmount?.message}>
            <Input inputMode="decimal" disabled={apcStatus !== "paid"} {...form.register("apcAmount")} />
          </Field>
          <Field id="j-apcCurrency" label="Mata uang" error={errors.apcCurrency?.message}>
            <Input maxLength={3} disabled={apcStatus !== "paid"} {...form.register("apcCurrency")} />
          </Field>
        </div>
        <Field id="j-apcNotes" label="Catatan biaya" error={errors.apcNotes?.message}>
          <Input {...form.register("apcNotes")} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field id="j-publicationFrequency" label="Frekuensi terbit" description="Mis. Juni dan Desember." error={errors.publicationFrequency?.message}>
            <Input {...form.register("publicationFrequency")} />
          </Field>
          <Field id="j-issuesPerYear" label="Terbitan per tahun" error={errors.issuesPerYear?.message}>
            <Input inputMode="numeric" {...form.register("issuesPerYear")} />
          </Field>
          <Field id="j-firstPublishedYear" label="Tahun terbit pertama" error={errors.firstPublishedYear?.message}>
            <Input inputMode="numeric" {...form.register("firstPublishedYear")} />
          </Field>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <fieldset>
            <legend className="text-sm font-medium text-navy-900">Bahasa publikasi</legend>
            <div className="mt-2 space-y-1.5">
              {LANGUAGE_OPTIONS.map((o) => (
                <label key={o.value} className="flex items-center gap-2 text-sm">
                  <Checkbox checked={languages.includes(o.value)} onChange={(e) => toggleArray("languages", o.value, e.target.checked)} />
                  {o.label}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="text-sm font-medium text-navy-900">Indeksasi</legend>
            <div className="mt-2 space-y-1.5">
              {INDEXING_OPTIONS.map((o) => (
                <label key={o.value} className="flex items-center gap-2 text-sm">
                  <Checkbox checked={indexing.includes(o.value)} onChange={(e) => toggleArray("indexing", o.value, e.target.checked)} />
                  {o.label}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="text-sm font-medium text-navy-900">Jenis artikel yang diterima</legend>
            <div className="mt-2 space-y-1.5">
              {ARTICLE_TYPE_OPTIONS.map((o) => (
                <label key={o.value} className="flex items-center gap-2 text-sm">
                  <Checkbox checked={articleTypes.includes(o.value)} onChange={(e) => toggleArray("articleTypes", o.value, e.target.checked)} />
                  {o.label}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </Section>

      <Section title="Bidang ilmu & kata kunci">
        <fieldset>
          <legend className="text-sm font-medium text-navy-900">Kategori</legend>
          <div className="mt-2 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((c) => (
              <label key={c.id} className="flex items-center gap-2 text-sm">
                <Checkbox checked={selectedCategories.includes(c.id)} onChange={(e) => toggleArray("categoryIds", c.id, e.target.checked)} />
                {c.name}
              </label>
            ))}
          </div>
        </fieldset>
        <Field id="j-primaryCategoryId" label="Kategori utama">
          <NativeSelect {...form.register("primaryCategoryId")}>
            <option value="">Tidak ditentukan</option>
            {categories
              .filter((c) => selectedCategories.includes(c.id))
              .map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
          </NativeSelect>
        </Field>
        <Field id="j-subjectAreas" label="Subject areas" description="Pisahkan dengan koma atau baris baru." error={errors.subjectAreas?.message}>
          <Textarea rows={2} {...form.register("subjectAreas")} />
        </Field>
        <Field id="j-keywords" label="Kata kunci" description="Pisahkan dengan koma atau baris baru." error={errors.keywords?.message}>
          <Textarea rows={2} {...form.register("keywords")} />
        </Field>
        <label className="flex items-start gap-2 text-sm">
          <Checkbox {...form.register("metadataVerified")} className="mt-0.5" />
          <span>Metadata (tautan, biaya, bahasa, indeksasi) sudah diperiksa dengan sumber resmi.</span>
        </label>
      </Section>

      <div className="sticky bottom-0 -mx-4 flex justify-end gap-2 border-t border-line bg-paper/95 px-4 py-3 sm:mx-0 sm:rounded-lg sm:border">
        <Button type="submit" disabled={pending || (!isNew && !form.formState.isDirty)}>
          {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Save aria-hidden="true" />}
          {isNew ? "Tambah jurnal" : "Simpan perubahan"}
        </Button>
      </div>
    </form>
  );
}
