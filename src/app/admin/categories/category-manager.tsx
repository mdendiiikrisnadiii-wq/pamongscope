"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog, DialogContent } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Checkbox, Input, Textarea } from "@/components/ui/input";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { type CategoryInput, slugify } from "@/lib/validation/journal";

import { deleteCategory, saveCategory } from "../journals/actions";

type Category = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  keywords: string[];
  sort_order: number;
  is_active: boolean;
  usage: number;
};

const EMPTY: CategoryInput = { id: "", name: "", slug: "", description: "", keywords: "", sortOrder: "100", isActive: true };

export function CategoryManager({ categories }: { categories: Category[] }) {
  const router = useRouter();
  const [editing, setEditing] = React.useState<CategoryInput | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [slugTouched, setSlugTouched] = React.useState(false);
  const [pending, startTransition] = React.useTransition();

  function open(c?: Category) {
    setErrors({});
    setFormError(null);
    setSlugTouched(Boolean(c));
    setEditing(
      c
        ? { id: c.id, name: c.name, slug: c.slug, description: c.description ?? "", keywords: c.keywords.join(", "), sortOrder: String(c.sort_order), isActive: c.is_active }
        : EMPTY,
    );
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    startTransition(async () => {
      const res = await saveCategory(editing);
      if (!res.ok) {
        setFormError(res.error);
        setErrors(res.fieldErrors ?? {});
        return;
      }
      toast.success(res.message ?? "Tersimpan.");
      setEditing(null);
      router.refresh();
    });
  }

  const set = <K extends keyof CategoryInput>(k: K, v: CategoryInput[K]) => setEditing((cur) => (cur ? { ...cur, [k]: v } : cur));

  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button variant="gold" onClick={() => open()}><Plus aria-hidden="true" /> Tambah kategori</Button>
      </div>
      <Table caption="Kategori jurnal">
        <THead>
          <TR>
            <TH>Kategori</TH>
            <TH>Kata kunci</TH>
            <TH className="text-right">Jurnal</TH>
            <TH>Status</TH>
            <TH><span className="sr-only">Tindakan</span></TH>
          </TR>
        </THead>
        <TBody>
          {categories.map((c) => (
            <TR key={c.id}>
              <TD className="min-w-52">
                <p className="font-medium">{c.name}</p>
                <p className="text-xs text-ink-muted">/{c.slug} · urutan {c.sort_order}</p>
              </TD>
              <TD className="max-w-md text-xs text-ink-muted">{c.keywords.slice(0, 8).join(", ") || "—"}</TD>
              <TD className="text-right tabular">{c.usage}</TD>
              <TD><Badge tone={c.is_active ? "success" : "outline"}>{c.is_active ? "Aktif" : "Nonaktif"}</Badge></TD>
              <TD className="whitespace-nowrap text-right">
                <Button variant="ghost" size="icon" aria-label={`Ubah kategori ${c.name}`} onClick={() => open(c)}><Pencil aria-hidden="true" /></Button>
                <ConfirmDialog
                  trigger={<Button variant="ghost" size="icon" aria-label={`Hapus kategori ${c.name}`} disabled={c.usage > 0}><Trash2 aria-hidden="true" /></Button>}
                  title={`Hapus kategori ${c.name}?`}
                  description="Hanya kategori tanpa jurnal yang dapat dihapus. Penghapusan tercatat di audit log."
                  confirmLabel="Hapus"
                  tone="danger"
                  disabled={c.usage > 0}
                  onConfirm={async () => {
                    const res = await deleteCategory(c.id);
                    if (res.ok) toast.success(res.message ?? "Dihapus.");
                    else toast.error(res.error);
                    router.refresh();
                  }}
                />
              </TD>
            </TR>
          ))}
        </TBody>
      </Table>

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        {editing ? (
          <DialogContent title={editing.id ? "Ubah kategori" : "Tambah kategori"}>
            <form onSubmit={submit} className="space-y-4" noValidate>
              {formError ? <p role="alert" className="text-sm font-medium text-danger-700">{formError}</p> : null}
              <Field id="cat-name" label="Nama" required error={errors.name}>
                <Input
                  value={editing.name}
                  onChange={(e) => {
                    set("name", e.target.value);
                    if (!slugTouched) set("slug", slugify(e.target.value));
                  }}
                />
              </Field>
              <Field id="cat-slug" label="Slug URL" required error={errors.slug}>
                <Input value={editing.slug} onChange={(e) => { setSlugTouched(true); set("slug", e.target.value); }} />
              </Field>
              <Field id="cat-desc" label="Deskripsi" error={errors.description}>
                <Textarea rows={2} value={editing.description} onChange={(e) => set("description", e.target.value)} />
              </Field>
              <Field id="cat-kw" label="Kata kunci" description="Pisahkan dengan koma." error={errors.keywords}>
                <Textarea rows={2} value={editing.keywords} onChange={(e) => set("keywords", e.target.value)} />
              </Field>
              <Field id="cat-order" label="Urutan tampil" error={errors.sortOrder}>
                <Input inputMode="numeric" value={editing.sortOrder} onChange={(e) => set("sortOrder", e.target.value)} />
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={editing.isActive} onChange={(e) => set("isActive", e.target.checked)} /> Aktif (tampil bagi pengguna)
              </label>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="secondary" onClick={() => setEditing(null)}>Batal</Button>
                <Button type="submit" disabled={pending}>
                  {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null} Simpan
                </Button>
              </div>
            </form>
          </DialogContent>
        ) : null}
      </Dialog>
    </>
  );
}
