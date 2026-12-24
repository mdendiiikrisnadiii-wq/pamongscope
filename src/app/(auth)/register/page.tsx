import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Daftar" };

export default async function RegisterPage() {
  const supabase = await createClient();
  const { data } = await supabase.from("application_settings").select("value").eq("key", "registration_mode").maybeSingle();
  const approvalMode = data?.value === "approval";
  return (
    <div>
      <h1 className="text-3xl font-semibold">Buat akun PAMONGSCOPE</h1>
      <p className="mt-2 text-sm text-ink-muted">Untuk dosen dan praja. Akun administrator tidak dapat dibuat melalui halaman ini.</p>
      <div className="mt-8">
        <RegisterForm approvalMode={approvalMode} />
      </div>
      <p className="mt-8 text-sm text-ink-muted">
        Sudah punya akun?{" "}
        <Link href="/login" className="font-medium text-navy-800 underline decoration-gold-400 underline-offset-4">Masuk</Link>
      </p>
    </div>
  );
}
