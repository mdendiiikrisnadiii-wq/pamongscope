import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { MINIMAL_PDF, type TestAccount, cleanupAccounts, makeAccount, service } from "./setup";

/** Random ISSN with a valid check digit, in a range unlikely to collide with other tests. */
function issn(): string {
  const base = `8${String(Math.floor(Math.random() * 1e6)).padStart(6, "0")}`;
  const sum = base.split("").reduce((s, d, i) => s + Number(d) * (8 - i), 0);
  const c = (11 - (sum % 11)) % 11;
  return `${base.slice(0, 4)}-${base.slice(4)}${c === 10 ? "X" : c}`;
}

let admin: TestAccount;
let user: TestAccount;
const tag = randomUUID().slice(0, 6);
const issnA = issn();
const issnB = issn();

async function makeDocument(decree: string, date: string) {
  const path = `integration/${randomUUID()}.pdf`;
  await service.storage.from("sk-documents").upload(path, MINIMAL_PDF, { contentType: "application/pdf" });
  const { data: doc, error } = await service
    .from("accreditation_documents")
    .insert({ title: decree, decree_number: decree, decree_date: date, storage_path: path, file_name: "sk.pdf", file_size: MINIMAL_PDF.byteLength, mime_type: "application/pdf", status: "in_review", uploaded_by: admin.id })
    .select("id")
    .single();
  if (error) throw error;
  const { data: job, error: jErr } = await service
    .from("accreditation_extraction_jobs")
    .insert({ document_id: doc.id, status: "completed", method: "text", pages_total: 2, chunks_total: 1, chunks_done: 1, created_by: admin.id })
    .select("id")
    .single();
  if (jErr) throw jErr;
  return { docId: doc.id, jobId: job.id, path };
}

type Row = { name: string; online_issn: string | null; rank: number | null; start: string; end: string; supersede?: boolean };

async function addRecords(docId: string, jobId: string, rows: Row[]) {
  const { data, error } = await service
    .from("accreditation_extraction_records")
    .insert(
      rows.map((r, i) => ({
        document_id: docId,
        job_id: jobId,
        row_number: String(i + 1),
        journal_name: r.name,
        online_issn: r.online_issn,
        rank: r.rank,
        effective_start: r.start,
        effective_end: r.end,
        source_page: 1,
        evidence_text: `${i + 1} ${r.name} ${r.online_issn ?? ""} Peringkat ${r.rank ?? "?"}`,
        confidence: 0.95,
        supersede_previous: r.supersede ?? false,
      })),
    )
    .select("id, journal_name, row_number");
  if (error) throw error;
  return data.sort((a, b) => Number(a.row_number) - Number(b.row_number)).map((r) => r.id);
}

const docs: string[] = [];

beforeAll(async () => {
  admin = await makeAccount({ role: "admin" });
  user = await makeAccount();
});

afterAll(async () => {
  for (const id of docs) {
    const { data } = await service.from("accreditation_documents").select("storage_path").eq("id", id).maybeSingle();
    if (data) await service.storage.from("sk-documents").remove([data.storage_path]);
  }
  await cleanupAccounts();
});

