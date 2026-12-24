import type { Metadata } from "next";
import Link from "next/link";
import { ForgotForm } from "./forgot-form";

export const metadata: Metadata = { title: "Lupa kata sandi" };

export default function ForgotPasswordPage() {
  return (
    <div>
      <h1 className="text-3xl font-semibold">Atur ulang kata sandi</h1>
      <p className="mt-2 text-sm text-ink-muted">Masukkan email akun Anda. Kami akan mengirim tautan untuk membuat kata sandi baru.</p>
      <div className="mt-8"><ForgotForm /></div>
      <p className="mt-8 text-sm"><Link href="/login" className="text-navy-800 underline decoration-gold-400 underline-offset-4">Kembali ke halaman masuk</Link></p>
    </div>
  );
}
