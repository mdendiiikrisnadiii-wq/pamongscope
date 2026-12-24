import { z } from "zod";

const password = z
  .string()
  .min(8, "Kata sandi minimal 8 karakter.")
  .max(72, "Kata sandi maksimal 72 karakter.")
  .regex(/[A-Za-z]/, "Kata sandi harus mengandung huruf.")
  .regex(/[0-9]/, "Kata sandi harus mengandung angka.");

export const loginSchema = z.object({
  email: z.email("Format email tidak valid.").trim().toLowerCase(),
  password: z.string().min(1, "Kata sandi wajib diisi."),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(3, "Nama lengkap minimal 3 karakter.").max(200),
    email: z.email("Format email tidak valid.").trim().toLowerCase(),
    userType: z.enum(["dosen", "praja", "lainnya"], { message: "Pilih jenis pengguna." }),
    institution: z.string().trim().max(200).optional().or(z.literal("")),
    password,
    confirmPassword: z.string(),
    consent: z.literal(true, { message: "Anda perlu menyetujui ketentuan penggunaan data." }),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Konfirmasi kata sandi tidak sama.",
  });
export type RegisterInput = z.infer<typeof registerSchema>;

export const forgotPasswordSchema = z.object({
  email: z.email("Format email tidak valid.").trim().toLowerCase(),
});

export const newPasswordSchema = z
  .object({ password, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Konfirmasi kata sandi tidak sama.",
  });

export const profileSchema = z.object({
  fullName: z.string().trim().min(3, "Nama lengkap minimal 3 karakter.").max(200),
  userType: z.enum(["dosen", "praja", "lainnya"]),
  institution: z.string().trim().max(200).optional().or(z.literal("")),
  unit: z.string().trim().max(200).optional().or(z.literal("")),
  identityNumber: z.string().trim().max(50).optional().or(z.literal("")),
});
export type ProfileInput = z.infer<typeof profileSchema>;

export const changePasswordSchema = newPasswordSchema;

/** Only allow same-origin relative redirects ("/app/..."), never "//evil.com". */
export function safeNextPath(next: string | null | undefined, fallback = "/app"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
