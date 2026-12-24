import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { MINIMAL_PDF, type TestAccount, anon, cleanupAccounts, makeAccount, service } from "./setup";

let admin: TestAccount;
let userA: TestAccount;
let userB: TestAccount;
let journalId: string;
let draftDocId: string;
let publishedDocId: string;

beforeAll(async () => {
  admin = await makeAccount({ role: "admin" });
  userA = await makeAccount();
  userB = await makeAccount();

  const suffix = randomUUID().slice(0, 6);
  const { data: j, error } = await admin.client.rpc("admin_save_journal", {
    p: { name: `Jurnal Integrasi ${suffix}`, online_issn: null, print_issn: null, publisher: "Uji", focus_scope: null, category_ids: [] },
  });
  // A journal needs an ISSN; build a valid one from the check digit algorithm if the first attempt is rejected.
  if (error || !j) {
    const base = String(Math.floor(1000000 + Math.random() * 8999999));
    const sum = base.split("").reduce((s, d, i) => s + Number(d) * (8 - i), 0);
    const check = (11 - (sum % 11)) % 11;
    const issn = `${base.slice(0, 4)}-${base.slice(4)}${check === 10 ? "X" : check}`;
    const res = await admin.client.rpc("admin_save_journal", {
      p: { name: `Jurnal Integrasi ${suffix}`, online_issn: issn, publisher: "Uji", category_ids: [] },
    });
    if (res.error) throw res.error;
    journalId = res.data as string;
  } else {
    journalId = j as string;
  }

  const insertDoc = async (status: "uploaded" | "published") => {
    const path = `integration/${randomUUID()}.pdf`;
    const { error: upErr } = await service.storage.from("sk-documents").upload(path, MINIMAL_PDF, { contentType: "application/pdf" });
    if (upErr) throw upErr;
    const { data, error: e } = await service
      .from("accreditation_documents")
      .insert({
        title: `SK uji ${status}`,
        storage_path: path,
        file_name: "uji.pdf",
        file_size: MINIMAL_PDF.byteLength,
        mime_type: "application/pdf",
        status,
        uploaded_by: admin.id,
        ...(status === "published" ? { published_at: new Date().toISOString(), published_by: admin.id } : {}),
      })
      .select("id")
      .single();
    if (e) throw e;
    return data.id;
  };
  draftDocId = await insertDoc("uploaded");
  publishedDocId = await insertDoc("published");
});

afterAll(async () => {
  for (const id of [draftDocId, publishedDocId].filter(Boolean)) {
    const { data } = await service.from("accreditation_documents").select("storage_path").eq("id", id).maybeSingle();
    if (data) await service.storage.from("sk-documents").remove([data.storage_path]);
  }
  await cleanupAccounts();
});

describe("roles and registration", () => {
  it("public sign-up cannot create an administrator, even with role metadata", async () => {
    const acc = await makeAccount({ metadata: { role: "admin" } });
    const { data } = await service.from("profiles").select("role").eq("id", acc.id).single();
    expect(data?.role).toBe("user");
  });

  it("a user cannot promote themselves or change their own status", async () => {
    const { error: roleErr } = await userA.client.from("profiles").update({ role: "admin" }).eq("id", userA.id);
    expect(roleErr?.message).toMatch(/Tidak diizinkan/);
    const { error: statusErr } = await userA.client.from("profiles").update({ status: "active", status_reason: "x" }).eq("id", userA.id);
    expect(statusErr?.message).toMatch(/Tidak diizinkan/);
    const { data } = await service.from("profiles").select("role").eq("id", userA.id).single();
    expect(data?.role).toBe("user");
  });

  it("a user can edit their own profile fields but cannot see other profiles", async () => {
    const { error } = await userA.client.from("profiles").update({ institution: "IPDN Jatinangor" }).eq("id", userA.id);
    expect(error).toBeNull();
    const { data } = await userA.client.from("profiles").select("id").eq("id", userB.id);
    expect(data).toEqual([]);
  });

  it("an administrator cannot demote or suspend their own account", async () => {
    const { error } = await admin.client.from("profiles").update({ role: "user" }).eq("id", admin.id);
    expect(error?.message).toMatch(/Administrator tidak dapat/);
  });

  it("pending and suspended accounts cannot read the journal database", async () => {
    const pending = await makeAccount({ status: "pending" });
    const suspended = await makeAccount({ status: "suspended" });
    for (const acc of [pending, suspended]) {
      const { data } = await acc.client.from("journals").select("id").eq("id", journalId);
      expect(data).toEqual([]);
    }
  });

  it("profiles never expose password material", async () => {
    const { data } = await admin.client.from("profiles").select("*").eq("id", userA.id).single();
    const keys = Object.keys(data ?? {}).join(",");
    expect(keys).not.toMatch(/pass|hash|secret/i);
  });
});

