/**
 * Deterministic parts of the matcher: weights, keyword overlap, totals and
 * preference filtering. The AI supplies scope/topic/methodology/subject scores;
 * everything else is computed here so it is testable and explainable.
 */
import { formatApc } from "@/lib/format";
import type { MatcherPreferences } from "@/lib/validation/matcher";

export type Weights = { scope: number; topic: number; methodology: number; keyword: number; subject: number };

export const DEFAULT_WEIGHTS: Weights = { scope: 35, topic: 30, methodology: 15, keyword: 10, subject: 10 };

export function normalizeWeights(raw: unknown): Weights {
  if (!raw || typeof raw !== "object") return DEFAULT_WEIGHTS;
  const r = raw as Record<string, unknown>;
  const w: Weights = {
    scope: Number(r.scope),
    topic: Number(r.topic),
    methodology: Number(r.methodology),
    keyword: Number(r.keyword),
    subject: Number(r.subject),
  };
  const values = Object.values(w);
  if (values.some((v) => !Number.isFinite(v) || v < 0) || values.reduce((a, b) => a + b, 0) !== 100) return DEFAULT_WEIGHTS;
  return w;
}

const STOP = new Set([
  "dan", "atau", "yang", "di", "ke", "dari", "pada", "untuk", "dengan", "dalam", "terhadap", "sebagai", "the", "of", "and", "in", "on", "for", "to", "a", "an", "studi", "kasus", "analisis",
]);

export function tokens(text: string): string[] {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3 && !STOP.has(t));
}

/**
 * Share of the article's keywords that the journal's own vocabulary covers
 * (journal keywords, subject areas and scope text). 0–100, rounded.
 * A keyword counts as covered when every meaningful token of it appears.
 */
export function keywordScore(articleKeywords: string[], journalVocabulary: string[], scopeText: string | null): number {
  const keywords = [...new Set(articleKeywords.map((k) => k.trim()).filter(Boolean))];
  if (keywords.length === 0) return 0;
  const vocab = new Set(tokens([...journalVocabulary, scopeText ?? ""].join(" ")));
  if (vocab.size === 0) return 0;
  let covered = 0;
  for (const k of keywords) {
    const t = tokens(k);
    if (t.length > 0 && t.every((x) => vocab.has(x))) covered += 1;
  }
  return Math.round((covered / keywords.length) * 100);
}

export interface ComponentScores {
  scope: number | null;
  topic: number;
  methodology: number;
  keyword: number;
  subject: number;
}

const clamp100 = (n: number) => Math.min(100, Math.max(0, Number.isFinite(n) ? n : 0));

/** Weighted total. Without scope data the scope weight contributes 0, so the total can never be "full". */
export function totalScore(c: ComponentScores, w: Weights): number {
  const sum =
    clamp100(c.scope ?? 0) * w.scope +
    clamp100(c.topic) * w.topic +
    clamp100(c.methodology) * w.methodology +
    clamp100(c.keyword) * w.keyword +
    clamp100(c.subject) * w.subject;
  return Math.round(sum) / 100;
}

export type MatchCategory = "sangat_sesuai" | "sesuai" | "cukup_sesuai" | "kurang_sesuai" | "tidak_dinilai";

export function matchCategory(total: number, scopeAvailable: boolean): MatchCategory {
  if (!scopeAvailable) return "tidak_dinilai";
  if (total >= 80) return "sangat_sesuai";
  if (total >= 65) return "sesuai";
  if (total >= 50) return "cukup_sesuai";
  return "kurang_sesuai";
}

export interface PreferenceJournal {
  rank: number | null;
  accreditationState: string;
  indexing: string[];
  apcStatus: string;
  apcAmount: number | null;
  apcCurrency: string;
  languages: string[];
  categoryIds: string[];
  issuesPerYear: number | null;
}

/** Preferences filter results; they never change the fit score. */
export function evaluatePreferences(p: MatcherPreferences, j: PreferenceJournal, categoryName?: string): { meets: boolean; notes: string[] } {
  const notes: string[] = [];
  if (p.targetRanks.length) {
    const target = `SINTA ${[...p.targetRanks].sort().join("/")}`;
    if (j.accreditationState !== "accredited" || j.rank === null) notes.push(`Belum ada peringkat SINTA terverifikasi yang berlaku (target ${target}).`);
    else if (!p.targetRanks.includes(j.rank)) notes.push(`Peringkat SINTA ${j.rank} di luar target ${target}.`);
  }
  if (p.indexing === "scopus" && !j.indexing.includes("scopus")) notes.push("Tidak tercatat terindeks Scopus.");
  if (p.indexing === "non_scopus" && j.indexing.includes("scopus")) notes.push("Tercatat terindeks Scopus (Anda memilih non-Scopus).");
  if (p.maxApc !== "") {
    const max = Number(p.maxApc);
    const free = j.apcStatus === "free" || (j.apcStatus === "paid" && j.apcAmount === 0);
    if (free) {
      // always within budget
    } else if (j.apcStatus !== "paid" || j.apcAmount === null || j.apcCurrency !== "IDR") {
      notes.push("APC belum diketahui dalam rupiah, sehingga batas biaya belum dapat dipastikan.");
    } else if (j.apcAmount > max) {
      notes.push(`APC ${formatApc("paid", j.apcAmount, "IDR")} melebihi batas ${formatApc("paid", max, "IDR")}.`);
    }
  }
  if (p.language && !j.languages.includes(p.language)) {
    notes.push(j.languages.length ? `Bahasa publikasi tidak mencakup ${p.language === "id" ? "Bahasa Indonesia" : "English"}.` : "Bahasa publikasi belum tercatat.");
  }
  if (p.categoryId && !j.categoryIds.includes(p.categoryId)) notes.push(`Tidak termasuk kategori ${categoryName ?? "yang dipilih"}.`);
  if (p.minIssuesPerYear) {
    const min = Number(p.minIssuesPerYear);
    if (j.issuesPerYear === null) notes.push("Frekuensi terbit per tahun belum tercatat.");
    else if (j.issuesPerYear < min) notes.push(`Terbit ${j.issuesPerYear}× per tahun (preferensi minimal ${min}×).`);
  }
  return { meets: notes.length === 0, notes };
}
