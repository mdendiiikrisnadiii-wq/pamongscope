import type { Metadata } from "next";
import { ResetForm } from "./reset-form";

export const metadata: Metadata = { title: "Kata sandi baru" };

export default function ResetPasswordPage() {
  return (
    <div>
      <h1 className="text-3xl font-semibold">Buat kata sandi baru</h1>
      <p className="mt-2 text-sm text-ink-muted">Gunakan minimal 8 karakter yang berisi huruf dan angka.</p>
      <div className="mt-8"><ResetForm /></div>
    </div>
  );
}