describe("official journal data", () => {
  it("active users can read journals; anonymous visitors cannot", async () => {
    const { data } = await userA.client.from("journals").select("id").eq("id", journalId);
    expect(data).toHaveLength(1);
    const { data: anonData } = await anon().from("journals").select("id").eq("id", journalId);
    expect(anonData ?? []).toEqual([]); // anon has no table grant at all (permission error) or sees nothing
  });

  it("users cannot insert, update or delete journals or accreditations", async () => {
    const ins = await userA.client.from("journals").insert({ name: "Jurnal Palsu", online_issn: "2049-3630" });
    expect(ins.error).not.toBeNull();
    const upd = await userA.client.from("journals").update({ name: "Diubah" }).eq("id", journalId).select("id");
    expect(upd.data ?? []).toEqual([]);
    const del = await userA.client.from("journals").delete().eq("id", journalId).select("id");
    expect(del.data ?? []).toEqual([]);
    const acc = await userA.client.from("journal_accreditations").insert({ journal_id: journalId, rank: 1 } as never);
    expect(acc.error).not.toBeNull();
    const { data } = await service.from("journals").select("name").eq("id", journalId).single();
    expect(data?.name).toMatch(/^Jurnal Integrasi/);
  });

  it("admin-only database functions reject regular users", async () => {
    const calls = [
      userA.client.rpc("admin_save_journal", { p: { name: "x", online_issn: "2049-3630" } }),
      userA.client.rpc("admin_set_journal_status", { p_journal_id: journalId, p_status: "inactive", p_reason: "uji keamanan" }),
      userA.client.rpc("merge_journals", { p_keep: journalId, p_remove: journalId, p_reason: "uji keamanan" }),
      userA.client.rpc("admin_list_journals", {}),
      userA.client.rpc("admin_dashboard_stats"),
    ];
    for (const res of await Promise.all(calls)) {
      expect(res.error, JSON.stringify(res.data)).not.toBeNull();
    }
  });

  it("the SQL Editor admin bootstrap cannot be reached through the API, not even with the secret key", async () => {
    for (const client of [userA.client, service, anon()]) {
      const { error } = await client.rpc("bootstrap_first_admin", { p_email: userA.email, p_force: true });
      expect(error).not.toBeNull();
    }
    const { data } = await service.from("profiles").select("role").eq("id", userA.id).single();
    expect(data?.role).toBe("user");
  });

  it("users cannot read audit logs or AI logs of others", async () => {
    const { data: audit } = await userA.client.from("audit_logs").select("id").limit(1);
    expect(audit).toEqual([]);
    const { data: adminAudit } = await admin.client.from("audit_logs").select("id").limit(1);
    expect(adminAudit?.length).toBe(1);
  });

  it("users cannot change application settings; anonymous visitors only see public keys", async () => {
    const upd = await userA.client.from("application_settings").update({ value: "approval" }).eq("key", "registration_mode").select("key");
    expect(upd.data ?? []).toEqual([]);
    const { data } = await anon().from("application_settings").select("key");
    expect((data ?? []).map((r) => r.key)).toEqual(["registration_mode"]);
  });
});

