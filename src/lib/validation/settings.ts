import { z } from "zod";

/** Storage buckets enforce these hard ceilings (see migration 0700); settings may only go lower. */
export const BUCKET_LIMIT_MB = { sk: 50, article: 10 } as const;

const int = (min: number, max: number, label: string) =>
  z.coerce
    .number({ message: `${label} harus berupa angka.` })
    .int(`${label} harus bilangan bulat.`)
    .min(min, `${label} minimal ${min}.`)
    .max(max, `${label} maksimal ${max}.`);

export const appSettingsSchema = z.object({
  registrationMode: z.enum(["open", "approval"]),
  skMaxMb: int(1, BUCKET_LIMIT_MB.sk, "Batas SK"),
  articleMaxMb: int(1, BUCKET_LIMIT_MB.article, "Batas artikel"),
  analysisRetentionDays: int(30, 3650, "Masa simpan"),
  matcherCandidateLimit: int(5, 40, "Jumlah kandidat"),
  extractionPagesPerChunk: int(1, 5, "Halaman per langkah"),
});
export type AppSettingsInput = z.infer<typeof appSettingsSchema>;

export const aiSettingsSchema = z
  .object({
    scope: int(0, 100, "Bobot scope"),
    topic: int(0, 100, "Bobot topik"),
    methodology: int(0, 100, "Bobot metodologi"),
    keyword: int(0, 100, "Bobot kata kunci"),
    subject: int(0, 100, "Bobot bidang ilmu"),
    userPerHour: int(1, 500, "Batas pengguna"),
    adminPerHour: int(1, 5000, "Batas administrator"),
  })
  .refine((v) => v.scope + v.topic + v.methodology + v.keyword + v.subject === 100, {
    path: ["scope"],
    message: "Total bobot harus tepat 100.",
  })
  .refine((v) => v.scope > 0, { path: ["scope"], message: "Bobot scope tidak boleh 0: kesesuaian scope adalah dasar rekomendasi." });
export type AISettingsInput = z.infer<typeof aiSettingsSchema>;
