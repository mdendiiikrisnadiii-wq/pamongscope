import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
import { requireUser } from "@/lib/auth/dal";
import { ACCOUNT_STATUS_LABEL } from "@/lib/constants";
import { formatDate } from "@/lib/format";

import { PasswordForm, ProfileForm } from "./profile-forms";

export const metadata: Metadata = { title: "Profile Settings" };

export default async function ProfilePage() {
  const user = await requireUser();
  return (
    <div className="max-w-5xl">
      <PageHeader eyebrow="Profile Settings" title="Pengaturan profil" description="Data profil membantu administrator memverifikasi akun. Kata sandi Anda tidak dapat dilihat siapa pun, termasuk administrator." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section aria-labelledby="prof-h" className="rounded-lg border border-line bg-white p-6 shadow-card">
          <h2 id="prof-h" className="mb-4 text-lg font-semibold">Data diri</h2>
          <ProfileForm
            email={user.email}
            initial={{
              fullName: user.fullName,
              userType: user.userType as "dosen" | "praja" | "lainnya",
              institution: user.institution ?? "",
              unit: user.unit ?? "",
              identityNumber: user.identityNumber ?? "",
            }}
          />
        </section>
        <div className="space-y-6">
          <section aria-labelledby="pw-h" className="rounded-lg border border-line bg-white p-6 shadow-card">
            <h2 id="pw-h" className="mb-4 text-lg font-semibold">Kata sandi</h2>
            <PasswordForm />
          </section>
          <section className="rounded-lg border border-line bg-white p-5 text-sm shadow-card">
            <h2 className="text-base font-semibold">Akun</h2>
            <dl className="mt-2 space-y-1 text-xs">
              <div className="flex justify-between"><dt className="text-ink-muted">Peran</dt><dd className="font-medium">{user.role === "admin" ? "Administrator" : "Pengguna"}</dd></div>
              <div className="flex justify-between"><dt className="text-ink-muted">Status</dt><dd className="font-medium">{ACCOUNT_STATUS_LABEL[user.status] ?? user.status}</dd></div>
              <div className="flex justify-between"><dt className="text-ink-muted">Terdaftar</dt><dd className="font-medium">{formatDate(user.createdAt)}</dd></div>
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
}
