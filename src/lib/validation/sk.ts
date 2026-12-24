import { z } from "zod";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { message: `Maksimal ${max} karakter.` })
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional();

const optionalDate = z
  .string()
  .trim()
  .refine((v) => v === "" || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))), {
    message: "Format tanggal YYYY-MM-DD.",
  })
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional();

export const DOCUMENT_TYPES = ["initial", "update", "correction", "revocation", "supporting"] as const;
export const RELATION_TYPES = ["amends", "supersedes", "corrects", "supplements"] as const;

const relationFields = {
  documentType: z.enum(DOCUMENT_TYPES, { message: "Pilih jenis dokumen." }),
  relatedDocumentId: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v))
    .pipe(z.uuid({ message: "Dokumen terkait tidak valid." }).nullable())
    .nullable()
    .optional(),
  relationType: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v))
    .pipe(z.enum(RELATION_TYPES).nullable())
    .nullable()
    .optional(),
};

function relationRefine(v: { relatedDocumentId?: string | null; relationType?: string | null }, ctx: z.RefinementCtx) {
  if (Boolean(v.relatedDocumentId) !== Boolean(v.relationType)) {
    ctx.addIssue({
      code: "custom",
      path: [v.relatedDocumentId ? "relationType" : "relatedDocumentId"],
      message: "Dokumen terkait dan jenis hubungannya harus diisi bersamaan.",
    });
  }
}

export const registerDocumentSchema = z
  .object({
    storagePath: z
      .string()
      .regex(/^sk\/\d{4}\/[0-9a-f-]{36}\.pdf$/, { message: "Lokasi berkas tidak valid." }),
    fileName: z.string().trim().min(1).max(255),
    title: z.string().trim().min(3, { message: "Judul minimal 3 karakter." }).max(300),
    notes: optionalText(2000),
    ...relationFields,
  })
  .superRefine(relationRefine);

export type RegisterDocumentInput = z.input<typeof registerDocumentSchema>;

export const documentMetaSchema = z
  .object({
    documentId: z.uuid(),
    title: z.string().trim().min(3, { message: "Judul minimal 3 karakter." }).max(300),
    decreeNumber: optionalText(200),
    decreeDate: optionalDate,
    issuingAuthority: optionalText(300),
    legalBasis: optionalText(4000),
    decreeSubject: optionalText(600),
    periodLabel: optionalText(200),
    notes: optionalText(2000),
    ...relationFields,
  })
  .superRefine(relationRefine);

export type DocumentMetaInput = z.input<typeof documentMetaSchema>;

const yearField = z
  .union([z.number(), z.string()])
  .transform((v) => (v === "" || v == null ? null : Number(v)))
  .refine((v) => v === null || (Number.isInteger(v) && v >= 1990 && v <= 2100), { message: "Tahun 1990–2100." })
  .nullable()
  .optional();

export const recordEditSchema = z.object({
  recordId: z.uuid(),
  journalName: z.string().trim().min(4, { message: "Nama jurnal minimal 4 karakter." }).max(500),
  printIssn: optionalText(20),
  onlineIssn: optionalText(20),
  publisher: optionalText(500),
  rank: z
    .union([z.number(), z.string()])
    .transform((v) => (v === "" || v == null ? null : Number(v)))
    .refine((v) => v === null || (Number.isInteger(v) && v >= 1 && v <= 6), { message: "Peringkat 1–6." })
    .nullable(),
  volume: optionalText(40),
  issue: optionalText(40),
  startYear: yearField,
  endVolume: optionalText(40),
  endIssue: optionalText(40),
  endYear: yearField,
  effectiveStart: optionalDate,
  effectiveEnd: optionalDate,
  accreditationNote: optionalText(1000),
  sourcePage: z
    .union([z.number(), z.string()])
    .transform((v) => (v === "" || v == null ? null : Number(v)))
    .refine((v) => v === null || (Number.isInteger(v) && v >= 1), { message: "Halaman tidak valid." })
    .nullable()
    .optional(),
  nameResolution: z.enum(["keep_existing", "use_document"]),
  supersedePrevious: z.boolean(),
  approve: z.boolean(),
});

export type RecordEditInput = z.input<typeof recordEditSchema>;

export const reviewDecisionSchema = z.object({
  documentId: z.uuid(),
  recordIds: z.array(z.uuid()).min(1, { message: "Pilih minimal satu baris." }).max(200, { message: "Maksimal 200 baris per tindakan; gunakan Setujui semua yang valid untuk jumlah besar." }),
  decision: z.enum(["approved", "rejected", "needs_correction", "pending"]),
  note: optionalText(1000),
});
