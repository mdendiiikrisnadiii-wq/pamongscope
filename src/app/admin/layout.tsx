import type { Metadata } from "next";
import { AppShell } from "@/components/layout/app-shell";
import { requireAdmin } from "@/lib/auth/dal";

export const metadata: Metadata = { title: { default: "Admin Control Center", template: "%s · Admin · PAMONGSCOPE" } };

export default async function AdminAreaLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin();
  return (
    <AppShell area="admin" user={{ fullName: user.fullName, email: user.email, role: user.role, userTypeLabel: "Administrator" }}>
      {children}
    </AppShell>
  );
}