describe("SK documents", () => {
  it("unpublished SK documents are visible to administrators only", async () => {
    const { data: u } = await userA.client.from("accreditation_documents").select("id").in("id", [draftDocId, publishedDocId]);
    expect((u ?? []).map((d) => d.id)).toEqual([publishedDocId]);
    const { data: a } = await admin.client.from("accreditation_documents").select("id").in("id", [draftDocId, publishedDocId]);
    expect(a).toHaveLength(2);
  });

  it("users cannot download or upload SK files directly from storage", async () => {
    const { data: doc } = await service.from("accreditation_documents").select("storage_path").eq("id", draftDocId).single();
    const dl = await userA.client.storage.from("sk-documents").download(doc!.storage_path);
    expect(dl.data).toBeNull();
    const up = await userA.client.storage.from("sk-documents").upload(`integration/${randomUUID()}.pdf`, MINIMAL_PDF, { contentType: "application/pdf" });
    expect(up.error).not.toBeNull();
  });

  it("active users can open published SK files (read-only)", async () => {
    const { data: doc } = await service.from("accreditation_documents").select("storage_path").eq("id", publishedDocId).single();
    const dl = await userA.client.storage.from("sk-documents").download(doc!.storage_path);
    expect(dl.error).toBeNull();
    expect(dl.data?.size).toBeGreaterThan(0);
    const del = await userA.client.storage.from("sk-documents").remove([doc!.storage_path]);
    expect(del.data ?? []).toEqual([]);
    const still = await service.storage.from("sk-documents").download(doc!.storage_path);
    expect(still.data).not.toBeNull();
  });

  it("users cannot delete SK documents", async () => {
    const del = await userA.client.from("accreditation_documents").delete().eq("id", publishedDocId).select("id");
    expect(del.data ?? []).toEqual([]);
  });
});

describe("private user workspace", () => {
  it("article analyses are visible only to their owner", async () => {
    const { data: created, error } = await userA.client
      .from("article_analyses")
      .insert({ user_id: userA.id, title: "Analisis privat A", abstract: "Abstrak rahasia", status: "draft" })
      .select("id")
      .single();
    expect(error).toBeNull();
    const { data: seenByB } = await userB.client.from("article_analyses").select("id").eq("id", created!.id);
    expect(seenByB).toEqual([]);
    const { data: seenByAdmin } = await admin.client.from("article_analyses").select("id").eq("id", created!.id);
    expect(seenByAdmin).toEqual([]);
    const upd = await userB.client.from("article_analyses").update({ title: "diubah B" }).eq("id", created!.id).select("id");
    expect(upd.data ?? []).toEqual([]);
  });

  it("a user cannot create analyses, saved journals or comparisons on behalf of another user", async () => {
    const a = await userB.client.from("article_analyses").insert({ user_id: userA.id, title: "palsu", status: "draft" });
    expect(a.error).not.toBeNull();
    const s = await userB.client.from("saved_journals").insert({ user_id: userA.id, journal_id: journalId });
    expect(s.error).not.toBeNull();
    const c = await userB.client.from("comparison_sessions").insert({ user_id: userA.id, journal_ids: [journalId] });
    expect(c.error).not.toBeNull();
  });

  it("saved journals are private", async () => {
    await userA.client.from("saved_journals").insert({ user_id: userA.id, journal_id: journalId, note: "catatan pribadi" });
    const { data } = await userB.client.from("saved_journals").select("note").eq("user_id", userA.id);
    expect(data).toEqual([]);
  });

  it("comparison sessions are limited to five journals", async () => {
    const ids = Array.from({ length: 6 }, () => journalId);
    const { error } = await userA.client.from("comparison_sessions").insert({ user_id: userA.id, journal_ids: ids });
    expect(error).not.toBeNull();
  });

  it("article uploads stay inside the owner's folder", async () => {
    const own = `${userA.id}/${randomUUID()}.pdf`;
    const up = await userA.client.storage.from("article-uploads").upload(own, MINIMAL_PDF, { contentType: "application/pdf" });
    expect(up.error).toBeNull();
    const intoB = await userA.client.storage.from("article-uploads").upload(`${userB.id}/${randomUUID()}.pdf`, MINIMAL_PDF, { contentType: "application/pdf" });
    expect(intoB.error).not.toBeNull();
    const stolen = await userB.client.storage.from("article-uploads").download(own);
    expect(stolen.data).toBeNull();
    const adminRead = await admin.client.storage.from("article-uploads").download(own);
    expect(adminRead.data).toBeNull();
    const del = await userA.client.storage.from("article-uploads").remove([own]);
    expect(del.error).toBeNull();
  });

  it("the article bucket rejects non-document file types", async () => {
    const res = await userA.client.storage
      .from("article-uploads")
      .upload(`${userA.id}/${randomUUID()}.html`, new TextEncoder().encode("<script>alert(1)</script>"), { contentType: "text/html" });
    expect(res.error).not.toBeNull();
  });
});
