import { AppShell } from "@/components/layout/app-shell";
import { requireUser } from "@/lib/auth/dal";
import { USER_TYPE_LABEL } from "@/lib/constants";

export default async function UserAreaLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <AppShell
      area="user"
      user={{ fullName: user.fullName, email: user.email, role: user.role, userTypeLabel: USER_TYPE_LABEL[user.userType] ?? "Pengguna" }}
    >
      {children}
    </AppShell>
  );
}
