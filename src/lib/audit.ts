export const AUDIT_ACTION_LABEL: Record<string, string> = {
  insert: "Menambah",
  update: "Mengubah",
  delete: "Menghapus",
  apply_extraction_records: "Menerapkan hasil ekstraksi SK",
  extraction_completed: "Ekstraksi AI selesai",
  merge_journals: "Menggabungkan jurnal duplikat",
  user_status_changed: "Mengubah status akun",
  user_role_changed: "Mengubah peran akun",
  settings_updated: "Mengubah pengaturan",
  bootstrap_admin: "Bootstrap administrator pertama",
};

export const AUDIT_TABLE_LABEL: Record<string, string> = {
  profiles: "profil pengguna",
  journals: "jurnal",
  journal_metadata: "metadata jurnal",
  journal_scopes: "focus & scope",
  journal_sources: "sumber data jurnal",
  journal_categories: "kategori",
  journal_category_relations: "relasi kategori",
  accreditation_documents: "dokumen SK",
  accreditation_extraction_jobs: "job ekstraksi SK",
  accreditation_extraction_records: "baris hasil ekstraksi SK",
  journal_accreditations: "data akreditasi",
  accreditation_document_journals: "relasi SK–jurnal",
  application_settings: "pengaturan aplikasi",
};

export function describeAudit(action: string, table: string | null): string {
  const verb = AUDIT_ACTION_LABEL[action] ?? action;
  if (!table || !["insert", "update", "delete"].includes(action)) return verb;
  return `${verb} ${AUDIT_TABLE_LABEL[table] ?? table}`;
}
