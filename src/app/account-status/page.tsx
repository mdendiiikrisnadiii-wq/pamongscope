import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Clock, ShieldOff } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { getCurrentUser } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "Status akun" };

export default async function AccountStatusPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.status === "active") redirect(user.role === "admin" ? "/admin" : "/app");
  const pending = user.status === "pending";
  const Icon = pending ? Clock : ShieldOff;
  return (
    <main id="konten" className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-lg rounded-xl border border-line bg-white p-8 shadow-card">
        <Logo />
        <Icon className="mt-8 size-8 text-navy-700" aria-hidden="true" />
        <h1 className="mt-3 text-2xl font-semibold">{pending ? "Akun menunggu persetujuan" : "Akun dinonaktifkan"}</h1>
        <p className="mt-3 text-sm leading-relaxed text-ink-muted">
          {pending
            ? "Pendaftaran Anda sudah kami terima. Administrator akan memeriksa dan mengaktifkan akun Anda. Silakan kembali lagi nanti."
            : "Akses akun Anda sedang dinonaktifkan oleh administrator. Hubungi pengelola aplikasi untuk informasi lebih lanjut."}
        </p>
        <p className="mt-2 text-sm text-ink-muted">Masuk sebagai <span className="font-medium text-navy-900">{user.email}</span></p>
        <form action="/auth/signout" method="post" className="mt-6">
          <button type="submit" className="text-sm font-medium text-navy-800 underline decoration-gold-400 underline-offset-4">Keluar</button>
        </form>
        <p className="mt-6 text-xs text-ink-muted"><Link href="/" className="underline">Kembali ke beranda</Link></p>
      </div>
    </main>
  );
}
