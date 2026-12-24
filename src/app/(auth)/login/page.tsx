import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign In" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : undefined;
  const confirmed = params.status === "terkonfirmasi";
  return (
    <div>
      <h1 className="text-3xl font-semibold">Masuk ke PAMONGSCOPE</h1>
      <p className="mt-2 text-sm text-ink-muted">Gunakan akun dosen atau praja Anda. Administrator masuk melalui halaman yang sama.</p>
      {confirmed ? (
        <p className="mt-4 rounded-md bg-success-50 px-3 py-2 text-sm text-success-700" role="status">Email berhasil dikonfirmasi. Silakan masuk.</p>
      ) : null}
      <div className="mt-8">
        <LoginForm next={next} />
      </div>
      <p className="mt-8 text-sm text-ink-muted">
        Belum punya akun?{" "}
        <Link href="/register" className="font-medium text-navy-800 underline decoration-gold-400 underline-offset-4">Daftar sekarang</Link>
      </p>
    </div>
  );
}
