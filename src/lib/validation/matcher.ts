import { z } from "zod";

export const INDEXING_PREFERENCES = ["any", "scopus", "non_scopus"] as const;
export const FREQUENCY_PREFERENCES = ["", "2", "3", "4", "6", "12"] as const;

export const preferencesSchema = z.object({
  targetRanks: z.array(z.number().int().min(1).max(6)).max(6),
  indexing: z.enum(INDEXING_PREFERENCES),
  maxApc: z
    .string()
    .trim()
    .refine((v) => v === "" || (/^\d{1,9}$/.test(v) && Number(v) >= 0), { message: "Isi nominal dalam rupiah tanpa titik, atau kosongkan." }),
  language: z.enum(["", "id", "en"]),
  categoryId: z.string(),
  minIssuesPerYear: z.enum(FREQUENCY_PREFERENCES),
});

export type MatcherPreferences = z.infer<typeof preferencesSchema>;

export const EMPTY_PREFERENCES: MatcherPreferences = {
  targetRanks: [],
  indexing: "any",
  maxApc: "",
  language: "",
  categoryId: "",
  minIssuesPerYear: "",
};

export const UPLOAD_PATH_RE = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(pdf|docx)$/;

export const matcherInputSchema = z
  .object({
    title: z.string().trim().min(5, { message: "Judul minimal 5 karakter." }).max(500, { message: "Judul maksimal 500 karakter." }),
    abstract: z.string().trim().max(10000, { message: "Abstrak maksimal 10.000 karakter." }),
    keywords: z.string().trim().max(1000, { message: "Kata kunci terlalu panjang." }),
    fieldOfStudy: z.string().trim().max(200),
    categoryId: z.string(),
    filePath: z.string().refine((v) => v === "" || UPLOAD_PATH_RE.test(v), { message: "Berkas tidak valid." }),
    fileName: z.string().max(255),
    preferences: preferencesSchema,
  })
  .superRefine((v, ctx) => {
    if (!v.abstract && !v.filePath) {
      ctx.addIssue({
        code: "custom",
        path: ["abstract"],
        message: "Isi abstrak atau unggah naskah. Analisis dari judul saja tidak cukup untuk rekomendasi yang dapat dipertanggungjawabkan.",
      });
    }
    if (v.abstract && v.abstract.split(/\s+/).filter(Boolean).length < 30 && !v.filePath) {
      ctx.addIssue({ code: "custom", path: ["abstract"], message: "Abstrak terlalu pendek (minimal sekitar 30 kata)." });
    }
  });

export type MatcherInput = z.infer<typeof matcherInputSchema>;

export function parseKeywords(raw: string): string[] {
  return [...new Set(raw.split(/[;,\n]+/).map((k) => k.trim()).filter((k) => k.length >= 2))].slice(0, 15);
}
