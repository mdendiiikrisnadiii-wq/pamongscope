"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, KeyRound, ShieldCheck, ShieldOff, UserX, UserCheck } from "lucide-react";
import { toast } from "sonner";

import { ReasonDialog } from "@/components/admin/reason-dialog";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";

import { sendPasswordReset, setUserRole, setUserStatus } from "./actions";

type U = { id: string; name: string; status: "pending" | "active" | "suspended"; role: "user" | "admin" };

export function UserActions({ user }: { user: U }) {
  const router = useRouter();
  const run = async (p: Promise<{ ok: boolean; message?: string; error?: string }>) => {
    const res = await p;
    if (res.ok) toast.success(res.message ?? "Tersimpan.");
    else toast.error(res.error ?? "Gagal.");
    router.refresh();
  };
  return (
    <div className="flex flex-wrap justify-end gap-1">
      {user.status === "pending" ? (
        <ConfirmDialog
          trigger={<Button size="sm" variant="secondary"><CheckCircle2 aria-hidden="true" /> Setujui</Button>}
          title={`Setujui akun ${user.name}?`}
          description="Pengguna dapat langsung masuk dan memakai seluruh fitur pengguna."
          confirmLabel="Setujui"
          onConfirm={() => run(setUserStatus(user.id, "active", ""))}
        />
      ) : null}
      {user.status === "suspended" ? (
        <ConfirmDialog
          trigger={<Button size="sm" variant="secondary"><UserCheck aria-hidden="true" /> Aktifkan</Button>}
          title={`Aktifkan kembali ${user.name}?`}
          description="Pengguna dapat masuk kembali."
          confirmLabel="Aktifkan"
          onConfirm={() => run(setUserStatus(user.id, "active", ""))}
        />
      ) : null}
      {user.status !== "suspended" ? (
        <ReasonDialog
          trigger={<Button size="icon" variant="ghost" aria-label={`Tangguhkan ${user.name}`}><UserX aria-hidden="true" /></Button>}
          title={user.status === "pending" ? `Tolak pendaftaran ${user.name}?` : `Tangguhkan ${user.name}?`}
          description="Pengguna tidak dapat masuk sampai diaktifkan kembali. Data pengguna tidak dihapus."
          label="Alasan"
          confirmLabel={user.status === "pending" ? "Tolak" : "Tangguhkan"}
          tone="danger"
          onSubmit={(reason) => setUserStatus(user.id, "suspended", reason)}
        />
      ) : null}
      {user.status === "active" ? (
        <ConfirmDialog
          trigger={
            <Button size="icon" variant="ghost" aria-label={user.role === "admin" ? `Cabut hak admin ${user.name}` : `Jadikan ${user.name} administrator`}>
              {user.role === "admin" ? <ShieldOff aria-hidden="true" /> : <ShieldCheck aria-hidden="true" />}
            </Button>
          }
          title={user.role === "admin" ? `Cabut hak administrator ${user.name}?` : `Jadikan ${user.name} administrator?`}
          description={
            user.role === "admin"
              ? "Akun kembali menjadi pengguna biasa dan kehilangan akses ke Admin Control Center."
              : "Administrator dapat mengunggah dan menerbitkan SK, mengubah database jurnal, serta mengelola pengguna. Pastikan identitasnya terverifikasi."
          }
          confirmLabel={user.role === "admin" ? "Cabut hak admin" : "Jadikan administrator"}
          tone={user.role === "admin" ? "danger" : "primary"}
          onConfirm={() => run(setUserRole(user.id, user.role === "admin" ? "user" : "admin"))}
        />
      ) : null}
      <ConfirmDialog
        trigger={<Button size="icon" variant="ghost" aria-label={`Kirim tautan atur ulang kata sandi ke ${user.name}`}><KeyRound aria-hidden="true" /></Button>}
        title="Kirim tautan atur ulang kata sandi?"
        description="Pengguna menerima email berisi tautan untuk membuat kata sandi baru. Anda tidak dapat melihat atau menetapkan kata sandi pengguna."
        confirmLabel="Kirim tautan"
        onConfirm={() => run(sendPasswordReset(user.id))}
      />
    </div>
  );
}
