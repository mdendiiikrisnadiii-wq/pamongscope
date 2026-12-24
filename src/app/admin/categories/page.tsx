import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";

import { CategoryManager } from "./category-manager";

export const metadata: Metadata = { title: "Journal Category Management" };

export default async function CategoriesPage() {
  await requireAdmin();
  const supabase = await createClient();
  const [{ data: categories }, { data: rels }] = await Promise.all([
    supabase.from("journal_categories").select("id, name, slug, description, keywords, sort_order, is_active").order("sort_order").order("name"),
    supabase.from("journal_category_relations").select("category_id"),
  ]);
  const usage = new Map<string, number>();
  for (const r of rels ?? []) usage.set(r.category_id, (usage.get(r.category_id) ?? 0) + 1);
  return (
    <div className="max-w-5xl">
      <PageHeader
        eyebrow="Journal Category Management"
        title="Kategori bidang ilmu"
        description="Kategori dipakai pada filter Explorer, halaman landing, dan sebagai sinyal bidang ilmu pada Matcher. Kata kunci kategori membantu pencarian kandidat jurnal."
      />
      <CategoryManager
        categories={(categories ?? []).map((c) => ({ ...c, usage: usage.get(c.id) ?? 0 }))}
      />
    </div>
  );
}
