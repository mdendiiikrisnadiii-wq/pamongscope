import { z } from "zod";

import { isValidIssn, normalizeIssn } from "@/lib/issn";

const text = (max: number) => z.string().trim().max(max, { message: `Maksimal ${max} karakter.` });

const url = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v === "" || /^https?:\/\/[^\s]+\.[^\s]+/i.test(v), { message: "Gunakan URL lengkap yang diawali http:// atau https://." });

const issn = z
  .string()
  .trim()
  .transform((v) => (v === "" ? "" : (normalizeIssn(v) ?? v)))
  .refine((v) => v === "" || isValidIssn(v), { message: "ISSN tidak valid (format NNNN-NNNN dengan digit pemeriksa benar)." });

const optionalInt = (min: number, max: number, message: string) =>
  z
    .string()
    .trim()
    .refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) >= min && Number(v) <= max), { message });

export const INDEXING_VALUES = ["sinta", "scopus", "wos", "doaj", "garuda", "google_scholar", "crossref", "other"] as const;
export const LANGUAGE_VALUES = ["id", "en", "ar", "other"] as const;
export const ARTICLE_TYPE_VALUES = ["research", "review", "conceptual", "case_study", "policy_paper", "community_service"] as const;

export const journalFormSchema = z
  .object({
    id: z.string(),
    name: text(400).min(2, { message: "Nama jurnal wajib diisi." }),
    printIssn: issn,
    onlineIssn: issn,
    publisher: text(400),
    institution: text(400),
    description: text(4000),
    formerNames: text(2000),
    websiteUrl: url,
    submissionUrl: url,
    authorGuidelinesUrl: url,
    templateUrl: url,
    logoUrl: url,
    editorialEmail: z
      .string()
      .trim()
      .refine((v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), { message: "Email tidak valid." }),
    apcStatus: z.enum(["free", "paid", "unknown"]),
    apcAmount: z
      .string()
      .trim()
      .refine((v) => v === "" || (/^\d+(\.\d{1,2})?$/.test(v) && Number(v) >= 0), { message: "Nominal APC tidak valid." }),
    apcCurrency: z.string().trim().regex(/^[A-Z]{3}$/, { message: "Kode mata uang 3 huruf, mis. IDR." }),
    apcNotes: text(1000),
    publicationFrequency: text(200),
    issuesPerYear: optionalInt(1, 52, "Jumlah terbitan per tahun 1–52."),
    languages: z.array(z.enum(LANGUAGE_VALUES)),
    indexing: z.array(z.enum(INDEXING_VALUES)),
    articleTypes: z.array(z.enum(ARTICLE_TYPE_VALUES)),
    subjectAreas: text(2000),
    keywords: text(2000),
    firstPublishedYear: optionalInt(1800, 2200, "Tahun tidak valid."),
    metadataVerified: z.boolean(),
    focusScope: text(10000),
    scopeLanguage: z.string(),
    scopeSourceUrl: url,
    scopeVerified: z.boolean(),
    categoryIds: z.array(z.string()),
    primaryCategoryId: z.string(),
  })
  .superRefine((v, ctx) => {
    if (!v.printIssn && !v.onlineIssn) {
      ctx.addIssue({ code: "custom", path: ["printIssn"], message: "Isi minimal satu ISSN (cetak atau online)." });
    }
    if (v.printIssn && v.printIssn === v.onlineIssn) {
      ctx.addIssue({ code: "custom", path: ["onlineIssn"], message: "e-ISSN tidak boleh sama dengan p-ISSN." });
    }
    if (v.apcStatus === "free" && v.apcAmount && Number(v.apcAmount) > 0) {
      ctx.addIssue({ code: "custom", path: ["apcAmount"], message: "APC gratis tidak boleh memiliki nominal." });
    }
    if (v.focusScope && v.focusScope.length < 20) {
      ctx.addIssue({ code: "custom", path: ["focusScope"], message: "Focus & Scope minimal 20 karakter, atau kosongkan." });
    }
    if (v.scopeVerified && !v.focusScope) {
      ctx.addIssue({ code: "custom", path: ["scopeVerified"], message: "Tidak ada Focus & Scope untuk diverifikasi." });
    }
  });

export type JournalFormValues = z.infer<typeof journalFormSchema>;

export function splitList(value: string): string[] {
  return value
    .split(/[\n;,]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 50);
}

export const sourceSchema = z.object({
  journalId: z.uuid(),
  sourceType: z.enum(["official_website", "sinta", "garuda", "doaj", "scopus", "crossref", "issn_portal", "manual", "other"]),
  url,
  title: text(300),
  accessedAt: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), { message: "Format tanggal YYYY-MM-DD." }),
  notes: text(1000),
});

export type SourceInput = z.infer<typeof sourceSchema>;

export const SOURCE_TYPE_LABEL: Record<string, string> = {
  official_website: "Situs resmi jurnal",
  sinta: "SINTA",
  garuda: "Garuda",
  doaj: "DOAJ",
  scopus: "Scopus",
  crossref: "Crossref",
  issn_portal: "Portal ISSN",
  sk_document: "Dokumen SK",
  manual: "Input manual",
  other: "Lainnya",
};

export const categorySchema = z.object({
  id: z.string(),
  name: text(120).min(2, { message: "Nama kategori minimal 2 karakter." }),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, { message: "Slug hanya huruf kecil, angka, dan tanda hubung." }),
  description: text(1000),
  keywords: text(1000),
  sortOrder: z
    .string()
    .trim()
    .refine((v) => /^\d{1,4}$/.test(v), { message: "Urutan 0–9999." }),
  isActive: z.boolean(),
});

export type CategoryInput = z.infer<typeof categorySchema>;

export function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}