describe("SK review and apply", () => {
  let doc1: string;
  let journalA: string;
  let journalB: string;

  it("applies only approved, complete rows and reports the rest", async () => {
    const { docId, jobId } = await makeDocument(`SK-IT-1/${tag}`, "2024-03-01");
    doc1 = docId;
    docs.push(docId);
    const [a, b, dup, noRank, rejected] = await addRecords(docId, jobId, [
      { name: `Jurnal Alfa ${tag}`, online_issn: issnA, rank: 3, start: "2024-01-01", end: "2028-12-31" },
      { name: `Jurnal Beta ${tag}`, online_issn: issnB, rank: 4, start: "2024-01-01", end: "2028-12-31" },
      { name: `Jurnal Alfa ${tag}`, online_issn: issnA, rank: 3, start: "2024-01-01", end: "2028-12-31" },
      { name: `Jurnal Tanpa Peringkat ${tag}`, online_issn: issn(), rank: null, start: "2024-01-01", end: "2028-12-31" },
      { name: `Jurnal Ditolak ${tag}`, online_issn: issn(), rank: 5, start: "2024-01-01", end: "2028-12-31" },
    ]);

    // Nothing is published before an administrator approves it.
    const { data: before } = await user.client.from("journals").select("id").in("online_issn", [issnA, issnB]);
    expect(before).toEqual([]);

    const { error: flagErr } = await admin.client.rpc("refresh_extraction_flags", { p_document_id: docId });
    expect(flagErr).toBeNull();
    const { data: flagged } = await admin.client.from("accreditation_extraction_records").select("id, flags").eq("document_id", docId);
    const flagsOf = (id: string) => flagged?.find((r) => r.id === id)?.flags ?? [];
    expect(flagsOf(dup)).toContain("duplicate_in_document");
    expect(flagsOf(noRank)).toContain("rank_unclear");

    const approve = await admin.client.from("accreditation_extraction_records").update({ review_status: "approved", reviewed_by: admin.id }).in("id", [a, b, dup, noRank]);
    expect(approve.error).toBeNull();
    const reject = await admin.client.from("accreditation_extraction_records").update({ review_status: "rejected", reviewer_note: "Bukan baris jurnal" }).eq("id", rejected);
    expect(reject.error).toBeNull();

    // Regular users cannot apply extraction results.
    const denied = await user.client.rpc("apply_extraction_records", { p_document_id: docId });
    expect(denied.error).not.toBeNull();

    const { data: report, error } = await admin.client.rpc("apply_extraction_records", { p_document_id: docId });
    expect(error).toBeNull();
    const r = report as Record<string, number>;
    expect(r.applied_total).toBe(2);
    expect(r.rejected).toBe(1);
    expect(r.needs_correction).toBe(2);

    const { data: recs } = await admin.client.from("accreditation_extraction_records").select("id, review_status, reviewer_note").eq("document_id", docId);
    const st = (id: string) => recs?.find((x) => x.id === id);
    expect(st(dup)?.reviewer_note).toMatch(/duplikat/);
    expect(st(noRank)?.reviewer_note).toMatch(/peringkat/);
    expect(st(rejected)?.review_status).toBe("rejected");

    const { data: js } = await user.client.from("journals").select("id, online_issn").in("online_issn", [issnA, issnB]);
    expect(js).toHaveLength(2);
    journalA = js!.find((j) => j.online_issn === issnA)!.id;
    journalB = js!.find((j) => j.online_issn === issnB)!.id;

    const { data: cur } = await user.client.from("journal_current_accreditation").select("journal_id, state, rank").in("journal_id", [journalA, journalB]);
    expect(cur?.find((c) => c.journal_id === journalA)).toMatchObject({ state: "accredited", rank: 3 });

    const { data: doc } = await user.client.from("accreditation_documents").select("status").eq("id", docId).single();
    expect(doc?.status).toBe("published");
  });

  it("re-applying the same document does not duplicate accreditation rows", async () => {
    const { data: report } = await admin.client.rpc("apply_extraction_records", { p_document_id: doc1 });
    expect((report as Record<string, number>).applied_total).toBe(2);
    const { count } = await service.from("journal_accreditations").select("id", { count: "exact", head: true }).eq("journal_id", journalA);
    expect(count).toBe(1);
  });

  it("a newer SK updates the rank while keeping history; unresolved overlaps become conflicts", async () => {
    const { docId, jobId } = await makeDocument(`SK-IT-2/${tag}`, "2026-06-01");
    docs.push(docId);
    const ids = await addRecords(docId, jobId, [
      // Matched by ISSN even though the name changed: rename candidate, rank goes up, operator chose to supersede.
      { name: `Kajian Tata Kelola Daerah ${tag}`, online_issn: issnA, rank: 2, start: "2026-01-01", end: "2030-12-31", supersede: true },
      // Overlapping period with a different rank and no operator decision.
      { name: `Jurnal Beta ${tag}`, online_issn: issnB, rank: 2, start: "2026-01-01", end: "2030-12-31" },
    ]);
    await admin.client.rpc("refresh_extraction_flags", { p_document_id: docId });
    const { data: flagged } = await admin.client.from("accreditation_extraction_records").select("id, flags, matched_journal_id").in("id", ids);
    const alfa = flagged!.find((f) => f.id === ids[0])!;
    expect(alfa.matched_journal_id).toBe(journalA);
    expect(alfa.flags).toEqual(expect.arrayContaining(["matches_existing", "rank_change", "possible_rename"]));

    await admin.client.from("accreditation_extraction_records").update({ review_status: "approved" }).in("id", ids);
    const { error } = await admin.client.rpc("apply_extraction_records", { p_document_id: docId });
    expect(error).toBeNull();

    const { data: histA } = await service.from("journal_accreditations").select("rank, accreditation_status").eq("journal_id", journalA).order("created_at");
    expect(histA).toEqual([
      { rank: 3, accreditation_status: "superseded" },
      { rank: 2, accreditation_status: "valid" },
    ]);
    const { data: curA } = await user.client.from("journal_current_accreditation").select("state, rank").eq("journal_id", journalA).single();
    expect(curA).toMatchObject({ state: "accredited", rank: 2 });

    // Name kept by default (name_resolution = keep_existing): the official name never changes silently.
    const { data: jA } = await user.client.from("journals").select("name").eq("id", journalA).single();
    expect(jA?.name).toBe(`Jurnal Alfa ${tag}`);

    // Without an operator decision the new overlapping SK waits in review; the published rank does not change.
    const { data: curB } = await user.client.from("journal_current_accreditation").select("state, rank, pending_count").eq("journal_id", journalB).single();
    expect(curB).toMatchObject({ state: "accredited", rank: 4, pending_count: 1 });
    const { data: reviewRow } = await service.from("journal_accreditations").select("id, accreditation_status").eq("journal_id", journalB).eq("rank", 2).single();
    expect(reviewRow?.accreditation_status).toBe("under_review");

    // If an operator marks both overlapping decisions valid, the app shows a conflict and hides the rank instead of guessing.
    const { error: setErr } = await admin.client.rpc("admin_set_accreditation_status", { p_accreditation_id: reviewRow!.id, p_status: "valid", p_note: "Uji konflik" });
    expect(setErr).toBeNull();
    const { data: conflict } = await user.client.from("journal_current_accreditation").select("state, rank").eq("journal_id", journalB).single();
    expect(conflict).toEqual({ state: "conflict", rank: null });
  });

  it("accreditation history and SK documents cannot be deleted, even by an administrator", async () => {
    // No DELETE policy exists, so RLS removes nothing; the trigger is a second line of defence for privileged sessions.
    const del = await admin.client.from("journal_accreditations").delete().eq("journal_id", journalA).select("id");
    expect(del.data ?? []).toEqual([]);
    const delDoc = await admin.client.from("accreditation_documents").delete().eq("id", doc1).select("id");
    expect(delDoc.data ?? []).toEqual([]);
    const { data: stillThere } = await service.from("accreditation_documents").select("id").eq("id", doc1);
    expect(stillThere).toHaveLength(1);
    const { count } = await service.from("journal_accreditations").select("id", { count: "exact", head: true }).eq("journal_id", journalA);
    expect(count).toBe(2);
  });

  it("scoped flag refresh keeps duplicate flags consistent on both rows after an edit", async () => {
    const { docId, jobId } = await makeDocument(`SK-IT-3/${tag}`, "2025-05-01");
    docs.push(docId);
    const shared = issn();
    const [first, second] = await addRecords(docId, jobId, [
      { name: `Jurnal Gamma ${tag}`, online_issn: shared, rank: 2, start: "2025-01-01", end: "2029-12-31" },
      { name: `Jurnal Delta ${tag}`, online_issn: shared, rank: 3, start: "2025-01-01", end: "2029-12-31" },
    ]);
    await admin.client.rpc("refresh_extraction_flags", { p_document_id: docId });
    const flags = async () => {
      const { data } = await admin.client.from("accreditation_extraction_records").select("id, flags").in("id", [first, second]);
      return Object.fromEntries((data ?? []).map((r) => [r.id, r.flags]));
    };
    expect((await flags())[first]).toContain("duplicate_in_document");
    expect((await flags())[second]).toContain("duplicate_in_document");

    // The operator corrects the second row's ISSN; only that row is passed, with its old ISSN.
    const fixed = issn();
    await admin.client.from("accreditation_extraction_records").update({ online_issn: fixed }).eq("id", second);
    const { error } = await admin.client.rpc("refresh_extraction_flags", { p_document_id: docId, p_record_ids: [second], p_issns: [shared] });
    expect(error).toBeNull();
    const after = await flags();
    expect(after[second]).not.toContain("duplicate_in_document");
    expect(after[first]).not.toContain("duplicate_in_document");
  });

  it("approves in bulk only pending rows whose flags are all informational", async () => {
    const { docId, jobId } = await makeDocument(`SK-IT-4/${tag}`, "2025-06-01");
    docs.push(docId);
    const [clean, noRank] = await addRecords(docId, jobId, [
      { name: `Jurnal Epsilon ${tag}`, online_issn: issn(), rank: 4, start: "2025-01-01", end: "2029-12-31" },
      { name: `Jurnal Zeta ${tag}`, online_issn: issn(), rank: null, start: "2025-01-01", end: "2029-12-31" },
    ]);
    const denied = await user.client.rpc("approve_clean_extraction_records", { p_document_id: docId, p_informational_flags: ["new_journal"] });
    expect(denied.error).not.toBeNull();

    const { data: count, error } = await admin.client.rpc("approve_clean_extraction_records", { p_document_id: docId, p_informational_flags: ["new_journal", "split_row"] });
    expect(error).toBeNull();
    expect(count).toBe(1);
    const { data } = await admin.client.from("accreditation_extraction_records").select("id, review_status").in("id", [clean, noRank]);
    expect(data?.find((r) => r.id === clean)?.review_status).toBe("approved");
    expect(data?.find((r) => r.id === noRank)?.review_status).toBe("pending");
  });
});
